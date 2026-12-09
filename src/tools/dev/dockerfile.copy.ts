/** Dockerfile Build page copy (EN + ID). Never "alat" for "tool" in Indonesian. */
import type { Lang } from '@/i18n/config';
import type { Failure } from './dockerfile.lib';

type FailureKind = Failure['kind'];

export interface DockerfileCopy {
  intro: string;
  ackTitle: string; ackWhat: string; ackAllowlist: string; ackPrivacy: string; ackCache: string;
  showHosts: string; hideHosts: string; hostsRuns: string; hostsRegistries: string;
  ackLabel: string;
  dockerfile: string; context: string; contextDrop: string; contextFolder: string; contextNone: string;
  contextFiles: (n: number) => string; contextArchive: (n: string) => string; contextClear: string;
  platform: string; tag: string; tagHelp: string; buildArgs: string; buildArgsHelp: string; target: string; targetHelp: string;
  platformLabel: (p: string) => string;
  build: string; cancel: string; log: string;
  starting: string; downloading: (pct: number) => string; building: string;
  done: string; cancelled: string;
  resultTitle: string; size: string; digest: string; arch: string;
  downloadDocker: (n: string) => string; downloadOci: (n: string) => string; loadHint: string; copy: string;
  bad: Record<'dockerfile' | 'tag' | 'buildArgs' | 'target' | 'platform', string>;
  badContext: string; tooBig: string; noOutput: string;
  fail: (f: FailureKind) => string; blockedHost: (host: string) => string;
  run: RunCopy;
}

/** Copy for running the built image (RunPanel and its tabs). */
export interface RunCopy {
  runTitle: string; runIntro: string; startContainer: string; starting: string; reset: string; stop: string; stopped: string;
  tabRun: string; tabTerminal: string; tabServer: string; tabFiles: string; tabInspect: string;
  runDefault: string; defaultIs: (cmd: string) => string; runCommand: string; commandPlaceholder: string; badCommand: string;
  testMode: string; expectContains: string; pass: string; fail: string; exitCode: (n: number) => string; cancel: string; output: string;
  startServer: string; stopServer: string; serverLog: string; send: string; method: string; port: string; path: string;
  headers: string; headersHelp: string; body: string; status: string; time: string; history: string; resend: string;
  truncated: string; badPort: string; badPath: string; badHeaders: string; bodyTooBig: string;
  refused: (port: number) => string; timeout: (s: number) => string; requestFailed: (code: number) => string;
  onlyLocal: string; relayOnly: string; emulated: (arch: string) => string;
  noShell: string; noDefaultCommand: string; noContainer: string; pathRefused: string; urlRefused: string; engine: string;
  download: string; preview: string; open: string; up: string; empty: string; tooBigToDownload: string; binary: string;
  stopServerFirst: string; busy: string; terminalHint: string; terminalLimit: string; outputCut: string;
  inspectEntrypoint: string; inspectCmd: string; inspectEnv: string; inspectWorkdir: string; inspectPorts: string;
  inspectUser: string; inspectLabels: string; inspectLayers: string; inspectSize: string; none: string;
  env: string; envHelp: string; workdir: string; badEnv: string; goWorkdir: string; raw: string; link: (target: string) => string;
  badTimeout: string; bodyFile: string; removeHeader: string; timeoutLabel: string; restartTerminal: string;
}

const PLATFORM_NOTE: Record<Lang, (p: string) => string> = {
  en: p => (p === 'linux/arm64' ? `${p} (fastest)` : `${p} (emulated, slower)`),
  id: p => (p === 'linux/arm64' ? `${p} (tercepat)` : `${p} (emulasi, lebih lambat)`),
};

