// Pure helpers for "Grab video frames". A classic script (it is injected into
// pages before inject/video-frames.js, which can't import modules), so it puts
// its API on globalThis.gwtFrames; tests load it the same way.
(() => {
  /** At most this many frames per "every N seconds" run, so a long video can't exhaust memory. */
  const MAX_FRAMES = 600;
  /** …and at most this many bytes of images (600 4K PNGs would be gigabytes). */
  const MAX_BYTES = 500 * 1024 * 1024;

  /**
   * The video worth grabbing: the largest one on screen that has a picture,
   * preferring one that is playing. `videos` are { el, width, height, visibleArea, playing }.
   */
  function pickVideo(videos) {
    const usable = videos.filter(v => v.width > 0 && v.height > 0 && v.visibleArea > 0);
    if (!usable.length) return null;
    usable.sort((a, b) => (Number(b.playing) - Number(a.playing)) || (b.visibleArea - a.visibleArea));
    return usable[0].el;
  }

  /** "1:02:03.250" style time for file names and the counter (no colons in files). */
  function timeLabel(seconds, forFile = false) {
    const s = Math.max(0, seconds || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    const ms = Math.round((s - Math.floor(s)) * 1000);
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    const sep = forFile ? '-' : ':';
    const hm = h ? `${h}${sep}${pad(m)}` : `${m}`;
    return forFile ? `${hm}${sep}${pad(sec)}.${pad(ms, 3)}` : `${hm}${sep}${pad(sec)}`;
  }

  /** A safe file-name stem from the page title (YouTube appends " - YouTube"). */
  function baseName(title) {
    const t = String(title || '')
      .replace(/\s*[-–|]\s*YouTube\s*$/i, '')
      .replace(/^\(\d+\)\s*/, '') // unread-count prefix like "(3) "
      .replace(/[\\/:*?"<>|#%{}^~[\]`'\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
      .trim();
    return t || 'video';
  }

  function frameFileName(title, seconds, ext) {
    return `${baseName(title)} ${timeLabel(seconds, true)}.${ext}`;
  }

  /**
   * While "every N seconds" runs: should the frame at `now` be kept, given the
   * time of the last kept frame? Seeking back starts the count again from there.
   */
  function dueForCapture(now, last, every) {
    if (last == null) return true;
    if (now < last) return true;
    return now - last >= every - 0.02;
  }

  // CRC-32 (zip's checksum), table built once.
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /**
   * A zip of already-compressed files (PNG/JPG/WebP), stored without compressing
   * them again. `files` are { name, bytes: Uint8Array }; returns the zip's parts.
   */
  function zipStore(files) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const seen = new Set();
    for (const f of files) {
      let name = f.name;
      for (let i = 2; seen.has(name); i++) name = f.name.replace(/(\.[^.]+)?$/, ` (${i})$1`);
      seen.add(name);
      const nameBytes = enc.encode(name);
      const crc = crc32(f.bytes);
      const size = f.bytes.length;
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8 names
      local.setUint32(14, crc, true);
      local.setUint32(18, size, true);
      local.setUint32(22, size, true);
      local.setUint16(26, nameBytes.length, true);
      parts.push(new Uint8Array(local.buffer), nameBytes, f.bytes);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, size, true);
      cd.setUint32(24, size, true);
      cd.setUint16(28, nameBytes.length, true);
      cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), nameBytes);
      offset += 30 + nameBytes.length + size;
    }
    const cdSize = central.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return [...parts, ...central, new Uint8Array(end.buffer)];
  }

  globalThis.gwtFrames = { MAX_FRAMES, MAX_BYTES, pickVideo, timeLabel, baseName, frameFileName, dueForCapture, crc32, zipStore };
})();
