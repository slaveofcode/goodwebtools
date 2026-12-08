"""Installed as /usr/share/gwt/font.py: python3 font.py IN OUT ttf|woff|woff2"""
import sys
from fontTools.ttLib import TTFont

src, dst, flavor = sys.argv[1:4]
if flavor not in ("ttf", "woff", "woff2"):
    sys.exit("flavor must be ttf, woff or woff2")
font = TTFont(src)
font.flavor = None if flavor == "ttf" else flavor
font.save(dst)
