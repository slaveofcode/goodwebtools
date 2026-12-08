# Fixtures for check-image.mjs

Each is tiny (under 100 KB) and made as follows.

| File | What | How it was made |
|---|---|---|
| `a.md` | Markdown with a list and a table | written by hand |
| `a.pdf` | one-page PDF | a copy of `e2e/fixtures/a.pdf` |
| `a.dng` | 64×64 16-bit RGGB Bayer DNG 1.4 (uncompressed, a colour gradient) | `python3 make-dng.py a.dng` (this folder) |
| `a.ttf` | Space Grotesk Light, printable ASCII only, TrueType | from `public/fonts/space-grotesk.woff2`, in the image: `pyftsubset space-grotesk.woff2 --unicodes=U+0020-007E --flavor= --output-file=a.ttf --no-hinting --desubroutinize --name-IDs='*' --name-languages='*'` |
| `a.7z` | 7z archive holding `inner.md` (a copy of `a.md`) | in the image: `cp a.md inner.md && 7zz a -t7z a.7z inner.md` |

`a.ttf` is a subset of Space Grotesk, Copyright 2020 The Space Grotesk Project Authors
(<https://github.com/floriankarsten/space-grotesk>), licensed under the SIL Open Font
License 1.1 (<https://scripts.sil.org/OFL>); its name table keeps the copyright and the
licence URL.
