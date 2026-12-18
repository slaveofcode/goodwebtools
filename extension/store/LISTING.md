# Chrome Web Store listing — GoodWebTools Companion

Everything to paste into the Chrome Web Store developer dashboard
(<https://chrome.google.com/webstore/devconsole>). Package:
`npm run build && node scripts/pack-extension.mjs` →
`dist-extension/goodwebtools-companion-<version>.zip`.

Images in this folder: `screenshots/01…05-*.png` (1280×800) and
`promo-440x280.png` (small promo tile). Store icon: `../icons/icon128.png`.
Regenerate them with `node scripts/store-assets.mjs`.

---

## Store listing (English — default)

**Name:** GoodWebTools Companion  *(from the manifest)*

**Summary** (≤ 132 characters, from the manifest):
Right-click images or text to open them in 200+ free tools, search every tool, and capture the screen — all in your browser.

**Category:** Productivity → Tools
**Language:** English (Indonesian added as a second listing language)

**Description:**

GoodWebTools is a collection of 200+ free tools that run entirely in your browser —
nothing is uploaded. The Companion brings them to every page you visit.

RIGHT-CLICK → THE RIGHT TOOL
• On any image: compress, convert (WebP, PNG, JPG…), resize, crop, annotate, add a
  watermark, remove the background, extract its color palette or text (OCR), read a
  QR code, upscale it, or save it as PDF.
• On selected text: count words, read it aloud, change case, make a QR code, or compare
  two selections side by side. Developer submenu: format/view JSON, Base64, hash,
  decode a JWT, URL encode/decode, convert a timestamp, format SQL, test a regex,
  preview Markdown.
• In a text or password field: insert a strong password, made on your device.
• On a page: read it aloud, word count and reading time, list all its links (copy or
  CSV), its color palette, or a QR code.
The tool opens with your image or text already loaded.

SEARCH EVERY TOOL
The toolbar popup searches all GoodWebTools tools in English and Bahasa Indonesia.
Star favorites, reopen recent tools, make a QR code of the current page.

TOOLS BESIDE ANY PAGE
Keep any tool in Chrome's side panel — Pomodoro timer, to-do list, notepad,
calculator, music player, converters and more. Browse by category and pin favorites;
the popup opens productivity tools there in one click. They keep running while you
switch tabs.

RECORD A TAB OR YOUR SCREEN
Record the current tab with its sound (no picker) or a screen/window, optionally with
your microphone. Alt+Shift+R starts and stops. Then download the video (seekable WebM),
an MP4 made on your device, or an animated GIF.

LET SOMEONE HELP IN ONE TAB (REMOTE TAB)
With the GoodWebTools Screen Share tool, share one browser tab and, when you choose,
let the person you share with click and type in that tab only — never elsewhere on
your computer. You approve the viewer with a matching code, control is off until you
grant it, and Esc twice in the tab (or Alt+Shift+X anywhere) takes it back at once. Nothing goes through our
servers: the picture and input travel directly between the two browsers.

GRAB WHAT YOU NEED FROM A PAGE
• Save the page's images — pick, convert to WebP/PNG/JPG, download as one zip.
• Save the page's video and audio files — preview, download, or open them in the
  video/audio converter. HLS streams are joined and saved as MP4.
• Full-page screenshot — scrolls and stitches the whole page.
• Video frames — save the frame on screen from any video on the page (YouTube
  included) at the video's full resolution, or a frame every few seconds as a zip.
• Color picker — click anywhere on screen, copy HEX/RGB/HSL.
• Data files (optional) — open JSON (API responses, .json), YAML, TOML and Markdown files
  in their GoodWebTools viewers, with a bar or automatically.
• Copy a full-page screenshot to the clipboard — no download needed.

PRIVATE BY DESIGN
No accounts, no analytics, no ads in the extension. Your files and text go from the
extension to the GoodWebTools tab in your own browser and are processed there.
Access to other websites is optional and only asked for when a feature needs it.
GoodWebTools is open source: https://github.com/slaveofcode/goodwebtools

Also: Ctrl/⌘+Shift+Y captures the screen even while another app is focused.

---

## Store listing (Bahasa Indonesia)

**Ringkasan:**
Klik kanan gambar atau teks untuk membukanya di 200+ tool gratis, cari semua tool, dan tangkap layar — semua di browser Anda.

**Deskripsi:**

GoodWebTools adalah kumpulan 200+ tool gratis yang berjalan sepenuhnya di browser Anda
— tidak ada yang diunggah. Companion menghadirkannya di setiap halaman yang Anda buka.

KLIK KANAN → TOOL YANG TEPAT
• Pada gambar apa pun: kompres, konversi (WebP, PNG, JPG…), ubah ukuran, potong,
  anotasi, beri watermark, hapus latar belakang, ambil palet warna atau teksnya (OCR),
  baca kode QR, perbesar, atau simpan sebagai PDF.
• Pada teks yang dipilih: hitung kata, bacakan, ubah huruf, buat kode QR, atau
  bandingkan dua pilihan. Submenu Developer: format/lihat JSON, Base64, hash, dekode
  JWT, encode/decode URL, konversi timestamp, format SQL, uji regex, pratinjau Markdown.
• Di kolom teks atau kata sandi: sisipkan kata sandi kuat, dibuat di perangkat Anda.
• Pada halaman: bacakan, jumlah kata dan waktu baca, daftar semua tautan (salin atau
  CSV), palet warnanya, atau kode QR.
Tool terbuka dengan gambar atau teks Anda sudah dimuat.

BIARKAN SESEORANG MEMBANTU DI SATU TAB (TAB JARAK JAUH)
Dengan tool Berbagi Layar GoodWebTools, bagikan satu tab browser dan, saat Anda mau,
izinkan orang yang Anda ajak berbagi untuk klik dan mengetik hanya di tab itu — tidak
di bagian lain komputer Anda. Anda menyetujui penonton dengan kode yang cocok, kendali
mati sampai Anda mengizinkan, dan Esc dua kali di tab itu (atau Alt+Shift+X di mana saja) langsung mengambilnya kembali.
Tidak ada yang melewati server kami: gambar dan input berjalan langsung antar kedua browser.

CARI SEMUA TOOL
Popup di toolbar mencari semua tool GoodWebTools dalam Bahasa Indonesia dan Inggris.
Tandai favorit, buka lagi tool terakhir, buat kode QR halaman yang sedang dibuka.

TOOL DI SAMPING HALAMAN APA PUN
Simpan tool mana pun di panel samping Chrome — timer Pomodoro, daftar tugas, notepad,
kalkulator, pemutar musik, konverter, dan lainnya. Jelajahi per kategori dan sematkan
favorit; popup membuka tool produktivitas di sana dengan sekali klik. Tetap berjalan
saat Anda berpindah tab.

REKAM TAB ATAU LAYAR
Rekam tab yang sedang dibuka beserta suaranya (tanpa memilih sumber) atau layar/jendela,
bisa dengan mikrofon. Alt+Shift+R untuk mulai dan berhenti. Lalu unduh videonya (WebM yang
bisa digeser), MP4 yang dibuat di perangkat Anda, atau GIF animasi.

AMBIL YANG ANDA PERLUKAN DARI HALAMAN
• Simpan gambar di halaman — pilih, ubah ke WebP/PNG/JPG, unduh sebagai satu zip.
• Simpan berkas video dan audio di halaman — pratinjau, unduh, atau buka di konverter
  video/audio. Stream HLS digabung dan disimpan sebagai MP4.
• Tangkapan layar satu halaman penuh — menggulir dan menyatukan seluruh halaman.
• Frame video — simpan frame yang tampil dari video apa pun di halaman (termasuk
  YouTube) dalam resolusi penuh video, atau satu frame setiap beberapa detik sebagai zip.
• Pengambil warna — klik di mana saja di layar, salin HEX/RGB/HSL.
• Berkas data (opsional) — buka berkas JSON (respons API, .json), YAML, TOML, dan Markdown
  di penampil GoodWebTools, lewat bar atau otomatis.
• Salin tangkapan layar satu halaman penuh ke clipboard — tanpa perlu mengunduh.

PRIVAT SEJAK AWAL
Tanpa akun, tanpa analitik, tanpa iklan di ekstensi. Berkas dan teks Anda berpindah dari
ekstensi ke tab GoodWebTools di browser Anda sendiri dan diproses di sana. Akses ke
situs lain bersifat opsional dan hanya diminta saat sebuah fitur membutuhkannya.
GoodWebTools bersumber terbuka: https://github.com/slaveofcode/goodwebtools

Juga: Ctrl/⌘+Shift+Y menangkap layar meski aplikasi lain sedang aktif.

---

## Privacy practices tab

**Single purpose:**
Send content from the page you are on (images, selected text, links, recordings,
screenshots) to GoodWebTools' in-browser tools, and open those tools from the toolbar
and side panel.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `contextMenus` | Adds the GoodWebTools right-click menu on images, selected text, text fields, links and pages. |
| `activeTab` | Reads the selected text or image the user right-clicked, and runs "this page" actions (color picker, save images & media, full-page screenshot, grab video frames, read aloud, word count, list links, color palette, record this tab, insert a password into the field the user right-clicked, share this tab for remote control) on the tab where the user invoked the extension. |
| `scripting` | Injects the color-picker panel, collects image and media URLs for "Save images & media", scrolls for the full-page screenshot, shows the "Grab video frames" panel that saves frames from the page's video, injects the Remote tab agent (shows who is in control and replays the viewer's clicks and keys) into the one tab the user chose to share, and registers the optional data-file detector (JSON, YAML, TOML, Markdown) — only after a user action. |
| `storage` | Stores settings (language, favorites, recent and pinned tools, microphone choice) and passes a payload to the tool page for up to 5 minutes. |
| `notifications` | Tells the user when an action couldn't run (e.g. an image that can't be read, a capture that failed). |
| `tabCapture` | "Record this tab" — records the tab the user invoked the extension on, with its sound. "Share this tab for remote control" — hands that one tab's picture to the user's own GoodWebTools Screen Share tab. |
| `offscreen` | Shows Chrome's screen/window picker (getDisplayMedia) for the screenshot and "Record screen", captures frames, runs the MediaRecorder and plays a captured tab's sound back — these need a document, which a service worker lacks. |
| `sidePanel` | Shows GoodWebTools tools in Chrome's side panel. |
| Host: `https://goodwebtools.com/*` | Hands data to GoodWebTools tool pages and refreshes the tool list (`/tools-index.json`). |
| Optional host: `<all_urls>` | Requested only when needed: reading right-clicked images on other sites, downloading a page's images, video and audio, and opening JSON, YAML, TOML and Markdown files in their viewers. Can be revoked anytime. |