export const DOCKERFILE_COPY: Record<Lang, DockerfileCopy> = {
  en: {
    intro: 'Build a Docker image from a Dockerfile inside your browser tab (buildah on a Linux system compiled to WebAssembly) and download it as a tar you can load with docker load. Beta: expect it to be slower than a native build.',
    ackTitle: 'Before you build',
    ackWhat: 'Your Dockerfile and context stay on your device. To pull base images and let RUN steps install packages, the build uses a network relay on our servers that forwards connections to a short list of allowed hosts.',
    ackAllowlist: 'Only registries (Docker Hub, ghcr.io, quay.io, gcr.io, registry.k8s.io, public.ecr.aws, mcr.microsoft.com) and common package hosts are reachable. Everything else is refused.',
    ackPrivacy: 'The relay sees the host names your build connects to. HTTPS connections from RUN steps stay encrypted end to end, but plain-HTTP traffic (such as many apk and apt package downloads) passes through it unencrypted, and image pulls and npm packages are fetched by our server in the clear and cached.',
    ackCache: 'Image layers you pull are cached on our side so repeat pulls are faster. Do not put secrets in a Dockerfile or build argument.',
    showHosts: 'Show allowed hosts', hideHosts: 'Hide allowed hosts', hostsRuns: 'Hosts reachable from RUN steps', hostsRegistries: 'Registries',
    ackLabel: 'I understand and accept this',
    dockerfile: 'Dockerfile', context: 'Build context (optional)', contextDrop: 'Drop files, or one .zip, .tar or .tar.gz archive, or click to choose',
    contextFolder: 'Choose a folder', contextNone: 'No context: COPY and ADD from local files will fail.',
    contextFiles: n => `${n} file${n === 1 ? '' : 's'} in the context`, contextArchive: n => `Archive ${n} is used as the context`, contextClear: 'Clear context',
    platform: 'Platform', tag: 'Image tag', tagHelp: 'Name and optional version, for example myapp:1.0. Leave empty for gwt-build:latest.',
    buildArgs: 'Build arguments', buildArgsHelp: 'One KEY=value per line.', target: 'Target stage (optional)', targetHelp: 'For multi-stage Dockerfiles.',
    platformLabel: PLATFORM_NOTE.en,
    build: 'Build image', cancel: 'Cancel', log: 'Build log',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system… ${p}%`, building: 'Building…',
    done: 'Build finished.', cancelled: 'Build cancelled.',
    resultTitle: 'Image built', size: 'Size', digest: 'Digest', arch: 'Architecture',
    downloadDocker: n => `Download ${n}`, downloadOci: n => `Download ${n}`, loadHint: 'Load it into Docker with', copy: 'Copy',
    bad: {
      dockerfile: 'The Dockerfile is empty or larger than 1 MB.',
      tag: 'The image tag is not valid. Use lowercase letters, digits, . _ - and an optional :version.',
      buildArgs: 'Each build argument must be on its own line as KEY=value.',
      target: 'The target stage name may only use letters, digits, . _ - (up to 64 characters).',
      platform: 'Choose one of the listed platforms.',
    },
    badContext: 'A file in the context has an unsafe path (absolute or containing ..) and was refused.',
    tooBig: 'The build context is larger than 200 MB.',
    noOutput: 'The build finished but produced no image. Check the log.',
    blockedHost: h => `The build tried to reach ${h}, which is not on the build relay's list of allowed hosts. Only registries and common package hosts can be reached; copy the file into the build context instead.`,
    fail: k => ({
      'blocked-host': '',
      auth: 'The registry asked for a login. This image is private or needs credentials, which this tool cannot use. Try a public image.',
      rate: 'The registry is busy or is rate limiting pulls. Wait a minute and try again.',
      oom: 'The build ran out of memory. Try a smaller build, fewer parallel steps, or a device with more memory.',
      disk: 'The build ran out of disk space. Try a smaller build context or fewer large layers.',
      network: 'A network connection failed or the build relay is unavailable. Check your connection and try again.',
      engine: 'The Linux build system could not start. Reload the page and try again.',
      context: 'The build context could not be read. Check the archive or files you added.',
      other: 'The build failed. See the log for details.',
    })[k],
    run: {
      runTitle: 'Run the image',
      runIntro: 'Start the image you just built as a container in the same Linux system: run its command, open a shell in it, start its server and send it requests, and browse its files. Nothing leaves your browser; requests only reach the container.',
      startContainer: 'Start container', starting: 'Starting the container…', reset: 'Reset container', stop: 'Stop container', stopped: 'The container is stopped.',
      tabRun: 'Run', tabTerminal: 'Terminal', tabServer: 'Server', tabFiles: 'Files', tabInspect: 'Inspect',
      runDefault: 'Run default command', defaultIs: c => `Default command: ${c}`, runCommand: 'Run command',
      commandPlaceholder: 'e.g. ls -la /app or sh -c "node --version"', badCommand: 'The command has an unclosed quote.',
      testMode: 'Test mode', expectContains: 'Output should contain (optional)', pass: 'Pass', fail: 'Fail',
      exitCode: n => `Exit code ${n}`, cancel: 'Cancel', output: 'Output',
      startServer: 'Start server', stopServer: 'Stop server', serverLog: 'Server log', send: 'Send',
      method: 'Method', port: 'Port', path: 'Path', headers: 'Headers', headersHelp: 'One per line, Name: value',
      body: 'Body', status: 'Status', time: 'Time', history: 'History', resend: 'Send again',
      truncated: 'Only the first 5 MB of the response is shown.',
      badPort: 'The port must be a number from 1 to 65535.', badPath: 'The path must start with / and have no spaces.',
      badHeaders: 'Each header must be on its own line as Name: value.', bodyTooBig: 'The request body is bigger than 10 MB.',
      refused: p => `Nothing is listening on port ${p}. Start the server first, or check the port it uses.`,
      timeout: s => `No answer within ${s} seconds.`, requestFailed: c => `The request failed (curl exit code ${c}).`,
      onlyLocal: 'Requests go to the container only (localhost inside the Linux system).',
      relayOnly: 'From inside the container, only the build relay’s allowed hosts are reachable.',
      emulated: a => `This ${a} image runs emulated, so it is slower than on a real machine.`,
      noShell: 'This image has no shell (/bin/sh, /bin/bash or /busybox/sh), so there is no terminal. Run its command or browse its files instead.',
      noDefaultCommand: 'This image has no default command (no ENTRYPOINT or CMD). Run a command instead.',
      noContainer: 'The container is not running. Start it again.',
      pathRefused: 'That path is outside the container, or not what was expected (a folder to list, a file to download).',
      urlRefused: 'Only the container (localhost) can be requested.',
      engine: 'The container could not be started. Reset it or reload the page.',
      download: 'Download', preview: 'Preview', open: 'Open', up: 'Up', empty: 'This folder is empty.',
      tooBigToDownload: 'Files over 100 MB cannot be downloaded.', binary: 'Binary file, no preview.',
      outputCut: 'The command printed more than 4 MB, so it was stopped. Only the last lines are shown.',
      stopServerFirst: 'Stop the server first.', busy: 'Another action is running. Wait for it or cancel it.',
      terminalHint: 'A shell inside the container. Type exit to end it.',
      terminalLimit: 'Close another terminal or the server first (two sessions at most).',
      inspectEntrypoint: 'Entrypoint', inspectCmd: 'Command', inspectEnv: 'Environment', inspectWorkdir: 'Working directory',
      inspectPorts: 'Exposed ports', inspectUser: 'User', inspectLabels: 'Labels', inspectLayers: 'Layers', inspectSize: 'Size',
      none: '(none)',
      env: 'Environment', envHelp: 'One per line, KEY=value', workdir: 'Working directory', badEnv: 'Each environment line must be KEY=value (letters, digits and _ in the key).',
      goWorkdir: 'Go to WORKDIR', raw: 'Raw JSON', link: t => `link to ${t}`,
      badTimeout: 'The timeout must be 1 to 120 seconds.', bodyFile: 'Body from a file', removeHeader: 'Remove header', timeoutLabel: 'Timeout (s)', restartTerminal: 'Open a new shell',
    },
  },
  id: {
    intro: 'Bangun image Docker dari Dockerfile di dalam tab browser Anda (buildah di sistem Linux yang dikompilasi ke WebAssembly) lalu unduh sebagai tar yang bisa dimuat dengan docker load. Beta: lebih lambat daripada build native.',
    ackTitle: 'Sebelum membangun',
    ackWhat: 'Dockerfile dan konteks Anda tetap di perangkat Anda. Untuk menarik image dasar dan memungkinkan langkah RUN memasang paket, build memakai relay jaringan di server kami yang meneruskan koneksi ke daftar singkat host yang diizinkan.',
    ackAllowlist: 'Hanya registry (Docker Hub, ghcr.io, quay.io, gcr.io, registry.k8s.io, public.ecr.aws, mcr.microsoft.com) dan host paket umum yang bisa dijangkau. Selain itu ditolak.',
    ackPrivacy: 'Relay melihat nama host yang dihubungi build Anda. Koneksi HTTPS dari langkah RUN tetap terenkripsi ujung ke ujung, tetapi lalu lintas HTTP biasa (misalnya banyak unduhan paket apk dan apt) melewatinya tanpa enkripsi, dan penarikan image serta paket npm diambil oleh server kami tanpa enkripsi lalu disimpan dalam cache.',
    ackCache: 'Layer image yang Anda tarik disimpan sementara di sisi kami agar penarikan berikutnya lebih cepat. Jangan taruh rahasia di Dockerfile atau argumen build.',
    showHosts: 'Tampilkan host yang diizinkan', hideHosts: 'Sembunyikan host yang diizinkan', hostsRuns: 'Host yang bisa dijangkau dari langkah RUN', hostsRegistries: 'Registry',
    ackLabel: 'Saya mengerti dan menyetujui ini',
    dockerfile: 'Dockerfile', context: 'Konteks build (opsional)', contextDrop: 'Letakkan berkas, atau satu arsip .zip, .tar, atau .tar.gz, atau klik untuk memilih',
    contextFolder: 'Pilih folder', contextNone: 'Tanpa konteks: COPY dan ADD dari berkas lokal akan gagal.',
    contextFiles: n => `${n} berkas dalam konteks`, contextArchive: n => `Arsip ${n} dipakai sebagai konteks`, contextClear: 'Hapus konteks',
    platform: 'Platform', tag: 'Tag image', tagHelp: 'Nama dan versi opsional, misalnya myapp:1.0. Kosongkan untuk gwt-build:latest.',
    buildArgs: 'Argumen build', buildArgsHelp: 'Satu KEY=value per baris.', target: 'Tahap target (opsional)', targetHelp: 'Untuk Dockerfile multi-tahap.',
    platformLabel: PLATFORM_NOTE.id,
    build: 'Bangun image', cancel: 'Batal', log: 'Log build',
    starting: 'Memulai Linux…', downloading: p => `Mengunduh sistem Linux… ${p}%`, building: 'Membangun…',
    done: 'Build selesai.', cancelled: 'Build dibatalkan.',
    resultTitle: 'Image berhasil dibangun', size: 'Ukuran', digest: 'Digest', arch: 'Arsitektur',
    downloadDocker: n => `Unduh ${n}`, downloadOci: n => `Unduh ${n}`, loadHint: 'Muat ke Docker dengan', copy: 'Salin',
    bad: {
      dockerfile: 'Dockerfile kosong atau lebih besar dari 1 MB.',
      tag: 'Tag image tidak valid. Pakai huruf kecil, angka, . _ - dan :versi opsional.',
      buildArgs: 'Setiap argumen build harus berada di barisnya sendiri dalam bentuk KEY=value.',
      target: 'Nama tahap target hanya boleh berisi huruf, angka, . _ - (maksimal 64 karakter).',
      platform: 'Pilih salah satu platform yang tersedia.',
    },
    badContext: 'Ada berkas dalam konteks dengan path tidak aman (absolut atau memuat ..) sehingga ditolak.',
    tooBig: 'Konteks build lebih besar dari 200 MB.',
    noOutput: 'Build selesai tetapi tidak menghasilkan image. Periksa log.',
    blockedHost: h => `Build mencoba menjangkau ${h}, yang tidak ada di daftar host yang diizinkan relay build. Hanya registry dan host paket umum yang bisa dijangkau; salin berkasnya ke konteks build sebagai gantinya.`,
    fail: k => ({
      'blocked-host': '',
      auth: 'Registry meminta login. Image ini privat atau butuh kredensial, yang tidak bisa dipakai tool ini. Coba image publik.',
      rate: 'Registry sedang sibuk atau membatasi penarikan. Tunggu semenit lalu coba lagi.',
      oom: 'Build kehabisan memori. Coba build yang lebih kecil, langkah paralel lebih sedikit, atau perangkat dengan memori lebih besar.',
      disk: 'Build kehabisan ruang disk. Coba konteks build yang lebih kecil atau layer besar yang lebih sedikit.',
      network: 'Koneksi jaringan gagal atau relay build tidak tersedia. Periksa koneksi Anda lalu coba lagi.',
      engine: 'Sistem build Linux tidak bisa dimulai. Muat ulang halaman lalu coba lagi.',
      context: 'Konteks build tidak bisa dibaca. Periksa arsip atau berkas yang Anda tambahkan.',
      other: 'Build gagal. Lihat log untuk detailnya.',
    })[k],
    run: {
      runTitle: 'Jalankan image',
      runIntro: 'Jalankan image yang baru dibangun sebagai container di sistem Linux yang sama: jalankan perintahnya, buka shell di dalamnya, nyalakan servernya lalu kirim permintaan, dan jelajahi berkasnya. Tidak ada yang keluar dari browser Anda; permintaan hanya sampai ke container.',
      startContainer: 'Mulai container', starting: 'Memulai container…', reset: 'Ulang container', stop: 'Hentikan container', stopped: 'Container sudah dihentikan.',
      tabRun: 'Jalankan', tabTerminal: 'Terminal', tabServer: 'Server', tabFiles: 'Berkas', tabInspect: 'Inspeksi',
      runDefault: 'Jalankan perintah bawaan', defaultIs: c => `Perintah bawaan: ${c}`, runCommand: 'Jalankan perintah',
      commandPlaceholder: 'mis. ls -la /app atau sh -c "node --version"', badCommand: 'Ada tanda kutip yang belum ditutup.',
      testMode: 'Mode uji', expectContains: 'Output harus memuat (opsional)', pass: 'Lulus', fail: 'Gagal',
      exitCode: n => `Kode keluar ${n}`, cancel: 'Batal', output: 'Output',
      startServer: 'Nyalakan server', stopServer: 'Matikan server', serverLog: 'Log server', send: 'Kirim',
      method: 'Metode', port: 'Port', path: 'Path', headers: 'Header', headersHelp: 'Satu per baris, Nama: nilai',
      body: 'Body', status: 'Status', time: 'Waktu', history: 'Riwayat', resend: 'Kirim lagi',
      truncated: 'Hanya 5 MB pertama dari respons yang ditampilkan.',
      badPort: 'Port harus berupa angka 1 sampai 65535.', badPath: 'Path harus diawali / dan tanpa spasi.',
      badHeaders: 'Setiap header harus berada di barisnya sendiri dalam bentuk Nama: nilai.', bodyTooBig: 'Body permintaan lebih besar dari 10 MB.',
      refused: p => `Tidak ada yang mendengarkan di port ${p}. Nyalakan server dulu, atau periksa port yang dipakainya.`,
      timeout: s => `Tidak ada jawaban dalam ${s} detik.`, requestFailed: c => `Permintaan gagal (kode keluar curl ${c}).`,
      onlyLocal: 'Permintaan hanya menuju container (localhost di dalam sistem Linux).',
      relayOnly: 'Dari dalam container, hanya host yang diizinkan relay build yang bisa dijangkau.',
      emulated: a => `Image ${a} ini berjalan lewat emulasi, jadi lebih lambat daripada di mesin sungguhan.`,
      noShell: 'Image ini tidak punya shell (/bin/sh, /bin/bash, atau /busybox/sh), jadi tidak ada terminal. Jalankan perintahnya atau jelajahi berkasnya.',
      noDefaultCommand: 'Image ini tidak punya perintah bawaan (tanpa ENTRYPOINT atau CMD). Jalankan perintah lain.',
      noContainer: 'Container tidak berjalan. Mulai lagi.',
      pathRefused: 'Path itu berada di luar container, atau bukan yang diharapkan (folder untuk dilihat, berkas untuk diunduh).',
      urlRefused: 'Hanya container (localhost) yang bisa diminta.',
      engine: 'Container tidak bisa dimulai. Ulang container atau muat ulang halaman.',
      download: 'Unduh', preview: 'Pratinjau', open: 'Buka', up: 'Naik', empty: 'Folder ini kosong.',
      tooBigToDownload: 'Berkas di atas 100 MB tidak bisa diunduh.', binary: 'Berkas biner, tanpa pratinjau.',
      outputCut: 'Perintah ini mencetak lebih dari 4 MB, jadi dihentikan. Hanya baris terakhir yang ditampilkan.',
      stopServerFirst: 'Matikan server dulu.', busy: 'Ada aksi lain yang sedang berjalan. Tunggu atau batalkan.',
      terminalHint: 'Shell di dalam container. Ketik exit untuk mengakhirinya.',
      terminalLimit: 'Tutup terminal lain atau server dulu (maksimal dua sesi).',
      inspectEntrypoint: 'Entrypoint', inspectCmd: 'Perintah', inspectEnv: 'Variabel lingkungan', inspectWorkdir: 'Direktori kerja',
      inspectPorts: 'Port yang diekspos', inspectUser: 'Pengguna', inspectLabels: 'Label', inspectLayers: 'Layer', inspectSize: 'Ukuran',
      none: '(tidak ada)',
      env: 'Variabel lingkungan', envHelp: 'Satu per baris, KEY=nilai', workdir: 'Direktori kerja', badEnv: 'Setiap baris variabel harus berbentuk KEY=nilai (huruf, angka, dan _ pada key).',
      goWorkdir: 'Ke WORKDIR', raw: 'JSON mentah', link: t => `tautan ke ${t}`,
      badTimeout: 'Batas waktu harus 1 sampai 120 detik.', bodyFile: 'Body dari berkas', removeHeader: 'Hapus header', timeoutLabel: 'Batas waktu (dtk)', restartTerminal: 'Buka shell baru',
    },
  },
};
