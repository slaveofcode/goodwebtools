#!/bin/sh
# Engine setup shared by the GoodWebTools drivers (/usr/share/gwt/build.sh and
# run.sh), sourced after they define die(): binfmt_misc entries for the
# emulated platforms, the scratch file system that container storage lives
# on, and bah (buildah with the storage driver).

# --- binfmt_misc: run the target's programs with qemu-user (flag F: the
# interpreter is opened now, so it works inside the build's chroot).
register_binfmt() {
	bm=/proc/sys/fs/binfmt_misc
	[ -e "$bm/register" ] || mount -t binfmt_misc binfmt_misc "$bm" 2>/dev/null
	[ -e "$bm/qemu-$1" ] && return 0
	# The base registers "$1" with its own launcher (/etc/kw-qemu, flag P),
	# which is not inside the build's chroot; the kernel refuses a second
	# entry with the same magic, so that one goes first.
	[ ! -e "$bm/$1" ] || echo -1 > "$bm/$1" || die 4 "engine setup failed: cannot replace the $1 binfmt_misc entry"
	case "$1" in
	x86_64) rule='\x7fELF\x02\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x02\x00\x3e\x00:\xff\xff\xff\xff\xff\xfe\xfe\x00\xff\xff\xff\xff\xff\xff\xff\xff\xfe\xff\xff\xff' ;;
	i386) rule='\x7fELF\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x02\x00\x03\x00:\xff\xff\xff\xff\xff\xfe\xfe\x00\xff\xff\xff\xff\xff\xff\xff\xff\xfe\xff\xff\xff' ;;
	arm) rule='\x7fELF\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x02\x00\x28\x00:\xff\xff\xff\xff\xff\xff\xff\x00\xff\xff\xff\xff\xff\xff\xff\xff\xfe\xff\xff\xff' ;;
	esac
	# One write(): the shell's printf writes in pieces, which register refuses.
	echo ":qemu-$1:M::$rule:/usr/bin/qemu-$1:F" > "$bm/register" ||
		die 4 "engine setup failed: cannot register qemu-$1 with binfmt_misc"
}
setup_scratch() {
	# --- scratch file system. Not the overlay root (overlay on overlay fails).
	if grep -q ' /data ext4 ' /proc/mounts; then
		scratch=/data/gwt-build
		# Deleted files give their blocks back to the host (an in-memory data
		# disk keeps every block written until it is discarded).
		grep -q ' /data ext4 [^ ]*discard' /proc/mounts || mount -o remount,discard /data 2>/dev/null
	else
		scratch=/run/gwt-build
		if ! grep -q " $scratch tmpfs " /proc/mounts; then
			mkdir -p "$scratch" && mount -t tmpfs -o mode=0700 gwt-build "$scratch" || die 4 "engine setup failed: cannot mount the scratch tmpfs"
		fi
	fi
	# overlay: kernel overlayfs on the scratch fs (vfs copies every layer: 3.6x
	# the space for node:22-slim, and no faster).
	driver=${GWT_STORAGE_DRIVER:-overlay}
	mkdir -p "$scratch/storage" "$scratch/tmp" /var/lib/containers /var/tmp ||
		die 4 "engine setup failed: cannot create the scratch directories"
	for pair in "$scratch/storage:/var/lib/containers" "$scratch/tmp:/var/tmp"; do
		if ! grep -q " ${pair#*:} " /proc/mounts; then
			mount --bind "${pair%%:*}" "${pair#*:}" || die 4 "engine setup failed: cannot bind the scratch storage"
		fi
	done
	export TMPDIR=/var/tmp BUILDAH_ISOLATION=chroot
	bah() { buildah --storage-driver "$driver" "$@"; }
}
