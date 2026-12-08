# GoodWebTools Linux image (gwt-1): notices

This disk image runs in your browser on [unkernel](https://github.com/pithings/unkernel)
(Linux compiled to WebAssembly; the kernel is GPL-2.0-only, the unkernel SDK MIT). It is the
Alpine Linux 3.24 image released with unkernel `0.3.0-261208-e33fa0c`, plus the programs below,
installed unmodified from Alpine's aarch64 packages (sources:
<https://gitlab.alpinelinux.org/alpine/aports>, `main/` and `community/`) or from PyPI.
Each program keeps its own licence; the full licence texts ship with the packages (for
Alpine packages also at <https://pkgs.alpinelinux.org/packages>).

| Program | Used for | Licence | Source |
|---|---|---|---|
| Alpine Linux base (busybox, musl, apk-tools, ...) | the system itself | GPL-2.0, MIT and others | <https://alpinelinux.org/> |
| pandoc 3.10 (`pandoc-cli`) | Document Converter | GPL-2.0-or-later | <https://github.com/jgm/pandoc> |
| Ghostscript 10.08 | PDF to PDF/A, Compress PDF | AGPL-3.0-or-later | <https://ghostscript.com/> (source: <https://github.com/ArtifexSoftware/ghostpdl>) |
| LibRaw 0.22 (`libraw-tools`, `dcraw_emu`) | Camera RAW to JPG/PNG | LGPL-2.1-only or CDDL-1.0 | <https://www.libraw.org/> |
| 7-Zip 26.01 (`7zz`) | Archive Extract, Zip | LGPL-2.0-only (with the unRAR restriction) | <https://7-zip.org/> |
| Python 3.14 | Code Scratchpad, the Python tools below | PSF-2.0 | <https://www.python.org/> |
| fontTools 4.60 | Font Converter | MIT | <https://github.com/fonttools/fonttools> |
| Brotli (Python) | WOFF2 in fontTools | MIT | <https://github.com/google/brotli> |
| GnuPG 2.4 | PGP | GPL-3.0-or-later | <https://www.gnupg.org/> |
| OpenSSL 3.5 | SSL Certificate & CSR | Apache-2.0 | <https://www.openssl.org/> |
| OpenSSH 10.3 `ssh-keygen` | SSH Key Generator | SSH-OpenSSH (BSD-style) | <https://www.openssh.com/portable.html> |
| AVRDUDE 8.1 | Arduino Uploader | GPL-2.0-or-later | <https://github.com/avrdudes/avrdude> |
| Android platform tools 35 (`adb`, `fastboot`) | Android ADB & Fastboot | Apache-2.0, MIT | <https://android.googlesource.com/platform/packages/modules/adb/> |
| dfu-util 0.11 | DFU devices | GPL-2.0-only | <https://dfu-util.sourceforge.net/> |
| esptool 5.7.0 (PyPI) | ESP32 / ESP8266 Flasher | GPL-2.0-or-later | <https://github.com/espressif/esptool> |
| esp-pylib 1.2.1 (PyPI) | esptool | Apache-2.0 | <https://github.com/espressif/esp-pylib> |
| rich-click 1.9.9 (PyPI) | esptool | MIT | <https://github.com/ewels/rich-click> |
| click 8.5.1 (PyPI) | esptool | BSD-3-Clause | <https://github.com/pallets/click> |
| Rich | esptool | MIT | <https://github.com/Textualize/rich> |
| pySerial | esptool | BSD-3-Clause | <https://github.com/pyserial/pyserial> |
| cryptography | esptool | Apache-2.0 or BSD-3-Clause | <https://github.com/pyca/cryptography> |
| IntelHex | esptool | MIT | <https://github.com/python-intelhex/intelhex> |
| reedsolo | esptool | Unlicense or MIT-0 | <https://github.com/tomerfiliba-org/reedsolomon> |
| PyYAML | esptool | MIT | <https://pyyaml.org/> |
| bitstring | esptool | MIT | <https://github.com/scott-griffiths/bitstring> |

Other libraries these programs depend on come from Alpine's packages too and carry their own
licences; `apk info -L` and `/usr/share/licenses` inside the image list them.

GoodWebTools' own file in the image, `/usr/share/gwt/font.py`, is part of GoodWebTools
(<https://github.com/slaveofcode/goodwebtools>). Programs run on your device only; nothing is
uploaded.
