// "Grab video frames": a small panel on the page that saves frames from the
// video playing there (YouTube or any other <video>), at the video's own
// resolution, straight from the video element — no player controls, no download
// of the video itself. Injected after inject/frames-core.js; its strings come in
// as globalThis.__gwtFramesText, set just before.
(() => {
  const F = globalThis.gwtFrames;
  const t = globalThis.__gwtFramesText || {};
  const ID = 'gwt-video-frames';
  document.getElementById(ID)?.__gwtClose?.();

  /** Every <video>, including those inside open shadow roots. */
  function allVideos(root = document, out = []) {
    for (const v of root.querySelectorAll('video')) out.push(v);
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) allVideos(el.shadowRoot, out);
    return out;
  }
  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function findVideo() {
    return F.pickVideo(allVideos().map(el => ({
      el, width: el.videoWidth, height: el.videoHeight, visibleArea: visibleArea(el), playing: !el.paused && !el.ended,
    })));
  }

  const host = document.createElement('div');
  host.id = ID;
  host.style.cssText = 'all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      .box{font:13px system-ui,sans-serif;background:#faf7f0;color:#0a0a0a;border:3px solid #0a0a0a;box-shadow:4px 4px 0 #0a0a0a;padding:12px;width:270px;box-sizing:border-box}
      .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700}
      button,select,input{font:inherit}
      button{font-weight:700;border:2px solid #0a0a0a;cursor:pointer;padding:6px 10px;background:#fff;color:#0a0a0a}
      button:disabled{opacity:.5;cursor:default}
      .main{width:100%;background:#7c3aed;color:#fff;margin-top:8px}
      .x{background:none;border:0;font-size:18px;padding:0 4px}
      .info{color:#444;margin:0 0 8px;font-variant-numeric:tabular-nums}
      .row{display:flex;align-items:center;gap:6px;margin-top:8px}
      .row input{width:56px;border:2px solid #0a0a0a;padding:4px}
      .row select{border:2px solid #0a0a0a;padding:4px;background:#fff}
      .row .grow{flex:1}
      .note{margin:8px 0 0;color:#444}
      .err{margin:8px 0 0;color:#b91c1c;font-weight:600}
      .stop{background:#dc2626;color:#fff;width:100%;margin-top:8px}
      [hidden]{display:none!important}
    </style>
    <div class="box" role="dialog" aria-label="${t.title}">
      <div class="top"><span>${t.title}</span><button class="x" aria-label="${t.close}">×</button></div>
      <p class="info" data-info></p>
      <div class="row"><label>${t.format}</label>
        <select data-format><option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option></select>
      </div>
      <button class="main" data-one>${t.saveOne}</button>
      <div class="row" data-idle>
        <span>${t.every}</span><input data-every type="number" min="0.1" step="0.1" value="2" aria-label="${t.every} (${t.seconds})"><span class="grow">${t.seconds}</span>
        <button data-start>${t.start}</button>
      </div>
      <div data-running hidden>
        <p class="note" data-count></p>
        <button class="stop" data-stop>${t.stopSave}</button>
      </div>
      <p class="note" data-hint></p>
      <p class="err" data-err hidden></p>
    </div>`;
  const $ = sel => root.querySelector(sel);
  const mount = () => (document.fullscreenElement || document.documentElement).appendChild(host);
  mount();
  document.addEventListener('fullscreenchange', mount);

  let video = findVideo();
  let run = null; // { every, last, files: [], busy, handle }
  const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

  const showErr = (text) => { $('[data-err]').textContent = text || ''; $('[data-err]').hidden = !text; };
  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.style.display = 'none';
    root.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  };

  /** The video's current frame as an image blob, at the video's own size. */
  function grab(ext) {
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (ext === 'jpg') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(video, 0, 0, c.width, c.height);
    return new Promise((resolve, reject) => {
      try {
        c.toBlob(b => (b ? resolve(b) : reject(new Error(t.failed))), MIME[ext], 0.92);
      } catch {
        reject(new Error(t.protected)); // a cross-origin video without CORS taints the canvas
      }
    });
  }

  function refresh() {
    const fresh = video?.isConnected ? video : findVideo();
    if (fresh !== video) video = fresh;
    const ok = !!video && video.videoWidth > 0;
    $('[data-one]').disabled = !ok || !!run;
    $('[data-start]').disabled = !ok;
    $('[data-info]').textContent = ok
      ? `${video.videoWidth}×${video.videoHeight} · ${F.timeLabel(video.currentTime)}${Number.isFinite(video.duration) ? ` / ${F.timeLabel(video.duration)}` : ''}`
      : t.noVideo;
    let hint = '';
    if (ok && video.mediaKeys) hint = t.drm;
    else if (run && video?.paused) hint = t.playToCapture;
    $('[data-hint]').textContent = hint;
    $('[data-hint]').hidden = !hint;
    if (run) $('[data-count]').textContent = t.count.replace('{n}', String(run.files.length));
  }

  async function saveOne() {
    showErr('');
    const ext = $('[data-format]').value;
    try {
      const blob = await grab(ext);
      download(blob, F.frameFileName(document.title, video.currentTime, ext));
    } catch (e) { showErr(e.message); }
  }

  function onFrame(_now, meta) {
    if (!run) return;
    const at = meta?.mediaTime ?? video.currentTime;
    if (!run.busy && !video.paused && F.dueForCapture(at, run.last, run.every)) {
      run.busy = true;
      run.last = at;
      grab(run.ext)
        .then(async blob => {
          if (!run) return;
          run.files.push({ name: F.frameFileName(document.title, at, run.ext), bytes: new Uint8Array(await blob.arrayBuffer()) });
          run.bytes += blob.size;
          // Save what we have rather than run the tab out of memory.
          if (run.files.length >= F.MAX_FRAMES || run.bytes >= F.MAX_BYTES) stop(true);
        })
        .catch(e => { showErr(e.message); stop(false); })
        .finally(() => { if (run) run.busy = false; refresh(); });
    }
    schedule();
  }
  function schedule() {
    if (!run) return;
    if (video.requestVideoFrameCallback) run.handle = video.requestVideoFrameCallback(onFrame);
    else run.handle = setTimeout(() => onFrame(0, null), 50);
  }

  function start() {
    showErr('');
    const every = Math.max(0.1, Number($('[data-every]').value) || 2);
    run = { every, last: null, files: [], bytes: 0, busy: false, ext: $('[data-format]').value, handle: 0 };
    $('[data-idle]').hidden = true;
    $('[data-one]').disabled = true;
    $('[data-format]').disabled = true;
    $('[data-running]').hidden = false;
    if (video.paused) video.play().catch(() => {});
    schedule();
    refresh();
  }

  function stop(save) {
    if (!run) return;
    const r = run;
    run = null;
    if (video?.cancelVideoFrameCallback && r.handle) video.cancelVideoFrameCallback(r.handle);
    clearTimeout(r.handle);
    $('[data-idle]').hidden = false;
    $('[data-format]').disabled = false;
    $('[data-running]').hidden = true;
    if (save && r.files.length) {
      download(new Blob(F.zipStore(r.files), { type: 'application/zip' }), `${F.baseName(document.title)} frames.zip`);
    }
    refresh();
  }

  const timer = setInterval(refresh, 250);
  function close() {
    stop(false);
    clearInterval(timer);
    document.removeEventListener('fullscreenchange', mount);
    host.remove();
  }
  host.__gwtClose = close;

  $('.x').addEventListener('click', close);
  $('[data-one]').addEventListener('click', () => void saveOne());
  $('[data-start]').addEventListener('click', start);
  $('[data-stop]').addEventListener('click', () => stop(true));
  // Keys typed in the panel stay in the panel (YouTube uses digits and letters as shortcuts).
  for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, e => e.stopPropagation());
  refresh();
  return { found: !!video };
})();