**Remote code:** No. All code is in the package; the extension opens goodwebtools.com
pages (a website, not code executed by the extension).

**Data usage** (what to tick): the extension does **not** collect or transmit any of
the listed data categories to the developer. Website content the user chooses to send
(an image, text, URL, recording or screenshot) is only passed to the GoodWebTools tab
in the user's own browser and processed locally.
Certify: not sold to third parties; not used for unrelated purposes; not used for
creditworthiness/lending.

**Privacy policy URL:** https://goodwebtools.com/privacy#extension

---

## Other fields

- **Homepage URL:** https://goodwebtools.com
- **Support URL:** https://github.com/slaveofcode/goodwebtools/issues
- **Visibility:** Public · **Regions:** all
- **Mature content:** No

## Submitting (once the developer account exists)

1. Create the developer account at <https://chrome.google.com/webstore/devconsole>
   (one-time $5 fee) with the Google account that should own the listing.
2. *New item* → upload the zip from `dist-extension/`.
3. *Store listing*: paste the English summary and description above; add Indonesian
   via *Add language*. Upload the icon, the 5 screenshots and the promo tile.
4. *Privacy practices*: paste the single purpose and each permission justification;
   answer data usage as above; privacy policy URL.
5. *Submit for review*. Reviews with `<all_urls>` (optional) and capture permissions
   can take several days; the justifications above are what reviewers read.
6. After approval, put the store link in the README and on the site.
