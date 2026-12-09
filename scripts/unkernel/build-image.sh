#!/usr/bin/env bash
# Builds gwt-1.erofs, the GoodWebTools Linux image for unkernel: the released
# Alpine image of the pinned unkernel version plus the packages in
# packages.txt, esptool from PyPI, font.py and the notice page.
#
#   sudo scripts/unkernel/build-image.sh       (root: owners, setuid bits, apk)
#
# The Dockerfile Build image, gwt-docker-2.erofs, is the same base plus the
# packages in packages-docker.txt (buildah, qemu-user, curl), the build and
# run drivers and the containers config in docker/ and its own notice,
# NOTICE-docker.md (no pip, no font.py):
#
#   sudo IMAGE=gwt-docker-2 PACKAGES=packages-docker.txt scripts/unkernel/build-image.sh
#
# Needs: curl, GNU tar, python3 with pip, mkfs.erofs >= 1.7 (lz4hc, --tar),
# npm and Node >= 24 (NODE='npx -y node@24' where node is older).
# Outputs in $OUT (default scripts/unkernel/out, git-ignored): $IMAGE.erofs and
# $IMAGE.json ({ size, sha256 }; check-image.mjs adds firstUseMB to gwt-1's).
# Runs on aarch64 (the CI runner) and on x86_64; Alpine's packages are
# always the aarch64 ones.
set -euo pipefail

UNKERNEL_VERSION=0.3.0-261208-e33fa0c
ALPINE_BRANCH=v3.24
ALPINE_MIRROR=https://dl-cdn.alpinelinux.org/alpine
IMAGE="${IMAGE:-gwt-1}"
PACKAGES="${PACKAGES:-packages.txt}"
DISTRO_NAME=gwt
PIP_PACKAGES=(esptool==5.7.0 esp-pylib==1.2.1 rich-click==1.9.9 click==8.5.1)

here="$(cd "$(dirname "$0")" && pwd)"
out="${OUT:-$here/out}"
node=(${NODE:-node})
host_arch="$(uname -m)"
case "$IMAGE:$PACKAGES" in
gwt-1:packages.txt) docker=0 ;;
gwt-docker-2:packages-docker.txt) docker=1 ;;
*) echo "unknown variant IMAGE=$IMAGE PACKAGES=$PACKAGES" >&2; exit 2 ;;
esac

mkdir -p "$out/dl"
cd "$out"

echo "== unkernel $UNKERNEL_VERSION (for guest.mjs)"
if [ ! -f "$here/node_modules/unkernel/package.json" ] ||
	! grep -q "\"version\": \"$UNKERNEL_VERSION\"" "$here/node_modules/unkernel/package.json"; then
	npm install --no-save --no-package-lock --prefix "$here" "unkernel@$UNKERNEL_VERSION"
fi

