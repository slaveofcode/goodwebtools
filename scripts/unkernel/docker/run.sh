#!/bin/sh
# GoodWebTools run driver (gwt-docker-2, /usr/share/gwt/run.sh): runs and
# explores an image that build.sh built, in one working container, gwt-run.
#
#   sh /usr/share/gwt/run.sh load ARCHIVE TAG
#   sh /usr/share/gwt/run.sh exec [--workdir D] [--env K=V]... -- [CMD ARGS...]
#   sh /usr/share/gwt/run.sh shell
#   sh /usr/share/gwt/run.sh serve
#   sh /usr/share/gwt/run.sh request METHOD URL OUTDIR [--header "K: V"]... [--data-file F] [--timeout S]
#   sh /usr/share/gwt/run.sh ls PATH
#   sh /usr/share/gwt/run.sh get PATH OUT
#   sh /usr/share/gwt/run.sh inspect
#   sh /usr/share/gwt/run.sh stop
#
# Run as root from the run's working directory (relative paths are taken from
# there). Every value comes in as an argument and is only ever passed on as
# one: it is never put into a shell string.
#
# load: replaces gwt-run with a container of the docker-archive ARCHIVE (TAG
#   names it for the reader; the archive's own tag is used) and prints, last,
#   GWT-RUN {"container":"gwt-run","arch":"<arch>","os":"<os>"}
# exec: runs CMD (as `docker exec` would: no entrypoint) in gwt-run, or with no
#   CMD the image's ENTRYPOINT plus CMD (as `docker run` would), with the
#   host's network. Output streams; the exit code is the program's.
# shell: an interactive shell (for a pty): /bin/sh, /bin/bash or /busybox/sh.
# serve: the default command with a terminal (for a pty): a server's log.
# request: an HTTP request from the VM to a server in gwt-run, with curl. URL
#   must be http://localhost:PORT/... or http://127.0.0.1:PORT/... Writes
#   OUTDIR/headers and OUTDIR/body (the first 5 MiB) and prints, last,
#   GWT-RESPONSE {"status":N,"time":S,"size":BYTES,"truncated":B,"curl":CODE}
#   (status 0 when there was no answer: CODE is curl's exit code, 7 refused,
#   28 timed out).
# ls: one GWT-LS {"name","type":"file|dir|link|other","size","mode","target"}
#   line per entry of the directory PATH in the container's file system.
# get: copies the regular file PATH (at most 100 MiB) to OUT.
# inspect: GWT-INSPECT <the image's buildah inspect JSON, one line>
# stop: ends gwt-run's processes, removes it and its image; GWT-STOPPED.
#
# PATH is inside the container's root. Symlinks are followed on the host side
# only while they stay in the root: a path that leaves it is refused.
#
# Exit codes: 0 ok; 2 bad arguments (or no shell, no default command); 4
# engine setup failed; 5 no container (load first); 6 path refused (outside
# the root, not a directory for ls, not a regular file or too big for get); 7
# URL refused; exec, shell and serve pass the program's code through.
# The driver's own failures print "GWT-ERROR <code> <reason>" first.
set -u

die() { # code reason
	echo "GWT-ERROR $1 $2" >&2
	exit "$1"
}

