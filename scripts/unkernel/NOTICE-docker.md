# GoodWebTools Linux engine (image gwt-docker-2): licences and source code

The Dockerfile Build tool on GoodWebTools runs a real Linux system in your browser tab,
builds container images in it and runs them there. Your browser downloads the parts below from goodwebtools.com
and runs them on your device. Base images and packages your Dockerfile asks for are fetched
through GoodWebTools' build relay; your Dockerfile and build context stay in your browser.
Each part keeps its own licence. For the GPL, LGPL and AGPL programs, the corresponding
source is at the links given: Alpine Linux's build recipe (`aports`) at the exact commit each
package was built from, and the upstream project.

## The engine

| Part | What it does | Licence | Version | Source |
|---|---|---|---|---|
| unkernel SDK (JavaScript) | Loads and runs the Linux kernel in the page | MIT | [unkernel 0.3.0-261208-e33fa0c](https://www.npmjs.com/package/unkernel/v/0.3.0-261208-e33fa0c) | <https://github.com/pithings/unkernel> (`js/`) |
| Linux kernel, compiled to WebAssembly (`unkernel.wasm`) | The operating system kernel | GPL-2.0-only | Linux 7.3.8 with unkernel's patches, as shipped in unkernel 0.3.0-261208-e33fa0c | <https://github.com/pithings/unkernel> (`kernel/patches/linux`, rebuilt by `./setup.sh`) and <https://www.kernel.org/>; the bundled BusyBox (GPL-2.0) and other parts are listed in the package's [THIRD-PARTY.md](https://github.com/pithings/unkernel/blob/main/THIRD-PARTY.md) |

## The Dockerfile Build image

`gwt-docker-2.erofs`, used only by the Dockerfile Build tool, is the Alpine Linux 3.24 image
released with unkernel `0.3.0-261208-e33fa0c` plus the programs below, installed unmodified from Alpine's aarch64 packages (branch
`v3.24`), with Buildah's dependencies (among them slirp4netns, GPL-2.0-or-later; GPGME and
GnuPG, LGPL-2.1-or-later and GPL-3.0-or-later; GLib, LGPL-2.1-or-later). `qemu-i386` and
`qemu-arm` come from the same QEMU package recipe as `qemu-x86_64`.

| Program | Used for | Licence | Package | Source |
|---|---|---|---|---|
| Buildah 1.44 | Builds the image from your Dockerfile | Apache-2.0 | [buildah 1.44.0-r2](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/buildah) | [aports `community/buildah` @ `c02e0c037b`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/c02e0c037b032adc0301e2027ad0f3a1c0b98a7a/community/buildah); upstream <https://github.com/containers/buildah> |
| containers-common 0.64 | Buildah's registry, policy and storage settings | Apache-2.0 | [containers-common 0.64.2-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/containers-common) | [aports `community/containers-common` @ `2b9df01bba`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/2b9df01bba02bb91b4f30c349de313ed271236af/community/containers-common); upstream <https://github.com/containers/common> |
| crun 1.31 | OCI runtime Buildah depends on | GPL-2.0-or-later AND LGPL-2.1-or-later | [crun 1.31-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/crun) | [aports `community/crun` @ `267ae2d499`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/267ae2d4995f339f1d9fa82cb5bdab2510e28329/community/crun); upstream <https://github.com/containers/crun> |
| netavark 1.17 | Container networking Buildah depends on | Apache-2.0 | [netavark 1.17.2-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/netavark) | [aports `community/netavark` @ `a1db819e67`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/a1db819e677ab67750b8d7c005ab37a368a46676/community/netavark); upstream <https://github.com/containers/netavark> |
| QEMU 11.0 user mode (`qemu-x86_64`, `qemu-i386`, `qemu-arm`) | Runs `RUN` steps for linux/amd64, linux/386 and linux/arm/v7 | GPL-2.0-only AND LGPL-2.1-only | [qemu-x86_64 11.0.5-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/qemu-x86_64) | [aports `community/qemu` @ `3614ae84de`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/3614ae84de5c96cee8470cc11640ee1b208c1bf1/community/qemu); upstream <https://www.qemu.org/> |
| bsdtar (libarchive 3.8) | Unpacks a .zip / .tar build context | BSD-2-Clause AND BSD-3-Clause | [libarchive-tools 3.8.11-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/libarchive-tools) | [aports `main/libarchive` @ `931582d4d8`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/931582d4d89b89606f5dbecc5d3824efcd2fb8a1/main/libarchive); upstream <https://www.libarchive.org/> |
| curl 8.23 | Sends the requests you make to a server running in your built image | curl | [curl 8.23.0-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/curl) | [aports `main/curl` @ `c65a7b3f6d`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/c65a7b3f6d6bc4b3c0a8a6fff759d8fd05a167ce/main/curl); upstream <https://curl.se/> |

GoodWebTools' own files in this image, `/usr/share/gwt/build.sh`, `run.sh` and `common.sh` and the Buildah settings in
`/etc/containers/registries.conf` and `/etc/containers/containers.conf`, are part of GoodWebTools
(<https://github.com/slaveofcode/goodwebtools>, MIT). Images you build are pulled through
GoodWebTools' registry relay and built in your browser tab.

The full licence texts ship with the packages, inside the image under `/usr/share/licenses`.

The base system: [busybox 1.37.0-r31](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/busybox) (GPL-2.0-only; [aports `main/busybox` @ `c3ef5d10e6`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/c3ef5d10e6ef6528852c51f0564963e2f8c1be19/main/busybox)), [musl 1.2.6-r3](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/musl) (MIT; [aports `main/musl` @ `8f79d39391`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/8f79d39391b46d6dbf1800fb68b8212a21d5ee2e/main/musl)), [apk-tools 3.0.9-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/apk-tools) (GPL-2.0-only; [aports `main/apk-tools` @ `13685e8f2c`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/13685e8f2cf1c103cbba2fb9efcfcf19f4918df0/main/apk-tools)), [alpine-baselayout 3.7.2-r1](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/alpine-baselayout) (GPL-2.0-only; [aports `main/alpine-baselayout` @ `60a7585bba`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/60a7585bbab2fa0f762504eb617dbca90216e31f/main/alpine-baselayout)).

Other libraries these programs depend on come from Alpine's packages too and carry their own
licences; `apk info -L` and `/usr/share/licenses` inside the image list them.
