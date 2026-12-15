import { useEffect, useRef, useState } from 'react';
import { MonitorUp, MonitorOff, ShieldCheck, ShieldAlert, Settings, Maximize, Send, Check, X, LogOut, MousePointer2, Hand, AppWindow } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { useScreenShare, type ShareError } from '@/hooks/useScreenShare';
import { roomLink, roomIdFromHash } from '@/tools/webrtc/signal.lib';
import { effectiveIceServers } from '@/tools/webrtc/ice.lib';
import { fetchTurnServers } from '@/tools/webrtc/turn';
import { formatElapsed, SESSION_LIMIT_MS } from '@/tools/webrtc/screen-session.lib';
import { pointFromEvent, type RemoteInput } from '@/tools/webrtc/remote-input.lib';
import { detectCompanion, onRemoteEvents, remotePost, tabStream } from '@/services/companion';
import type { Lang } from '@/i18n/config';

const ICE_KEY = 'gwt.webrtc.ice';
const ROUTE = '/tools/screen-share';

const TR = {
  en: {
    beforeShare: 'Before you share',
    warnKnown: 'Only share your screen with someone you know.',
    warnScam: 'GoodWebTools, banks and support desks will never ask you to share your screen. If a caller is pushing you to, hang up.',
    warnClose: 'Close anything private first: passwords, banking, messages. The viewer sees everything in what you pick.',
    howItWorks: 'You pick a screen, window or tab and send a link. Nothing is shown until you allow the viewer, and only after you both see the same code. The picture travels directly between the two browsers; our server only introduces them.',
    advanced: 'Advanced connection settings',
    stunLabel: 'Your STUN / TURN servers (optional)',
    stunHint: 'One per line. Leave empty to use public STUN. A TURN server helps on strict networks.',
    shareMine: 'Share my screen',
    source: 'What to share',
    sourceScreen: 'A screen or window (view only)',
    sourceTab: 'A browser tab the viewer can control',
    sourceTabHint: 'Uses the GoodWebTools extension. Control is off until you grant it, and you can take it back any time.',
    noExt: 'To let a viewer control a browser tab, install the GoodWebTools extension for Chrome or Edge.',
    getExt: 'Get the extension',
    shareTab: 'Pick a tab to share',
    pickTitle: 'Now pick the tab',
    pickSteps: 'Go to the tab you want to share, click the GoodWebTools icon in the browser toolbar, then click “Share this tab for remote control”.',
    cancel: 'Cancel',
    tabFailed: 'Couldn’t open the shared tab. Try again.',
    sharedTab: (t: string) => `Shared tab: ${t}. The viewer sees this tab until you stop sharing, even if it goes to another site.`,
    grant: 'Let the viewer control this tab',
    grantHint: 'They can click, scroll and type in that tab only, never elsewhere on your computer. Stay and watch.',
    revoke: 'Take back control',
    controlling: 'The viewer is controlling the shared tab. Press Esc twice in that tab to stop at once.',
    revoked: 'You took back control.',
    revokedNav: 'Control stopped because the tab moved to another site. Grant it again if you want.',
    tabClosed: 'The shared tab was closed, so sharing stopped.',
    youControl: 'You can control the shared tab: click the picture, then use your mouse, wheel and keyboard.',
    controlEnded: 'The sharer took back control.',
    sendLink: 'Send this link to the viewer',
    copyLink: 'Copy link',
    waitingViewer: 'Waiting for a viewer to open the link…',
    connectingViewer: 'Someone opened your link. Connecting…',
    requestTitle: 'Someone wants to view your screen',
    requestHint: 'Ask them to read you the code on their screen. Allow only if it matches:',
    allow: 'Allow viewing',
    decline: 'Decline',
    sharingWith: 'Sharing with 1 viewer',
    endsIn: (m: number) => `Ends by itself in ${m} min`,
    stop: 'Stop sharing',
    preview: 'What the viewer sees',
    stopped: 'Sharing stopped',
    shareAgain: 'Share again',
    invited: 'You were invited to view someone’s screen',
    invitedHint: 'You’ll only see what they choose to share, and only after they allow you. You can’t control their computer.',
    view: 'View screen',
    joining: 'Connecting to the sharer…',
    noSharer: 'Waiting for the sharer… Make sure they still have the page open.',
    pending: 'Waiting for the sharer to allow you.',
    yourCode: 'Read this code to the sharer:',
    code: 'Verification code',
    fullscreen: 'Full screen',
    leave: 'Leave',
    declined: 'The sharer declined.',
    ended: 'The sharer stopped sharing.',
    left: 'You left the session.',
    chat: 'Chat',
    typeMessage: 'Type a message…',
    noMessages: 'No messages yet.',
    errors: {
      unsupported: 'This browser can’t share its screen. Try Chrome, Edge or Firefox on a computer.',
      blocked: 'Screen sharing was blocked. Allow it in your browser settings.',
      full: 'Someone else is already viewing this screen.',
      lost: 'The connection was lost.',
    } as Record<Exclude<ShareError, ''>, string>,
    footer: 'The screen travels directly between the two browsers (peer-to-peer). A small signaling server only introduces them; it never sees the picture.',
  },
  id: {
    beforeShare: 'Sebelum Anda berbagi',
    warnKnown: 'Hanya bagikan layar Anda kepada orang yang Anda kenal.',
    warnScam: 'GoodWebTools, bank, dan layanan bantuan tidak akan pernah meminta Anda membagikan layar. Jika penelepon mendesak Anda, tutup teleponnya.',
    warnClose: 'Tutup dulu semua yang pribadi: kata sandi, perbankan, pesan. Penonton melihat semua isi yang Anda pilih.',
    howItWorks: 'Anda memilih layar, jendela, atau tab lalu mengirim tautan. Tidak ada yang ditampilkan sampai Anda mengizinkan penonton, dan hanya setelah kalian berdua melihat kode yang sama. Gambar dikirim langsung antar kedua browser; server kami hanya mempertemukannya.',
    advanced: 'Pengaturan koneksi lanjutan',
    stunLabel: 'Server STUN / TURN Anda (opsional)',
    stunHint: 'Satu per baris. Kosongkan untuk memakai STUN publik. Server TURN membantu di jaringan yang ketat.',
    shareMine: 'Bagikan layar saya',
    source: 'Yang dibagikan',
    sourceScreen: 'Layar atau jendela (hanya lihat)',
    sourceTab: 'Tab browser yang bisa dikendalikan penonton',
    sourceTabHint: 'Memakai ekstensi GoodWebTools. Kendali mati sampai Anda mengizinkan, dan bisa Anda ambil kembali kapan saja.',
    noExt: 'Agar penonton bisa mengendalikan tab browser, pasang ekstensi GoodWebTools untuk Chrome atau Edge.',
    getExt: 'Dapatkan ekstensi',
    shareTab: 'Pilih tab untuk dibagikan',
    pickTitle: 'Sekarang pilih tabnya',
    pickSteps: 'Buka tab yang ingin dibagikan, klik ikon GoodWebTools di toolbar browser, lalu klik “Bagikan tab ini untuk kendali jarak jauh”.',
    cancel: 'Batal',
    tabFailed: 'Tidak bisa membuka tab yang dibagikan. Coba lagi.',
    sharedTab: (t: string) => `Tab yang dibagikan: ${t}. Penonton melihat tab ini sampai Anda berhenti berbagi, meskipun tab pindah ke situs lain.`,
    grant: 'Izinkan penonton mengendalikan tab ini',
    grantHint: 'Mereka bisa klik, gulir, dan mengetik hanya di tab itu, tidak di bagian lain komputer Anda. Tetap awasi.',
    revoke: 'Ambil kembali kendali',
    controlling: 'Penonton sedang mengendalikan tab yang dibagikan. Tekan Esc dua kali di tab itu untuk langsung berhenti.',
    revoked: 'Anda mengambil kembali kendali.',
    revokedNav: 'Kendali berhenti karena tab pindah ke situs lain. Izinkan lagi jika perlu.',
    tabClosed: 'Tab yang dibagikan ditutup, jadi berbagi dihentikan.',
    youControl: 'Anda bisa mengendalikan tab yang dibagikan: klik gambarnya, lalu gunakan mouse, roda gulir, dan keyboard.',
    controlEnded: 'Pembagi layar mengambil kembali kendali.',
    sendLink: 'Kirim tautan ini ke penonton',
    copyLink: 'Salin tautan',
    waitingViewer: 'Menunggu penonton membuka tautan…',
    connectingViewer: 'Seseorang membuka tautan Anda. Menghubungkan…',
    requestTitle: 'Seseorang ingin melihat layar Anda',
    requestHint: 'Minta mereka membacakan kode di layar mereka. Izinkan hanya jika cocok:',
    allow: 'Izinkan melihat',
    decline: 'Tolak',
    sharingWith: 'Berbagi dengan 1 penonton',
    endsIn: (m: number) => `Berakhir otomatis dalam ${m} menit`,
    stop: 'Berhenti berbagi',
    preview: 'Yang dilihat penonton',
    stopped: 'Berbagi dihentikan',
    shareAgain: 'Bagikan lagi',
    invited: 'Anda diundang untuk melihat layar seseorang',
    invitedHint: 'Anda hanya melihat yang mereka pilih untuk dibagikan, dan hanya setelah mereka mengizinkan. Anda tidak bisa mengendalikan komputer mereka.',
    view: 'Lihat layar',
    joining: 'Menghubungkan ke pembagi layar…',
    noSharer: 'Menunggu pembagi layar… Pastikan halamannya masih terbuka.',
    pending: 'Menunggu pembagi layar mengizinkan Anda.',
    yourCode: 'Bacakan kode ini kepada pembagi layar:',
    code: 'Kode verifikasi',
    fullscreen: 'Layar penuh',
    leave: 'Keluar',
    declined: 'Pembagi layar menolak.',
    ended: 'Pembagi layar berhenti berbagi.',
    left: 'Anda keluar dari sesi.',
    chat: 'Chat',
    typeMessage: 'Ketik pesan…',
    noMessages: 'Belum ada pesan.',
    errors: {
      unsupported: 'Browser ini tidak bisa membagikan layar. Coba Chrome, Edge, atau Firefox di komputer.',
      blocked: 'Berbagi layar diblokir. Izinkan di pengaturan browser Anda.',
      full: 'Orang lain sudah melihat layar ini.',
      lost: 'Koneksi terputus.',
    } as Record<Exclude<ShareError, ''>, string>,
    footer: 'Layar dikirim langsung antar kedua browser (peer-to-peer). Signaling server kecil hanya mempertemukannya; server itu tidak pernah melihat gambarnya.',
  },
} satisfies Record<Lang, unknown>;