case "$0" in */*) here=${0%/*} ;; *) here=. ;; esac
. "$here/common.sh"

CONTAINER=gwt-run
STATE=/run/gwt-run.image # the loaded image's ID, for inspect and stop
MAX_BODY=5242880         # request: response body kept (5 MiB)
MAX_GET=104857600        # get: largest file (100 MiB)

[ "$#" -ge 1 ] || die 2 "usage: run.sh load|exec|shell|serve|request|ls|get|inspect|stop ..."
sub=$1
shift

setup_scratch

need_container() {
	bah inspect --type container "$CONTAINER" >/dev/null 2>&1 || die 5 "no container: start it first"
}

# The image's platform -> the binfmt_misc entry it needs (arm64 is native).
register_for() { # arch
	case "$1" in
	amd64) register_binfmt x86_64 ;;
	386) register_binfmt i386 ;;
	arm) register_binfmt arm ;;
	esac
}

# The image's ENTRYPOINT then CMD, one NUL-terminated word each, into $1.
default_command() { # file
	bah inspect --type container \
		--format '{{range .OCIv1.Config.Entrypoint}}{{printf "%s\x00" .}}{{end}}{{range .OCIv1.Config.Cmd}}{{printf "%s\x00" .}}{{end}}' \
		"$CONTAINER" > "$1" || die 4 "engine setup failed: cannot read the image's default command"
}

# Stop every process of gwt-run: the trees under its `buildah run`s.
kill_tree() { # pid
	for child in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$child"; done
	kill -9 "$1" 2>/dev/null
}
stop_processes() {
	for pid in $(pgrep -f "^buildah .* run .*$CONTAINER" 2>/dev/null); do kill_tree "$pid"; done
}

# The container's root, mounted (unmounted again by the caller with unmount).
mount_root() {
	root=$(bah mount "$CONTAINER") || die 4 "engine setup failed: cannot mount the container"
	[ -d "$root" ] || die 4 "engine setup failed: cannot mount the container"
}
unmount_root() { bah umount "$CONTAINER" >/dev/null 2>&1; }

# PATH in the container -> its canonical host path in $resolved, or exit 6.
# realpath follows symlinks on the host: one that points out of the root (an
# absolute target, or too many ..) gives a path outside it, which is refused.
resolve_in_root() { # path
	case "$1" in /*) ;; *) unmount_root; die 6 "the path must start with /" ;; esac
	case "$1" in *"
"*) unmount_root; die 6 "the path has a newline" ;; esac
	resolved=$(realpath "$root$1" 2>/dev/null) || { unmount_root; die 6 "no such path"; }
	case "$resolved" in
	"$root" | "$root"/*) ;;
	*) unmount_root; die 6 "the path leads out of the container" ;;
	esac
}

# A JSON string for $1 (control characters other than \n \t \r become ?).
json_str() {
	s=$1
	s=${s//\\/\\\\}
	s=${s//\"/\\\"}
	s=${s//"
"/\\n}
	s=${s//"	"/\\t}
	s=${s//$(printf '\r')/\\r}
	s=${s//[[:cntrl:]]/?}
	printf '"%s"' "$s"
}

case "$sub" in
load)
	[ "$#" -eq 2 ] || die 2 "usage: run.sh load ARCHIVE TAG"
	archive=$1
	[ -f "$archive" ] || die 2 "no image archive at the given path"
	case "$archive" in *:*) die 2 "the archive path has a colon" ;; esac
	stop_processes
	bah rm "$CONTAINER" >/dev/null 2>&1
	if [ -s "$STATE" ]; then bah rmi -f "$(cat "$STATE")" >/dev/null 2>&1; fi
	rm -f "$STATE"
	bah from --quiet --name "$CONTAINER" "docker-archive:$archive" >/dev/null ||
		die 4 "engine setup failed: cannot create the container from the image"
	bah inspect --type container --format '{{.FromImageID}}' "$CONTAINER" > "$STATE" ||
		die 4 "engine setup failed: cannot read the container"
	arch=$(bah inspect --type container --format '{{.OCIv1.Architecture}}' "$CONTAINER") ||
		die 4 "engine setup failed: cannot read the container"
	os=$(bah inspect --type container --format '{{.OCIv1.OS}}' "$CONTAINER") ||
		die 4 "engine setup failed: cannot read the container"
	register_for "$arch"
	printf 'GWT-RUN {"container":"%s","arch":%s,"os":%s}\n' "$CONTAINER" "$(json_str "$arch")" "$(json_str "$os")"
	exit 0
	;;

exec | serve)
	# Rebuilt in place into buildah run's arguments: OPTIONS CONTAINER -- CMD...
	n=$#
	cmdwords=-1 # -1 until "--"
	if [ "$sub" = serve ]; then
		[ "$n" -eq 0 ] || die 2 "usage: run.sh serve"
		set -- "$CONTAINER" --
		cmdwords=0
		n=0
	fi
	while [ "$n" -gt 0 ]; do
		a=$1
		shift
		n=$((n - 1))
		if [ "$cmdwords" -ge 0 ]; then
			set -- "$@" "$a"
			cmdwords=$((cmdwords + 1))
			continue
		fi
		case "$a" in
		--)
			set -- "$@" "$CONTAINER" --
			cmdwords=0
			;;
		--workdir | --env)
			[ "$n" -gt 0 ] || die 2 "$a needs a value"
			v=$1
			shift
			n=$((n - 1))
			[ -n "$v" ] || die 2 "$a needs a value"
			if [ "$a" = --env ]; then
				case "$v" in [!=]*=*) ;; *) die 2 "--env wants K=V" ;; esac
				set -- "$@" --env "$v"
			else
				set -- "$@" --workingdir "$v"
			fi
			;;
		*) die 2 "unknown option (put the command after --)" ;;
		esac
	done
	[ "$cmdwords" -ge 0 ] || die 2 "put the command after --"
	need_container
	arch=$(bah inspect --type container --format '{{.OCIv1.Architecture}}' "$CONTAINER") && register_for "$arch"
	if [ "$cmdwords" -eq 0 ]; then
		cmdfile=$(mktemp) || die 4 "engine setup failed: cannot create a temporary file"
		default_command "$cmdfile"
		[ -s "$cmdfile" ] || { rm -f "$cmdfile"; die 2 "the image has no default command"; }
		while IFS= read -r -d '' word; do set -- "$@" "$word"; done < "$cmdfile"
		rm -f "$cmdfile"
	fi
	if [ "$sub" = serve ]; then
		exec buildah --storage-driver "$driver" run -t --network host "$@"
	fi
	exec buildah --storage-driver "$driver" run --network host "$@"
	;;

shell)
	[ "$#" -eq 0 ] || die 2 "usage: run.sh shell"
	need_container
	arch=$(bah inspect --type container --format '{{.OCIv1.Architecture}}' "$CONTAINER") && register_for "$arch"
	mount_root
	shell=
	for s in /bin/sh /bin/bash /busybox/sh; do
		if [ -e "$root$s" ] || [ -L "$root$s" ]; then
			shell=$s
			break
		fi
	done
	unmount_root
	[ -n "$shell" ] || die 2 "no shell in the image"
	exec buildah --storage-driver "$driver" run -t --network host "$CONTAINER" -- "$shell"
	;;

request)
	[ "$#" -ge 3 ] || die 2 "usage: run.sh request METHOD URL OUTDIR [--header H]... [--data-file F] [--timeout S]"
	method=$1 url=$2 outdir=$3
	shift 3
	case "$method" in *"
"*) die 2 "bad method" ;; esac
	printf '%s\n' "$method" | grep -Eqx '[A-Z]{1,16}' || die 2 "bad method"
	case "$url" in *"
"*) die 7 "only http://localhost:PORT/ and http://127.0.0.1:PORT/ can be requested" ;; esac
	printf '%s\n' "$url" | grep -Eqx 'http://(localhost|127\.0\.0\.1):[0-9]{1,5}/[^[:space:][:cntrl:]]*' ||
		die 7 "only http://localhost:PORT/ and http://127.0.0.1:PORT/ can be requested"
	timeout=30
	data=
	# curl's options, rebuilt in place.
	n=$#
	while [ "$n" -gt 0 ]; do
		a=$1
		shift
		n=$((n - 1))
		[ "$n" -gt 0 ] || die 2 "$a needs a value"
		v=$1
		shift
		n=$((n - 1))
		case "$a" in
		--header)
			case "$v" in *"
"* | *"$(printf '\r')"*) die 2 "a header has a line break" ;; esac
			printf '%s\n' "$v" | grep -Eqx "[A-Za-z0-9!#$%&'*+.^_\`|~-]+:.*" || die 2 "a header wants Name: value"
			set -- "$@" -H "$v"
			;;
		--data-file)
			[ -f "$v" ] || die 2 "no data file at the given path"
			data=$v
			;;
		--timeout)
			printf '%s\n' "$v" | grep -Eqx '[0-9]{1,3}' && [ "$v" -ge 1 ] && [ "$v" -le 120 ] || die 2 "--timeout wants 1 to 120 seconds"
			timeout=$v
			;;
		*) die 2 "unknown option" ;;
		esac
	done
	[ -z "$data" ] || set -- "$@" --data-binary "@$data"
	if [ "$method" = HEAD ]; then set -- "$@" --head; else set -- "$@" -X "$method"; fi
	case "$outdir" in *"
"*) die 2 "bad output directory" ;; esac
	mkdir -p -- "$outdir" || die 2 "cannot create the output directory"
	rm -f -- "$outdir/headers" "$outdir/body"
	: > "$outdir/headers"
	# The body goes through head: at most MAX_BODY bytes are kept (one more
	# is read to tell a full body from a cut one). curl's figures go to the
	# end of its stderr, after any error message.
	{
		/usr/bin/curl -sS --globoff --path-as-is --noproxy '*' --max-time "$timeout" \
			-D "$outdir/headers" -o - -w '%{stderr}\nGWT-W %{http_code} %{time_total} %{size_download}\n' \
			"$@" --url "$url" 2> "$outdir/.curl.err"
		echo "$?" > "$outdir/.curl.rc"
	} | head -c "$((MAX_BODY + 1))" > "$outdir/body"
	rc=$(cat "$outdir/.curl.rc" 2>/dev/null)
	w=$(grep '^GWT-W ' "$outdir/.curl.err" | tail -n 1)
	grep -v -e '^GWT-W ' -e '^$' "$outdir/.curl.err" >&2
	rm -f -- "$outdir/.curl.err" "$outdir/.curl.rc"
	set -- $w
	code=${2:-0} time=${3:-0} size=${4:-0}
	printf '%s\n' "$code" | grep -Eqx '[0-9]{1,3}' || code=0
	code=$(expr "$code" + 0)
	printf '%s\n' "$time" | grep -Eqx '[0-9]+(\.[0-9]+)?' || time=0
	printf '%s\n' "$size" | grep -Eqx '[0-9]+' || size=0
	[ "$method" != HEAD ] || : > "$outdir/body"
	truncated=false
	if [ "$(wc -c < "$outdir/body")" -gt "$MAX_BODY" ]; then
		truncated=true
		head -c "$MAX_BODY" "$outdir/body" > "$outdir/.body" && mv -f -- "$outdir/.body" "$outdir/body"
		# curl's write error from head closing the pipe is not a failure.
		[ "$rc" != 23 ] || rc=0
	fi
	printf '%s\n' "$rc" | grep -Eqx '[0-9]+' || rc=1
	printf 'GWT-RESPONSE {"status":%s,"time":%s,"size":%s,"truncated":%s,"curl":%s}\n' "$code" "$time" "$size" "$truncated" "$rc"
	exit 0
	;;

ls)
	[ "$#" -eq 1 ] || die 2 "usage: run.sh ls PATH"
	need_container
	mount_root
	resolve_in_root "$1"
	[ -d "$resolved" ] || { unmount_root; die 6 "not a directory"; }
	cd -- "$resolved" || { unmount_root; die 6 "cannot open the directory"; }
	count=0
	for f in .[!.]* ..?* *; do
		[ -e "$f" ] || [ -L "$f" ] || continue
		count=$((count + 1))
		if [ "$count" -gt 2000 ]; then
			echo "GWT-LS-MORE"
			break
		fi
		target=null
		if [ -L "$f" ]; then
			type=link
			target=$(json_str "$(readlink -- "$f")")
		elif [ -d "$f" ]; then
			type=dir
		elif [ -f "$f" ]; then
			type=file
		else
			type=other
		fi
		sm=$(stat -c '%s %a' -- "$f" 2>/dev/null) || sm='0 0'
		size=${sm% *} mode=${sm#* }
		printf 'GWT-LS {"name":%s,"type":"%s","size":%s,"mode":"%04d","target":%s}\n' \
			"$(json_str "$f")" "$type" "$size" "$mode" "$target"
	done
	cd / && unmount_root
	exit 0
	;;

get)
	[ "$#" -eq 2 ] || die 2 "usage: run.sh get PATH OUT"
	path=$1 out=$2
	need_container
	mount_root
	resolve_in_root "$path"
	[ -f "$resolved" ] || { unmount_root; die 6 "not a regular file"; }
	size=$(stat -c %s -- "$resolved") || { unmount_root; die 6 "cannot read the file"; }
	[ "$size" -le "$MAX_GET" ] || { unmount_root; die 6 "the file is bigger than 100 MiB"; }
	case "$out" in */*) mkdir -p -- "${out%/*}" ;; esac
	cp -- "$resolved" "$out" || { unmount_root; die 4 "cannot copy the file"; }
	unmount_root
	exit 0
	;;

inspect)
	[ "$#" -eq 0 ] || die 2 "usage: run.sh inspect"
	need_container
	id=$(cat "$STATE" 2>/dev/null)
	[ -n "$id" ] || die 5 "no container: start it first"
	info=$(bah inspect --type image --format '{{json .}}' "$id") || die 4 "engine setup failed: cannot inspect the image"
	printf 'GWT-INSPECT %s\n' "$info" | tr -d '\n'
	echo
	exit 0
	;;

stop)
	[ "$#" -eq 0 ] || die 2 "usage: run.sh stop"
	stop_processes
	bah rm "$CONTAINER" >/dev/null 2>&1
	if [ -s "$STATE" ]; then bah rmi -f "$(cat "$STATE")" >/dev/null 2>&1; fi
	rm -f "$STATE"
	echo "GWT-STOPPED"
	exit 0
	;;
esac

die 2 "unknown subcommand"
