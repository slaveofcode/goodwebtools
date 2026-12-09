#!/bin/sh
# GoodWebTools Dockerfile Build driver (gwt-docker-2, /usr/share/gwt/build.sh).
#
#   sh /usr/share/gwt/build.sh PLATFORM TAG DOCKERFILE CONTEXT OUTDIR \
#      [--target STAGE] [--build-arg K=V]...
#
# Run as root from the run's working directory (relative paths are taken
# from there). CONTEXT is a directory, or a .zip/.tar/.tar.gz archive file
# that is unpacked here (absolute and ".." member names are refused).
# Every value comes in as an argument and is only ever passed on as one: it
# is never put into a shell string.
#
# Streams buildah's output, with "GWT-STEP <what>" lines between the phases.
# On success OUTDIR has image.tar (docker-archive, tagged TAG) and
# image.oci.tar (oci-archive), and the last line printed is
#   GWT-RESULT {"size":<bytes of image.tar>,"digest":"sha256:<image id>","arch":"amd64","os":"linux","tag":"<TAG>"}
# Exit codes: 0 ok; 2 bad arguments (user input: argv, tag, missing files);
# 3 unsupported platform; 4 engine setup failed (binfmt_misc, scratch mounts,
# copying the context or Dockerfile to scratch, e.g. a full disk); 6 bad
# context archive; otherwise buildah's (a buildah code of 2, 3, 4 or 6 becomes
# 1). The driver's own failures print "GWT-ERROR <code> <reason>" first.
#
# Storage: container storage, the context copy and big temporary files live
# on the scratch file system: the data disk at /data when one is attached
# (ext4), else a tmpfs (guest memory). Pulled base images stay there for the
# next build in the same session; the built image is removed after export.
set -u

die() { # code reason
	echo "GWT-ERROR $1 $2" >&2
	exit "$1"
}

[ "$#" -ge 5 ] || die 2 "usage: build.sh PLATFORM TAG DOCKERFILE CONTEXT OUTDIR [--target STAGE] [--build-arg K=V]..."
platform=$1 tag=$2 dockerfile=$3 context=$4 outdir=$5
shift 5

# Optional arguments, collected into "$@" for buildah (positional
# parameters are the only array in sh).
n=$#
while [ "$n" -gt 0 ]; do
	opt=$1
	shift
	n=$((n - 1))
	case "$opt" in
	--target | --build-arg)
		[ "$n" -gt 0 ] || die 2 "$opt needs a value"
		val=$1
		shift
		n=$((n - 1))
		[ -n "$val" ] || die 2 "$opt needs a value"
		if [ "$opt" = --build-arg ]; then
			case "$val" in [!=]*=*) ;; *) die 2 "--build-arg wants K=V" ;; esac
		fi
		set -- "$@" "$opt" "$val"
		;;
	*) die 2 "unknown option" ;;
	esac
done

# TAG: a lowercase docker reference, name[:tag] (no registry port, no digest).
case "$tag" in *"
"*) die 2 "bad tag (want a lowercase name[:tag])" ;; esac
printf '%s\n' "$tag" | grep -Eqx '[a-z0-9]+([._-][a-z0-9]+)*(/[a-z0-9]+([._-][a-z0-9]+)*)*(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127})?' ||
	die 2 "bad tag (want a lowercase name[:tag])"
[ -f "$dockerfile" ] || die 2 "no Dockerfile at the given path"
[ -e "$context" ] || die 2 "no build context at the given path"
case "$outdir" in *:*) die 2 "the output directory name has a colon" ;; esac
mkdir -p -- "$outdir" || die 2 "cannot create the output directory"

# Platform -> the binfmt_misc entry it needs (arm64 runs natively).
binfmt=
case "$platform" in
linux/arm64 | linux/arm64/v8 | linux/aarch64) platform=linux/arm64 ;;
linux/amd64 | linux/x86_64) platform=linux/amd64 binfmt=x86_64 ;;
linux/386 | linux/i386) platform=linux/386 binfmt=i386 ;;
linux/arm/v7 | linux/arm) platform=linux/arm/v7 binfmt=arm ;;
*) die 3 "unsupported platform" ;;
esac

