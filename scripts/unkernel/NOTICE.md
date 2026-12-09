# GoodWebTools Linux engine (images gwt-1 and gwt-docker-1): licences and source code

The Linux tools on GoodWebTools run a real Linux system in your browser tab. Your browser
downloads the parts below from goodwebtools.com and runs them on your device; nothing you
open in these tools is uploaded. Each part keeps its own licence. For the GPL, LGPL and
AGPL programs, the corresponding source is at the links given: Alpine Linux's build recipe
(`aports`) at the exact commit each package was built from, and the upstream project.

## The engine

| Part | What it does | Licence | Version | Source |
|---|---|---|---|---|
| unkernel SDK (JavaScript) | Loads and runs the Linux kernel in the page | MIT | [unkernel 0.3.0-261208-e33fa0c](https://www.npmjs.com/package/unkernel/v/0.3.0-261208-e33fa0c) | <https://github.com/pithings/unkernel> (`js/`) |
| Linux kernel, compiled to WebAssembly (`unkernel.wasm`) | The operating system kernel | GPL-2.0-only | Linux 7.3.8 with unkernel's patches, as shipped in unkernel 0.3.0-261208-e33fa0c | <https://github.com/pithings/unkernel> (`kernel/patches/linux`, rebuilt by `./setup.sh`) and <https://www.kernel.org/>; the bundled BusyBox (GPL-2.0) and other parts are listed in the package's [THIRD-PARTY.md](https://github.com/pithings/unkernel/blob/main/THIRD-PARTY.md) |

## The disk image

`gwt-1.erofs` is the Alpine Linux 3.24 image released with unkernel `0.3.0-261208-e33fa0c`, plus the
programs below, installed unmodified from Alpine's aarch64 packages (branch `v3.24`) or from
PyPI. The full licence texts ship with the packages, inside the image under
`/usr/share/licenses`, and on each package's page.

The base system: [busybox 1.37.0-r31](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/busybox) (GPL-2.0-only; [aports `main/busybox` @ `c3ef5d10e6`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/c3ef5d10e6ef6528852c51f0564963e2f8c1be19/main/busybox)), [musl 1.2.6-r3](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/musl) (MIT; [aports `main/musl` @ `8f79d39391`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/8f79d39391b46d6dbf1800fb68b8212a21d5ee2e/main/musl)), [apk-tools 3.0.9-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/apk-tools) (GPL-2.0-only; [aports `main/apk-tools` @ `13685e8f2c`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/13685e8f2cf1c103cbba2fb9efcfcf19f4918df0/main/apk-tools)), [alpine-baselayout 3.7.2-r1](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/alpine-baselayout) (GPL-2.0-only; [aports `main/alpine-baselayout` @ `60a7585bba`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/60a7585bbab2fa0f762504eb617dbca90216e31f/main/alpine-baselayout)).

| Program | Used for | Licence | Package | Source |
|---|---|---|---|---|
| pandoc 3.10 | Document Converter | GPL-2.0-or-later | [pandoc-cli 3.10-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/pandoc-cli) | [aports `community/pandoc-cli` @ `77901f1086`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/77901f1086be8541ce5a5bf4da07651770e0d375/community/pandoc-cli); upstream <https://github.com/jgm/pandoc> |
| Ghostscript 10.08 | PDF to PDF/A, Compress PDF | AGPL-3.0-or-later | [ghostscript 10.08.0-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/ghostscript) | [aports `community/ghostscript` @ `dc20f9e480`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/dc20f9e480e3cfd73350f1ffd0b66f2a3cc3f46d/community/ghostscript); upstream <https://github.com/ArtifexSoftware/ghostpdl> |
| LibRaw 0.22 (`dcraw_emu`, `raw-identify`) | Camera RAW to JPG/PNG, Image Converter | LGPL-2.1-only or CDDL-1.0 | [libraw-tools 0.22.2-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/libraw-tools) | [aports `community/libraw` @ `db4806b0ac`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/db4806b0ac10d3d792ab381504508a13c530484b/community/libraw); upstream <https://www.libraw.org/> |
| 7-Zip 26.01 (`7zz`) | Archive Extract, Zip | LGPL-2.0-only (with the unRAR restriction) | [7zip 26.01-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/7zip) | [aports `main/7zip` @ `95517ce1c5`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/95517ce1c51299aab27993a87b4d44f996ca1cba/main/7zip); upstream <https://7-zip.org/> |
| Python 3.14 | Code Scratchpad, the Python tools below | PSF-2.0 | [python3 3.14.10-r2](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/python3) | [aports `main/python3` @ `179ee5469b`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/179ee5469b64879728d220ccf91e5cc618fb4bd4/main/python3); upstream <https://www.python.org/> |
| fontTools 4.60 | Font Converter | MIT AND OFL-1.1 | [py3-fonttools 4.60.1-r1](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-fonttools) | [aports `community/py3-fonttools` @ `910089411b`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/910089411bf20608b24dc98349b76e4cbc8bbdec/community/py3-fonttools); upstream <https://github.com/fonttools/fonttools> |
| Brotli (Python) | WOFF2 in fontTools | MIT | [py3-brotli 1.2.1-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/py3-brotli) | [aports `main/brotli` @ `8313352127`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/8313352127992a9d82e2c2024494f6c38a4dffb4/main/brotli); upstream <https://github.com/google/brotli> |
| GnuPG 2.4 | PGP | GPL-3.0-or-later | [gnupg 2.4.9-r1](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/gnupg) | [aports `main/gnupg` @ `d71dde6670`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/d71dde667049817d90cb84fe7b1e21630784b52f/main/gnupg); upstream <https://www.gnupg.org/> |
| OpenSSL 3.5 | SSL Certificate & CSR | Apache-2.0 | [openssl 3.5.10-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/openssl) | [aports `main/openssl` @ `cfb6d67072`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/cfb6d6707229d0229667025f983ba271d3c02bec/main/openssl); upstream <https://www.openssl.org/> |
| OpenSSH 10.3 `ssh-keygen` | SSH Key Generator | SSH-OpenSSH (BSD-style) | [openssh-keygen 10.3_p1-r2](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/openssh-keygen) | [aports `main/openssh` @ `384e25e6bd`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/384e25e6bd1f2e7b30095900e48b570d46953510/main/openssh); upstream <https://www.openssh.com/portable.html> |
| AVRDUDE 8.1 | Arduino Uploader | GPL-2.0-or-later | [avrdude 8.1-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/avrdude) | [aports `community/avrdude` @ `308182d172`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/308182d1726981039a3e438dd7846550f13469aa/community/avrdude); upstream <https://github.com/avrdudes/avrdude> |
| Android platform tools 35 (`adb`, `fastboot`) | Android ADB & Fastboot | Apache-2.0, MIT | [android-tools 35.0.2-r21](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/android-tools) | [aports `community/android-tools` @ `89b983710c`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/89b983710cf59f6352bca8d55f536bebb2256e4a/community/android-tools); upstream <https://android.googlesource.com/platform/packages/modules/adb/> |
| dfu-util 0.11 | DFU devices | GPL-2.0-only | [dfu-util 0.11-r1](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/dfu-util) | [aports `community/dfu-util` @ `decfb83f5c`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/decfb83f5c632b8b55dfb8fcd66127c159ec6fe3/community/dfu-util); upstream <https://dfu-util.sourceforge.net/> |
| esptool 5.7.0 | ESP32 / ESP8266 Flasher | GPL-2.0-or-later | [PyPI esptool 5.7.0](https://pypi.org/project/esptool/5.7.0/) | <https://github.com/espressif/esptool> |
| esp-pylib 1.2.1 | esptool | Apache-2.0 | [PyPI esp-pylib 1.2.1](https://pypi.org/project/esp-pylib/1.2.1/) | <https://github.com/espressif/esp-pylib> |
| rich-click 1.9.9 | esptool | MIT | [PyPI rich-click 1.9.9](https://pypi.org/project/rich-click/1.9.9/) | <https://github.com/ewels/rich-click> |
| click 8.5.1 | esptool | BSD-3-Clause | [PyPI click 8.5.1](https://pypi.org/project/click/8.5.1/) | <https://github.com/pallets/click> |
| Rich | esptool | MIT | [py3-rich 15.0.0-r0](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-rich) | [aports `community/py3-rich` @ `719ecc8466`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/719ecc8466e8c30295d2af894fe3298d9209b0da/community/py3-rich); upstream <https://github.com/Textualize/rich> |
| pySerial | esptool | BSD-3-Clause | [py3-pyserial 3.5-r9](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-pyserial) | [aports `community/py3-pyserial` @ `19e0634e81`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/19e0634e816b32df8f01b47318391ff385d340a7/community/py3-pyserial); upstream <https://github.com/pyserial/pyserial> |
| cryptography | esptool | Apache-2.0 or BSD-3-Clause | [py3-cryptography 47.0.0-r0](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/py3-cryptography) | [aports `main/py3-cryptography` @ `4fc0c823f4`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/4fc0c823f4f7955d12ab4eaafce5a84bb56be6ba/main/py3-cryptography); upstream <https://github.com/pyca/cryptography> |
| IntelHex | esptool | MIT | [py3-intelhex 2.3.0-r6](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-intelhex) | [aports `community/py3-intelhex` @ `003adaccb9`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/003adaccb992a85dd7773fd5d4da100913899edf/community/py3-intelhex); upstream <https://github.com/python-intelhex/intelhex> |
| reedsolo | esptool | Unlicense or MIT-0 | [py3-reedsolo 1.7.0-r3](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-reedsolo) | [aports `community/py3-reedsolo` @ `800bbf918a`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/800bbf918a09768de29c938a3fd07f0f86ca9848/community/py3-reedsolo); upstream <https://github.com/tomerfiliba-org/reedsolomon> |
| PyYAML | esptool | MIT | [py3-yaml 6.0.3-r2](https://pkgs.alpinelinux.org/package/v3.24/main/aarch64/py3-yaml) | [aports `main/py3-yaml` @ `d56248db18`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/d56248db1804f4c5744f4b2349f3ecc25588bb2b/main/py3-yaml); upstream <https://pyyaml.org/> |
| bitstring | esptool | MIT | [py3-bitstring 4.0.2-r3](https://pkgs.alpinelinux.org/package/v3.24/community/aarch64/py3-bitstring) | [aports `community/py3-bitstring` @ `214733f1f1`](https://gitlab.alpinelinux.org/alpine/aports/-/tree/214733f1f11fb1b485037cb06fd14b9c1ff15a0a/community/py3-bitstring); upstream <https://github.com/scott-griffiths/bitstring> |

## The Dockerfile Build image

`gwt-docker-1.erofs`, used only by the Dockerfile Build tool, is the same Alpine Linux 3.24 base
(above) plus the programs below, installed unmodified from Alpine's aarch64 packages (branch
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

GoodWebTools' own files in this image, `/usr/share/gwt/build.sh` and the Buildah settings in
`/etc/containers/registries.conf` and `/etc/containers/containers.conf`, are part of GoodWebTools
(<https://github.com/slaveofcode/goodwebtools>, MIT). Images you build are pulled through
GoodWebTools' registry relay and built in your browser tab.

Other libraries these programs depend on come from Alpine's packages too and carry their own
licences; `apk info -L` and `/usr/share/licenses` inside the image (open it in the Linux
Terminal) list them.

GoodWebTools' own file in the image, `/usr/share/gwt/font.py`, is part of GoodWebTools
(<https://github.com/slaveofcode/goodwebtools>, MIT). Programs run on your device only;
nothing is uploaded.
