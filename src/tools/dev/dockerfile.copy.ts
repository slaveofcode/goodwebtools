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
  },
};