const MOVE_EVERY_MS = 40;

/** Viewer: turn pointer, wheel and keys on the shared picture into Remote tab input. */
function ControlSurface({ enabled, video, onInput, children }: {
  enabled: boolean; video: React.RefObject<HTMLDivElement | null>; onInput: (i: RemoteInput) => void; children: React.ReactNode;
}) {
  const lastMove = useRef(0);
  const at = (e: { clientX: number; clientY: number }) => {
    const v = video.current?.querySelector('video');
    if (!v) return null;
    return pointFromEvent(e.clientX, e.clientY, v.getBoundingClientRect(), v.videoWidth, v.videoHeight);
  };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !enabled) return;
    // Non-passive so the viewer's own page doesn't scroll.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = at(e);
      if (p) onInput({ t: 'wheel', ...p, dx: Math.round(e.deltaX), dy: Math.round(e.deltaY) });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const button = (b: number): 0 | 1 | 2 => (b === 1 || b === 2 ? b : 0);
  // Same element with or without control, so the picture never reloads.
  if (!enabled) return <div ref={box}>{children}</div>;
  return (
    <div
      ref={box}
      tabIndex={0}
      data-testid="control-surface"
      className="cursor-crosshair outline-none focus-visible:ring-4 focus-visible:ring-accent"
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        const p = at(e); // before focusing, which could scroll the page
        e.currentTarget.focus({ preventScroll: true });
        if (p) { e.preventDefault(); onInput({ t: 'down', ...p, b: button(e.button) }); }
      }}
      onPointerUp={e => { const p = at(e); if (p) onInput({ t: 'up', ...p, b: button(e.button) }); }}
      onPointerMove={e => {
        const now = Date.now();
        if (now - lastMove.current < MOVE_EVERY_MS) return;
        lastMove.current = now;
        const p = at(e);
        if (p) onInput({ t: 'move', ...p });
      }}
      onKeyDown={e => {
        // Let Ctrl/Cmd+V reach onPaste, which sends the text itself.
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') return;
        if (e.key === 'Tab' || e.key.length === 1 || /^(Enter|Backspace|Delete|Escape|Arrow\w+|Home|End|PageUp|PageDown)$/.test(e.key)) e.preventDefault();
        onInput({ t: 'key', key: e.key.slice(0, 32), code: e.code.slice(0, 32), shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey });
      }}
      onPaste={e => {
        const text = e.clipboardData.getData('text').slice(0, 500);
        if (text) { e.preventDefault(); onInput({ t: 'text', text }); }
      }}
    >
      {children}
    </div>
  );
}

