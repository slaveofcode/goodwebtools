"""Writes a.dng: a 64x64 uncompressed 16-bit RGGB Bayer DNG 1.4 (a colour gradient).
python3 make-dng.py [OUT]"""
import struct
import sys

W = H = 64
WHITE = 4095

# Bayer mosaic of a gradient: red rises left to right, blue top to bottom.
pixels = bytearray()
for y in range(H):
    for x in range(W):
        r, g, b = x * WHITE // (W - 1), WHITE // 2, y * WHITE // (H - 1)
        v = (r if x % 2 == 0 else g) if y % 2 == 0 else (g if x % 2 == 0 else b)
        pixels += struct.pack('<H', v)

SHORT, LONG, ASCII, BYTE, RATIONAL, SRATIONAL = 3, 4, 2, 1, 5, 10
xyz_to_srgb = [3.2406, -1.5372, -0.4986, -0.9689, 1.8758, 0.0415, 0.0557, -0.2040, 1.0570]
entries = [
    (254, LONG, [0]),
    (256, LONG, [W]),
    (257, LONG, [H]),
    (258, SHORT, [16]),
    (259, SHORT, [1]),
    (262, SHORT, [32803]),  # CFA
    (271, ASCII, b'GoodWebTools\0'),
    (272, ASCII, b'Fixture\0'),
    (273, LONG, None),  # StripOffsets, filled in below
    (274, SHORT, [1]),
    (277, SHORT, [1]),
    (278, LONG, [H]),
    (279, LONG, [len(pixels)]),
    (284, SHORT, [1]),
    (33421, SHORT, [2, 2]),
    (33422, BYTE, [0, 1, 1, 2]),  # RGGB
    (50706, BYTE, [1, 4, 0, 0]),
    (50707, BYTE, [1, 1, 0, 0]),
    (50708, ASCII, b'GoodWebTools Fixture\0'),
    (50714, SHORT, [0]),
    (50717, SHORT, [WHITE]),
    (50721, SRATIONAL, [(round(v * 10000), 10000) for v in xyz_to_srgb]),
    (50728, RATIONAL, [(1, 1)] * 3),
    (50778, SHORT, [21]),  # D65
]
SIZES = {BYTE: 1, ASCII: 1, SHORT: 2, LONG: 4, RATIONAL: 8, SRATIONAL: 8}


def pack(typ, values):
    if typ == ASCII:
        return bytes(values)
    if typ == BYTE:
        return bytes(values)
    if typ == SHORT:
        return struct.pack(f'<{len(values)}H', *values)
    if typ == LONG:
        return struct.pack(f'<{len(values)}I', *values)
    fmt = '<ii' if typ == SRATIONAL else '<II'
    return b''.join(struct.pack(fmt, n, d) for n, d in values)


ifd_size = 2 + 12 * len(entries) + 4
data_start = 8 + ifd_size
# Two passes: the strip offset is known once the out-of-line values are laid out.
strip_offset = None
for _ in range(2):
    extra = bytearray()
    ifd = struct.pack('<H', len(entries))
    for tag, typ, values in entries:
        if tag == 273:
            values = [strip_offset or 0]
        blob = pack(typ, values)
        count = len(blob) // SIZES[typ]
        if len(blob) <= 4:
            field = blob.ljust(4, b'\0')
        else:
            if len(extra) % 2:
                extra += b'\0'
            field = struct.pack('<I', data_start + len(extra))
            extra += blob
        ifd += struct.pack('<HHI', tag, typ, count) + field
    ifd += struct.pack('<I', 0)
    strip_offset = data_start + len(extra) + (len(extra) % 2)

out = b'II*\0' + struct.pack('<I', 8) + ifd + extra + b'\0' * (len(extra) % 2) + pixels
with open(sys.argv[1] if len(sys.argv) > 1 else 'a.dng', 'wb') as f:
    f.write(out)
