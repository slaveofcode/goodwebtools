// Remote tab agent: injected into the one tab the sharer chose to share for
// remote control. It turns the viewer's input (relayed by the background worker,
// only while the sharer has granted control) into DOM events in this page, and
// shows who is in control. Pressing Esc twice, or the Stop button, takes control
// back at once.
//
// The events are synthetic (untrusted): most pages accept them, but browser UI,
// file pickers and pages that insist on trusted events can't be driven.
(() => {
  if (window.__gwtRemoteAgent) return;
  window.__gwtRemoteAgent = true;

  const id = (chrome.i18n?.getUILanguage?.() || navigator.language || 'en').toLowerCase().startsWith('id');
  const TEXT = id
    ? { on: 'Penonton GoodWebTools sedang mengendalikan tab ini. Tekan Esc dua kali atau Alt+Shift+X untuk berhenti.', stop: 'Berhenti' }
    : { on: 'A GoodWebTools viewer is controlling this tab. Press Esc twice or Alt+Shift+X to stop.', stop: 'Stop' };

  let control = false;
  let downEl = null;
  let buttons = 0;
  let lastEsc = 0;

  // --- Overlay: banner + remote cursor, in a closed shadow root so the page can't restyle it.
  const host = document.createElement('gwt-remote');
  // Inline !important beats the page's own stylesheets, so the page can't hide it.
  const HOST_STYLE = 'all:initial!important;display:block!important;position:fixed!important;inset:0!important;'
    + 'pointer-events:none!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important;';
  host.setAttribute('style', HOST_STYLE);
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    .bar{pointer-events:auto;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;gap:10px;align-items:center;
      font:600 13px/1.3 system-ui,sans-serif;background:#111;color:#fff;border:2px solid #facc15;padding:8px 10px;box-shadow:0 4px 18px #0006;max-width:calc(100vw - 32px)}
    .bar button{font:inherit;background:#facc15;color:#111;border:0;padding:4px 10px;cursor:pointer}
    .cur{position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;border:3px solid #facc15;border-radius:50%;
      background:#facc1555;pointer-events:none;display:none}
    [hidden]{display:none!important}
  </style><div class="bar" role="status" hidden><span></span><button type="button"></button></div><div class="cur"></div>`;
  const bar = root.querySelector('.bar');
  const cur = root.querySelector('.cur');
  bar.querySelector('span').textContent = TEXT.on;
  bar.querySelector('button').textContent = TEXT.stop;
  bar.querySelector('button').addEventListener('click', (e) => { if (e.isTrusted) revoke(); });
  const mount = () => {
    if (!host.isConnected) (document.body || document.documentElement).append(host);
    if (host.getAttribute('style') !== HOST_STYLE) host.setAttribute('style', HOST_STYLE);
  };

  // While in control, keep the banner there even if the page removes or restyles it.
  let guard = null;
  function setControl(on) {
    control = on;
    mount();
    bar.hidden = !on;
    clearInterval(guard);
    if (on) guard = setInterval(mount, 500);
    if (!on) { cur.style.display = 'none'; downEl = null; buttons = 0; }
  }

  function revoke() {
    setControl(false);
    chrome.runtime.sendMessage({ type: 'remote-revoke' }).catch(() => {});
  }

  // The sharer's own Esc, pressed twice within a second, stops control. A page
  // could swallow key events before us, so Alt+Shift+X (a browser-level
  // extension hotkey) and the Screen Share page's button always work too.
  let lastEvent = null;
  const onEsc = (e) => {
    if (!control || !e.isTrusted || e.key !== 'Escape' || e === lastEvent) return;
    lastEvent = e;
    const now = Date.now();
    if (now - lastEsc < 1000) revoke();
    lastEsc = now;
  };
  window.addEventListener('keydown', onEsc, true);
  document.addEventListener('keydown', onEsc, true);

  // --- Input
  const point = (x, y) => {
    const px = x * window.innerWidth;
    const py = y * window.innerHeight;
    return { px, py, el: document.elementFromPoint(px, py) || document.body };
  };

  const showCursor = (px, py) => {
    mount();
    cur.style.display = 'block';
    cur.style.left = `${px}px`;
    cur.style.top = `${py}px`;
  };

  const mouseInit = (px, py, button, extra = {}) => ({
    bubbles: true, cancelable: true, composed: true, view: window,
    clientX: px, clientY: py, screenX: px, screenY: py, button, buttons, ...extra,
  });

  const FOCUSABLE = 'input,textarea,select,button,a[href],[tabindex],[contenteditable=""],[contenteditable="true"]';

  function pointer(kind, input) {
    const { px, py, el } = point(input.x, input.y);
    showCursor(px, py);
    const b = input.b ?? 0;
    // MouseEvent.buttons bits: main 1, secondary (right) 2, middle 4.
    const bit = b === 1 ? 4 : b === 2 ? 2 : 1;
    if (kind === 'down') buttons |= bit;
    if (kind === 'up') buttons &= ~bit;
    const init = mouseInit(px, py, b);
    const pInit = { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    const pType = { down: 'pointerdown', up: 'pointerup', move: 'pointermove' }[kind];
    const mType = { down: 'mousedown', up: 'mouseup', move: 'mousemove' }[kind];
    el.dispatchEvent(new PointerEvent(pType, pInit));
    const mouse = el.dispatchEvent(new MouseEvent(mType, init));
    if (kind === 'down') {
      downEl = el;
      if (mouse && b === 0) {
        const f = el.closest(FOCUSABLE);
        if (f) f.focus({ preventScroll: true });
        else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
    } else if (kind === 'up') {
      const same = downEl && (downEl === el || downEl.contains(el) || el.contains(downEl));
      const target = same ? (downEl.contains(el) ? downEl : el) : null;
      if (target && b === 0) target.dispatchEvent(new MouseEvent('click', mouseInit(px, py, 0, { detail: 1 })));
      if (target && b === 2) target.dispatchEvent(new MouseEvent('contextmenu', mouseInit(px, py, 2)));
      downEl = null;
    }
  }

  function scrollableAt(el, dx, dy) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (dy && /(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight) return n;
      if (dx && /(auto|scroll)/.test(s.overflowX) && n.scrollWidth > n.clientWidth) return n;
    }
    return null;
  }

  function wheel(input) {
    const { px, py, el } = point(input.x, input.y);
    showCursor(px, py);
    const go = el.dispatchEvent(new WheelEvent('wheel', { ...mouseInit(px, py, 0), deltaX: input.dx, deltaY: input.dy, deltaMode: 0 }));
    if (!go) return;
    const box = scrollableAt(el, input.dx, input.dy);
    (box || window).scrollBy({ left: input.dx, top: input.dy });
  }

  const editable = (el) => !!el && (el.isContentEditable || el instanceof HTMLTextAreaElement
    || (el instanceof HTMLInputElement && /^(text|search|email|url|tel|password|number|)$/.test(el.type)));

  function insertText(text) {
    const el = document.activeElement;
    if (!editable(el)) return;
    if (document.execCommand('insertText', false, text)) return;
    // Fallback for fields execCommand can't edit: set the value the way frameworks notice.
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const next = el.value.slice(0, start) + text + el.value.slice(end);
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      setter ? setter.call(el, next) : (el.value = next);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
  }

  function moveFocus(back) {
    const all = [...document.querySelectorAll(FOCUSABLE)].filter((n) => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement);
    const next = all[(i + (back ? -1 : 1) + all.length) % all.length];
    next.focus();
  }

  function moveCaret(el, key, shift) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.selectionStart == null) return;
    const len = el.value.length;
    let pos = el.selectionDirection === 'backward' ? el.selectionStart : el.selectionEnd;
    if (key === 'ArrowLeft') pos = Math.max(0, pos - 1);
    else if (key === 'ArrowRight') pos = Math.min(len, pos + 1);
    else if (key === 'Home') pos = 0;
    else if (key === 'End') pos = len;
    else return;
    if (shift) {
      const anchor = el.selectionDirection === 'backward' ? el.selectionEnd : el.selectionStart;
      el.setSelectionRange(Math.min(anchor, pos), Math.max(anchor, pos), pos < anchor ? 'backward' : 'forward');
    } else {
      el.setSelectionRange(pos, pos);
    }
  }

  function key(input) {
    const el = document.activeElement || document.body;
    const init = {
      key: input.key, code: input.code, bubbles: true, cancelable: true, composed: true,
      shiftKey: input.shift, ctrlKey: input.ctrl, altKey: input.alt, metaKey: input.meta,
    };
    const go = el.dispatchEvent(new KeyboardEvent('keydown', init));
    if (go) {
      const mod = input.ctrl || input.meta;
      if (input.key.length === 1 && !mod) insertText(input.key);
      else if (mod && input.key.toLowerCase() === 'a') document.execCommand('selectAll');
      else if (input.key === 'Backspace' && editable(el)) document.execCommand('delete');
      else if (input.key === 'Delete' && editable(el)) document.execCommand('forwardDelete');
      else if (input.key === 'Enter') {
        if (el instanceof HTMLTextAreaElement || el.isContentEditable) insertText('\n');
        else if (el instanceof HTMLInputElement && el.form) el.form.requestSubmit();
        else if (el instanceof HTMLElement && el.matches('button,a[href],[role="button"]')) el.click();
      } else if (input.key === 'Tab') moveFocus(input.shift);
      else if (input.key === ' ' && el instanceof HTMLElement && el.matches('button,[role="button"]')) el.click();
      else moveCaret(el, input.key, input.shift);
    }
    el.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== 'gwt-remote') return;
    if (msg.op === 'control') { setControl(!!msg.on); return; }
    if (msg.op === 'end') { setControl(false); clearInterval(guard); host.remove(); return; }
    if (msg.op !== 'input' || !control) return;
    const i = msg.input;
    if (i.t === 'down' || i.t === 'up' || i.t === 'move') pointer(i.t, i);
    else if (i.t === 'wheel') wheel(i);
    else if (i.t === 'key') key(i);
    else if (i.t === 'text') insertText(i.text);
  });
})();