# --- engine setup (binfmt_misc, scratch, storage): common.sh, next to this file.
case "$0" in */*) here=${0%/*} ;; *) here=. ;; esac
. "$here/common.sh"
[ -z "$binfmt" ] || register_binfmt "$binfmt"
setup_scratch

# Leftovers of a cancelled build: working containers, built images that
# were never exported, and the context.
bah rm --all >/dev/null 2>&1
for ref in $(bah images --noheading --format '{{.Name}}:{{.Tag}}' 2>/dev/null); do
	case "$ref" in */gwt-build-*:* | gwt-build-*:*) bah rmi -f "$ref" >/dev/null 2>&1 ;; esac
done
rm -rf "$scratch/context" "$scratch/Dockerfile"
mkdir -p "$scratch/context" || die 4 "engine setup failed: cannot create the scratch directories"

# A full disk (base images of earlier builds in this session): start over.
avail=$(df -k "$scratch" | awk 'NR == 2 { print $4 }')
if [ -n "$avail" ] && [ "$avail" -lt 2097152 ]; then
	echo "GWT-STEP prune (less than 2 GiB free)"
	bah rmi --all --force >/dev/null 2>&1
fi

# --- the build context: a directory, or an archive file (zip, tar, tar.gz:
# bsdtar reads the format from the contents).
if [ -d "$context" ]; then
	cp -a -- "$context/." "$scratch/context/" || die 4 "engine setup failed: cannot copy the build context to scratch"
else
	[ -f "$context" ] || die 6 "the context archive is not a file"
	names=$scratch/tmp/context-names
	bsdtar -tf "$context" > "$names" 2>/dev/null || die 6 "cannot read the context archive"
	# Refuse absolute names and any ".." component (also Windows-style names).
	if grep -q -e '^/' -e '^\\' -e '^[A-Za-z]:' -e '\(^\|/\|\\\)\.\.\(/\|\\\|$\)' "$names"; then
		rm -f "$names"
		die 6 "the context archive has an absolute or .. member name"
	fi
	rm -f "$names"
	bsdtar -xf "$context" -C "$scratch/context" --no-same-owner || die 6 "cannot unpack the context archive"
fi
cp -- "$dockerfile" "$scratch/Dockerfile" || die 4 "engine setup failed: cannot copy the Dockerfile to scratch"

# --- build, export.
work=gwt-build-$$
# npm in RUN steps goes through the relay's package route (registry.npmjs.org
# is on Cloudflare, which the relay's sockets cannot reach). buildah build
# ignores containers.conf's env, so it is set for the build with --env and
# taken out of the image again with --unsetenv, unless the Dockerfile sets
# the registry itself.
if ! grep -qi 'npm_config_registry' "$scratch/Dockerfile"; then
	set -- --env "npm_config_registry=http://registry.npmjs.org.pkg.gwt/" --unsetenv npm_config_registry "$@"
fi
echo "GWT-STEP build $platform (storage $driver)"
bah build --platform "$platform" --network host --layers=false --jobs 1 \
	-f "$scratch/Dockerfile" -t "$work" "$@" "$scratch/context"
rc=$?
if [ "$rc" -ne 0 ]; then
	rm -rf "$scratch/context"
	case "$rc" in 2 | 3 | 4 | 6) rc=1 ;; esac
	exit "$rc"
fi
rm -rf "$scratch/context" "$scratch/Dockerfile"

finish() { # rc
	bah rmi -f "$work" >/dev/null 2>&1
	[ "$1" -eq 0 ] || rm -f "$outdir/image.tar" "$outdir/image.oci.tar"
	case "$1" in 0) ;; 2 | 3 | 4 | 6) exit 1 ;; *) exit "$1" ;; esac
}
echo "GWT-STEP export"
rm -f "$outdir/image.tar" "$outdir/image.oci.tar"
id=$(bah inspect --type image --format '{{.FromImageID}}' "$work") || finish $?
# Pushed by ID so the archives carry TAG only (not the working name).
bah push --quiet "$id" "docker-archive:$outdir/image.tar:$tag" || finish $?
bah push --quiet "$id" "oci-archive:$outdir/image.oci.tar:$tag" || finish $?
arch=$(bah inspect --type image --format '{{.OCIv1.Architecture}}' "$work") || finish $?
os=$(bah inspect --type image --format '{{.OCIv1.OS}}' "$work") || finish $?
size=$(wc -c < "$outdir/image.tar") || finish 1
finish 0
id=${id#sha256:}
# TAG passed the reference check above, so it needs no JSON escaping.
printf 'GWT-RESULT {"size":%s,"digest":"sha256:%s","arch":"%s","os":"%s","tag":"%s"}\n' \
	"$size" "$id" "$arch" "$os" "$tag"