echo "== alpine.erofs of the unkernel release, checked against distros.json"
release="https://github.com/pithings/unkernel/releases/download/v$UNKERNEL_VERSION"
curl -fsSL -o dl/distros.json "$release/distros.json"
read -r want_size want_sha < <(python3 -c '
import json, sys
d = next(d for d in json.load(open(sys.argv[1]))["distros"] if d["name"] == "alpine")
print(d["size"], d["sha256"])' dl/distros.json)
if [ ! -f dl/alpine.erofs ] || [ "$(sha256sum < dl/alpine.erofs | cut -d' ' -f1)" != "$want_sha" ]; then
	curl -fsSL -o dl/alpine.erofs "$release/alpine.erofs"
fi
got_sha="$(sha256sum < dl/alpine.erofs | cut -d' ' -f1)"
got_size="$(stat -c %s dl/alpine.erofs)"
if [ "$got_sha" != "$want_sha" ] || [ "$got_size" != "$want_size" ]; then
	echo "alpine.erofs: $got_size bytes, $got_sha; distros.json says $want_size, $want_sha" >&2
	exit 1
fi

echo "== base tree (read by the unkernel guest: alpine.erofs is zstd-compressed)"
"${node[@]}" "$here/guest.mjs" extract dl/alpine.erofs dl/alpine.tar
# The base is never unpacked here: the new files go to a separate tree
# (layer), which starts with only apk's state and the accounts from the base,
# and is appended to the base's tar stream (a later entry replaces an earlier
# one in mkfs.erofs --tar).
rm -rf layer
mkdir layer
tar -xpf dl/alpine.tar --numeric-owner -C layer ./etc/apk ./lib/apk ./etc/passwd ./etc/group
test -f layer/lib/apk/db/installed

echo "== apk-tools-static ($host_arch)"
curl -fsSL -o dl/APKINDEX.tar.gz "$ALPINE_MIRROR/$ALPINE_BRANCH/main/$host_arch/APKINDEX.tar.gz"
apk_ver="$(tar -xzOf dl/APKINDEX.tar.gz APKINDEX | awk '$0 == "P:apk-tools-static" { f = 1 } f && /^V:/ { v = substr($0, 3); f = 0 } END { print v }')"
curl -fsSL -o dl/apk-tools-static.apk "$ALPINE_MIRROR/$ALPINE_BRANCH/main/$host_arch/apk-tools-static-$apk_ver.apk"
rm -rf dl/apk-tools && mkdir dl/apk-tools
tar -xzf dl/apk-tools-static.apk -C dl/apk-tools sbin/apk.static 2>/dev/null || test -x dl/apk-tools/sbin/apk.static
apk="$out/dl/apk-tools/sbin/apk.static"

echo "== packages (aarch64)"
printf '%s\n' "$ALPINE_MIRROR/$ALPINE_BRANCH/main" "$ALPINE_MIRROR/$ALPINE_BRANCH/community" > layer/etc/apk/repositories
mapfile -t packages < <(grep -v '^[[:space:]]*\(#\|$\)' "$here/$PACKAGES")
# --no-scripts: the layer has no shell to run them in (and an x86 host could
# not run them); none of these packages needs its scripts to work.
"$apk" --root "$out/layer" --arch aarch64 --no-cache --no-interactive --no-scripts \
	--update-cache add "${packages[@]}"

if [ "$docker" = 1 ]; then
	echo "== GoodWebTools files (Dockerfile Build)"
	# Its own name: root changes kept on a data disk go to /data/distros/gwtdocker.
	printf '%s\n' gwtdocker > layer/usr/lib/kw-distro
	install -D -m 644 "$here/NOTICE-docker.md" layer/usr/share/doc/gwt/NOTICE.md
	install -D -m 755 "$here/docker/build.sh" layer/usr/share/gwt/build.sh
	install -D -m 755 "$here/docker/run.sh" layer/usr/share/gwt/run.sh
	install -D -m 644 "$here/docker/common.sh" layer/usr/share/gwt/common.sh
	# Replace the package's own registries.conf / containers.conf (apk keeps
	# no .apk-new for files the layer writes before mkfs).
	install -D -m 644 "$here/docker/registries.conf" layer/etc/containers/registries.conf
	install -D -m 644 "$here/docker/containers.conf" layer/etc/containers/containers.conf
	printf '%s-%s\n' "$IMAGE" "$(cat layer/lib/apk/db/installed "$here/$PACKAGES" "$here/NOTICE-docker.md" "$here/docker/build.sh" "$here/docker/run.sh" "$here/docker/common.sh" "$here/docker/registries.conf" "$here/docker/containers.conf" | sha256sum | cut -c1-16)" > layer/usr/lib/kw-image
	rm -rf layer/var/cache/apk layer/tmp
	chown -R 0:0 layer/usr/share/doc/gwt layer/usr/share/gwt layer/usr/lib/kw-distro layer/usr/lib/kw-image layer/etc/containers
else
	# What the skipped scripts did that matters: pinentry's post-install picks
	# the curses pinentry (gpg asks for passphrases through it).
	[ -e layer/usr/bin/pinentry ] || ln -s pinentry-curses layer/usr/bin/pinentry

	echo "== esptool (pip, pure Python)"
	pyver="$(cd layer/usr/lib && ls -d python3.* | head -1)"
	site="layer/usr/lib/$pyver/site-packages"
	test -d "$site"
	rm -rf dl/pip
	python3 -m pip install --quiet --disable-pip-version-check --no-compile --no-deps \
		--target "$out/dl/pip" "${PIP_PACKAGES[@]}"
	rm -rf dl/pip/bin
	cp -r dl/pip/. "$site/"
	for name in esptool espefuse espsecure; do
		printf '#!/usr/bin/python3\nimport sys\nfrom %s import _main\nsys.exit(_main())\n' "$name" > "layer/usr/bin/$name"
		chmod 755 "layer/usr/bin/$name"
	done

	echo "== GoodWebTools files"
	printf '%s\n' "$DISTRO_NAME" > layer/usr/lib/kw-distro
	install -D -m 644 "$here/NOTICE.md" layer/usr/share/doc/gwt/NOTICE.md
	install -D -m 644 "$here/font.py" layer/usr/share/gwt/font.py
	printf '%s-%s\n' "$IMAGE" "$(cat layer/lib/apk/db/installed "$here/packages.txt" "$here/font.py" | sha256sum | cut -c1-16)" > layer/usr/lib/kw-image
	rm -rf layer/var/cache/apk layer/tmp
	chown -R 0:0 "$site" layer/usr/share/doc/gwt layer/usr/share/gwt layer/usr/lib/kw-distro layer/usr/lib/kw-image layer/usr/bin/esp*
fi

# One tar stream, the base then the layer, made into $IMAGE.erofs. The layer's
# directories that the base has already are left out, so the base's owners
# and modes stay (/tmp, /root, /home/user, ...).
make_image() {
	export LC_ALL=C
	tar -tf dl/alpine.tar | sed 's:/$::' | sort -u > dl/base.list
	(cd layer && find . -mindepth 1 -type d) | sort | comm -23 - dl/base.list > dl/layer.dirs
	{ cat dl/layer.dirs; (cd layer && find . -mindepth 1 ! -type d); } | sort > dl/layer.list
	cp dl/alpine.tar dl/gwt.tar
	tar -rf dl/gwt.tar --numeric-owner --no-recursion -C layer -T dl/layer.list
	rm -f "$IMAGE.erofs"
	mkfs.erofs -zlz4hc -L kwroot --tar=f "$IMAGE.erofs" dl/gwt.tar
}

if [ "$docker" = 0 ]; then echo "== $IMAGE.erofs, first pass"; else echo "== $IMAGE.erofs"; fi
make_image

if [ "$docker" = 0 ]; then
	echo "== byte-compile the pip packages with the image's own python3"
	"${node[@]}" "$here/guest.mjs" compile "$IMAGE.erofs" dl/pip "/usr/lib/$pyver/site-packages"
	cp -r dl/pip/. "$site/"
	chown -R 0:0 "$site"

	echo "== $IMAGE.erofs"
	make_image
fi
size="$(stat -c %s "$IMAGE.erofs")"
sha="$(sha256sum < "$IMAGE.erofs" | cut -d' ' -f1)"
printf '{ "size": %s, "sha256": "%s" }\n' "$size" "$sha" > "$IMAGE.json"
echo "$out/$IMAGE.erofs: $size bytes ($((size / 1048576)) MiB), sha256 $sha"