type Copy = typeof TR.en;

function StreamVideo({ stream, muted, remote, className }: { stream: MediaStream | null; muted?: boolean; remote?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} data-remote={remote ? '' : undefined} className={className} />;
}

function CodeBadge({ code, label }: { code: string | null; label: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-2">
      <span className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{label}</span>
      <span data-testid="verification-code" className="border-2 border-border bg-muted px-3 py-1 font-mono text-2xl font-bold tracking-widest">
        {code ?? '··· ···'}
      </span>
    </p>
  );
}

function Chat({ tr, messages, onSend }: { tr: Copy; messages: { id: string; mine: boolean; text: string }[]; onSend: (t: string) => void }) {
  const [input, setInput] = useState('');
  const send = () => { if (input.trim()) { onSend(input); setInput(''); } };
  return (
    <div className="space-y-2 border-2 border-border p-3">
      <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{tr.chat}</p>
      <div className="max-h-48 space-y-1.5 overflow-y-auto">
        {messages.length === 0 && <p className="text-sm text-muted-foreground">{tr.noMessages}</p>}
        {messages.map(m => (
          <p key={m.id} className={`text-sm ${m.mine ? 'text-right' : ''}`}>
            <span className={`inline-block max-w-[85%] border-2 border-border px-2 py-1 ${m.mine ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{m.text}</span>
          </p>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }}
          placeholder={tr.typeMessage} aria-label={tr.typeMessage}
          className="min-w-0 flex-1 border-2 border-border bg-muted px-3 py-2 text-sm outline-none focus:shadow-brutal-sm" />
        <Button onClick={send} disabled={!input.trim()} aria-label={tr.chat}><Send className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

function useElapsed(since: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  return since ? Math.max(0, now - since) : 0;
}

export default function ScreenShare({ lang = 'en' }: { lang?: Lang }) {
  const tr: Copy = TR[lang] ?? TR.en;
  const s = useScreenShare({
    onInput: input => remotePost('remote-input', { input }),
    onControl: on => remotePost('remote-control', { on }),
  });
  const [hasExt, setHasExt] = useState(false);
  const [source, setSource] = useState<'screen' | 'tab'>('screen');
  const [picking, setPicking] = useState(false);
  const [tabTitle, setTabTitle] = useState('');
  const [notice, setNotice] = useState('');
  const [hadControl, setHadControl] = useState(false);
  const tabMode = useRef(false);
  const [joinId, setJoinId] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [iceText, setIceText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [turn, setTurn] = useState<RTCIceServer[]>([]);
  const [left, setLeft] = useState(false);
  const viewRef = useRef<HTMLDivElement>(null);
  const elapsed = useElapsed(s.status === 'live' ? s.liveSince : null);

  useEffect(() => {
    fetchTurnServers().then(setTurn);
    try { setIceText(localStorage.getItem(ICE_KEY) ?? ''); } catch { /* */ }
    setJoinId(roomIdFromHash(window.location.hash));
    void detectCompanion().then(setHasExt);
  }, []);
  useEffect(() => { if (s.control) setHadControl(true); }, [s.control]);
  // However sharing ends (Stop, the browser's stop bar, the two-hour limit),
  // release the shared tab in the extension too.
  useEffect(() => {
    if (s.status === 'ended' && tabMode.current) { tabMode.current = false; remotePost('remote-end'); }
  }, [s.status]);
  useEffect(() => {
    const leave = () => { if (tabMode.current) remotePost('remote-end'); };
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);

  const ice = () => [...turn, ...effectiveIceServers(iceText)];
  const persistIce = (t: string) => { setIceText(t); try { localStorage.setItem(ICE_KEY, t); } catch { /* */ } };

  const share = async () => {
    setNotice('');
    if (source === 'tab') { tabMode.current = true; setPicking(true); remotePost('remote-wait'); return; }
    tabMode.current = false;
    const id = await s.startSharing(ice());
    if (id) setLink(roomLink(window.location.origin, id, ROUTE));
  };
  const cancelPick = () => { setPicking(false); tabMode.current = false; remotePost('remote-end'); };
  const stopAll = () => { if (tabMode.current) remotePost('remote-end'); s.stop(); };

  // Events from the extension (sharer, Remote tab).
  const startRef = useRef(s.startSharing);
  const stopRef = useRef(s.stop);
  const controlRef = useRef(s.setRemoteControl);
  useEffect(() => { startRef.current = s.startSharing; stopRef.current = s.stop; controlRef.current = s.setRemoteControl; });
  useEffect(() => onRemoteEvents(async e => {
    if (!tabMode.current) return;
    if (e.type === 'remote-stream') {
      setPicking(false);
      setTabTitle(e.title);
      try {
        const stream = await tabStream(e.streamId);
        const id = await startRef.current([...turn, ...effectiveIceServers(iceText)], stream);
        if (id) setLink(roomLink(window.location.origin, id, ROUTE));
      } catch (err) {
        console.warn('[screen-share] tab stream failed', err);
        setNotice(tr.tabFailed);
        remotePost('remote-end');
      }
    } else if (e.type === 'remote-revoked') {
      controlRef.current(false);
      setNotice(e.reason === 'navigated' ? tr.revokedNav : tr.revoked);
    } else {
      tabMode.current = false;
      stopRef.current();
      setNotice(tr.tabClosed);
    }
  }), [tr, turn, iceText]);
  const leave = () => { setLeft(true); s.stop(); };
  const fullscreen = () => { void viewRef.current?.requestFullscreen?.().catch(() => {}); };

  const errorBox = s.error ? <Alert variant="error">{tr.errors[s.error]}</Alert> : null;
  const footer = (
    <p className="border-t border-border pt-3 text-xs text-muted-foreground">
      <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />{tr.footer}
    </p>
  );
  const connected = s.status === 'request' || s.status === 'live';

  // ---------------- Viewer ----------------
  if (joinId) {
    return (
      <div className="space-y-4">
        {errorBox}
        {s.status === 'idle' && (
          <div className="space-y-3 border-2 border-border p-4">
            <p className="flex items-center gap-2 text-lg font-bold"><MonitorUp className="h-5 w-5" /> {tr.invited}</p>
            <p className="text-sm text-muted-foreground">{tr.invitedHint}</p>
            <Button onClick={() => s.join(joinId, ice())}>{tr.view}</Button>
          </div>
        )}
        {(s.status === 'connecting' || s.status === 'waiting') && (
          <p className="text-sm text-muted-foreground" role="status">{s.status === 'waiting' ? tr.noSharer : tr.joining}</p>
        )}
        {s.status === 'request' && (
          <div className="space-y-3 border-2 border-border p-4" role="status">
            <p className="font-bold">{tr.pending}</p>
            <p className="text-sm text-muted-foreground">{tr.yourCode}</p>
            <CodeBadge code={s.code} label={tr.code} />
          </div>
        )}
        {s.status === 'live' && s.control && (
          <p className="flex items-start gap-2 border-2 border-accent bg-accent/10 p-3 text-sm font-bold" role="status">
            <MousePointer2 className="mt-0.5 h-4 w-4 shrink-0" />{tr.youControl}
          </p>
        )}
        {s.status === 'live' && !s.control && hadControl && <p className="text-sm text-muted-foreground" role="status">{tr.controlEnded}</p>}
        {(s.status === 'request' || s.status === 'live') && (
          <div ref={viewRef} className={`relative overflow-hidden border-2 border-border bg-black ${s.status === 'live' ? '' : 'hidden'}`}>
            <ControlSurface enabled={s.control} video={viewRef} onInput={s.sendInput}>
              <StreamVideo stream={s.remoteStream} remote className="max-h-[75vh] w-full bg-black object-contain" />
            </ControlSurface>
          </div>
        )}
        {s.status === 'live' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={fullscreen}><Maximize className="h-4 w-4" />{tr.fullscreen}</Button>
            <span className="text-sm text-muted-foreground">{tr.code}: <span className="font-mono font-bold">{s.code}</span> · {formatElapsed(elapsed)}</span>
            <Button variant="ghost" onClick={leave}><LogOut className="h-4 w-4" />{tr.leave}</Button>
          </div>
        )}
        {(s.status === 'declined' || s.status === 'ended') && (
          <Alert variant={s.status === 'declined' ? 'error' : 'success'}>
            {s.status === 'declined' ? tr.declined : left ? tr.left : tr.ended}
          </Alert>
        )}
        {connected && <Chat tr={tr} messages={s.messages} onSend={s.sendChat} />}
        {footer}
      </div>
    );
  }

  // ---------------- Sharer ----------------
  return (
    <div className="space-y-4">
      {errorBox}
      {notice && <Alert variant="success">{notice}</Alert>}
      {(s.status === 'idle' || s.status === 'error') && (
        <div className="space-y-3 border-2 border-border p-4">
          <p className="flex items-center gap-2 text-lg font-bold"><ShieldAlert className="h-5 w-5" /> {tr.beforeShare}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li className="font-bold">{tr.warnKnown}</li>
            <li>{tr.warnScam}</li>
            <li>{tr.warnClose}</li>
          </ul>
          <p className="text-sm text-muted-foreground">{tr.howItWorks}</p>
          <button type="button" onClick={() => setShowAdvanced(v => !v)} className="flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground">
            <Settings className="h-4 w-4" /> {tr.advanced}
          </button>
          {showAdvanced && (
            <label className="block space-y-1.5 border-2 border-border bg-muted/40 p-3">
              <span className="block text-sm font-bold uppercase tracking-wide text-muted-foreground">{tr.stunLabel}</span>
              <textarea value={iceText} onChange={e => persistIce(e.target.value)} rows={3} spellCheck={false}
                placeholder={'stun:stun.example.com:3478\nturn:turn.example.com:3478 username credential'}
                className="w-full resize-y border-2 border-border bg-background p-2 font-mono text-xs outline-none focus:shadow-brutal-sm" />
              <span className="block text-xs text-muted-foreground">{tr.stunHint}</span>
            </label>
          )}
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-sm font-bold uppercase tracking-wide text-muted-foreground">{tr.source}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="share-source" checked={source === 'screen'} onChange={() => setSource('screen')} />{tr.sourceScreen}
            </label>
            <label className={`flex items-center gap-2 text-sm ${hasExt ? '' : 'text-muted-foreground'}`}>
              <input type="radio" name="share-source" checked={source === 'tab'} disabled={!hasExt} onChange={() => setSource('tab')} />{tr.sourceTab}
            </label>
            <p className="pl-6 text-xs text-muted-foreground">
              {hasExt ? tr.sourceTabHint : <>{tr.noExt} <a href={lang === 'id' ? '/id/extension' : '/extension'} className="font-bold underline">{tr.getExt}</a></>}
            </p>
          </fieldset>
          {!picking && (
            <Button onClick={share}>
              {source === 'tab' ? <AppWindow className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}{source === 'tab' ? tr.shareTab : tr.shareMine}
            </Button>
          )}
          {picking && (
            <div className="space-y-2 border-2 border-accent bg-accent/10 p-3" role="status">
              <p className="font-bold">{tr.pickTitle}</p>
              <p className="text-sm">{tr.pickSteps}</p>
              <Button variant="secondary" onClick={cancelPick}>{tr.cancel}</Button>
            </div>
          )}
        </div>
      )}

      {s.status === 'ended' && (
        <div className="space-y-3 border-2 border-border p-4">
          <p className="text-lg font-bold">{tr.stopped}</p>
          <Button onClick={share}><MonitorUp className="h-4 w-4" />{tr.shareAgain}</Button>
        </div>
      )}

      {s.display && s.status !== 'ended' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={stopAll}><MonitorOff className="h-4 w-4" />{tr.stop}</Button>
            {s.status === 'live' && (
              <span className="text-sm font-bold" role="status">
                {tr.sharingWith} · {formatElapsed(elapsed)}
                <span className="ml-2 font-normal text-muted-foreground">{tr.endsIn(Math.max(1, Math.ceil((SESSION_LIMIT_MS - elapsed) / 60000)))}</span>
              </span>
            )}
          </div>

          {(s.status === 'waiting' || s.status === 'connecting') && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground" role="status">{s.status === 'waiting' ? tr.waitingViewer : tr.connectingViewer}</p>
              <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{tr.sendLink}</p>
              <div className="flex flex-wrap items-center gap-2">
                <code data-testid="share-link" className="break-all border-2 border-border bg-muted px-3 py-2 text-sm">{link}</code>
                <CopyButton value={link} label={tr.copyLink} />
              </div>
            </div>
          )}

          {s.status === 'request' && (
            <div className="space-y-3 border-2 border-accent bg-accent/10 p-4" role="alertdialog" aria-label={tr.requestTitle}>
              <p className="text-lg font-bold">{tr.requestTitle}</p>
              <p className="text-sm">{tr.requestHint}</p>
              <CodeBadge code={s.code} label={tr.code} />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void s.allow()} disabled={!s.code}><Check className="h-4 w-4" />{tr.allow}</Button>
                <Button variant="secondary" onClick={s.decline}><X className="h-4 w-4" />{tr.decline}</Button>
              </div>
            </div>
          )}

          {s.status === 'live' && <CodeBadge code={s.code} label={tr.code} />}

          {tabMode.current && tabTitle && <p className="text-sm text-muted-foreground">{tr.sharedTab(tabTitle)}</p>}
          {tabMode.current && s.status === 'live' && !s.control && (
            <div className="space-y-2">
              <Button variant="secondary" onClick={() => { setNotice(''); s.setRemoteControl(true); }}><Hand className="h-4 w-4" />{tr.grant}</Button>
              <p className="text-xs text-muted-foreground">{tr.grantHint}</p>
            </div>
          )}
          {tabMode.current && s.status === 'live' && s.control && (
            <div className="space-y-2 border-2 border-accent bg-accent/10 p-3" role="status">
              <p className="text-sm font-bold">{tr.controlling}</p>
              <Button onClick={() => s.setRemoteControl(false)}><Hand className="h-4 w-4" />{tr.revoke}</Button>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{tr.preview}</p>
            <div className="max-w-md overflow-hidden border-2 border-border bg-black">
              <StreamVideo stream={s.display} muted className="w-full" />
            </div>
          </div>
        </>
      )}

      {connected && <Chat tr={tr} messages={s.messages} onSend={s.sendChat} />}
      {footer}
    </div>
  );
}
