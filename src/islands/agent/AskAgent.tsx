import { useEffect, useRef, useState } from 'react';
import { useAgentChat } from '@/hooks/useAgentChat';
import {
  hasWebGPU, CLOUD_PRESETS, ONDEVICE_MODELS, FREE_CLOUD,
  createCloudProvider, createOnDeviceProvider, createFallbackProvider, deleteModelCache,
  type AgentProvider, type OnDeviceProvider,
} from '@/services/agent/provider';
import { chromeAiState, createChromeProvider, type ChromeAiState } from '@/services/agent/chrome-ai';

type Source = 'chrome' | 'ondevice' | 'cloud';
const FREE = 'free'; // the "Free (OpenRouter → Groq)" cloud choice

// Persist the last-used cloud settings so reopening the panel returns to the
// provider/model/proxy the user picked (the API key already persists) instead of
// snapping back to the OpenAI default — faster to get back to chatting.
const ls = (k: string): string | null => (typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null);
const save = (k: string, v: string) => { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); };

const TR = {
  en: {
    h1: 'Ask Agent',
    intro: 'Tell the agent what you want — it runs the right tools in your browser. Chrome’s built-in AI or a downloaded model (private), or a free or paid API key.',
    hint: 'Try: "encode base64 of hello", "make a qr for my site", "compress this image to 100kb", or just say hi.',
    builtin: 'Built-in (Chrome)',
    builtinReady: 'Using Chrome’s built-in AI — free, and your conversation stays on this device.',
    builtinDownload: 'Chrome can download its built-in AI model once (shared by every site, may take a few minutes). Free, and your conversation stays on this device.',
    builtinUse: 'Use Chrome’s built-in AI',
    builtinFailed: 'Chrome’s built-in AI couldn’t start on this device',
    freeLabel: 'Free (OpenRouter → Groq)',
    freeNote: 'Free API keys: OpenRouter first, then Groq when OpenRouter’s free daily limit is reached. Either one alone works. Your conversation goes to that provider; files stay on your device.',
    getKey: 'Get a free key',
    groqOptional: 'Groq key (used when OpenRouter hits its limit)',
    needKey: 'Enter an OpenRouter or Groq key.',
    switched: (n: string, why: string) => `${why} — now answering with ${n}.`,
  },
  id: {
    h1: 'Tanya Agen',
    intro: 'Beritahu agen apa yang Anda mau — ia menjalankan tool yang tepat di browser Anda. AI bawaan Chrome atau model yang diunduh (privat), atau API key gratis maupun berbayar.',
    hint: 'Coba: "encode base64 dari hello", "buat qr untuk situs saya", "kompres gambar ini ke 100kb", atau cukup sapa saja.',
    builtin: 'Bawaan (Chrome)',
    builtinReady: 'Memakai AI bawaan Chrome — gratis, dan percakapan Anda tetap di perangkat ini.',
    builtinDownload: 'Chrome bisa mengunduh model AI bawaannya sekali (dipakai bersama semua situs, bisa beberapa menit). Gratis, dan percakapan Anda tetap di perangkat ini.',
    builtinUse: 'Pakai AI bawaan Chrome',
    builtinFailed: 'AI bawaan Chrome tidak bisa berjalan di perangkat ini',
    freeLabel: 'Gratis (OpenRouter → Groq)',
    freeNote: 'API key gratis: OpenRouter dulu, lalu Groq saat batas harian gratis OpenRouter habis. Salah satu saja juga bisa. Percakapan Anda dikirim ke penyedia tersebut; file tetap di perangkat Anda.',
    getKey: 'Dapatkan key gratis',
    groqOptional: 'Key Groq (dipakai saat OpenRouter mencapai batas)',
    needKey: 'Masukkan key OpenRouter atau Groq.',
    switched: (n: string, why: string) => `${why} — sekarang dijawab oleh ${n}.`,
  },
} as const;

export default function AskAgent({ lang = 'en' }: { lang?: 'en' | 'id' }) {
  const tr = TR[lang] ?? TR.en;
  // No saved choice: Chrome's built-in model when the browser has it (decided
  // after detection below), otherwise the free cloud keys — no download first.
  const [source, setSource] = useState<Source>(() => { const v = ls('gwt-agent-source'); return v === 'chrome' || v === 'ondevice' || v === 'cloud' ? v : 'cloud'; });
  const [chromeState, setChromeState] = useState<ChromeAiState>('unsupported');
  const [freeKeys, setFreeKeys] = useState(() => ({ openrouter: ls(FREE_CLOUD.openrouter.storage) || '', groq: ls(FREE_CLOUD.groq.storage) || '' }));
  const [note, setNote] = useState('');
  const [ondeviceModel, setOndeviceModel] = useState(ONDEVICE_MODELS[0].id);
  const initPreset = (() => { const s = ls('gwt-agent-cloud-preset'); return s && (s === FREE || CLOUD_PRESETS[s]) ? s : FREE; })();
  const [cloudPreset, setCloudPreset] = useState(initPreset);
  const [cloudModel, setCloudModel] = useState(() => ls('gwt-agent-cloud-model') || CLOUD_PRESETS[initPreset]?.model || '');
  const [useProxy, setUseProxy] = useState(() => { const v = ls('gwt-agent-cloud-proxy'); return v == null ? !!CLOUD_PRESETS[initPreset]?.proxied : v === '1'; });
  const [apiKey, setApiKey] = useState(() => (typeof localStorage !== 'undefined' ? localStorage.getItem('gwt-agent-key') || '' : ''));
  const [provider, setProvider] = useState<AgentProvider | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [input, setInput] = useState('');
  const ondeviceRef = useRef<OnDeviceProvider | null>(null);

  const { turns, busy, pendingFile, pendingFiles, pendingInput, send, provideFile, cancelFile, provideFiles, cancelFiles, provideInput, cancelInput } = useAgentChat(provider);
  const [inputValue, setInputValue] = useState('');
  const [attached, setAttached] = useState<File[]>([]);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const submit = () => { if (input.trim()) { send(input, attached); setInput(''); setAttached([]); } };

  // E2E hook: a scripted provider injected by Playwright. Behind import.meta.env.DEV
  // so it is tree-shaken from production — a real user can never trigger it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const cfg = (window as unknown as { __E2E_AGENT__?: { steps: unknown[]; capable?: boolean } }).__E2E_AGENT__;
    if (!cfg) return;
    import('@/services/agent/e2e-provider').then(({ createScriptedProvider }) =>
      setProvider(createScriptedProvider(cfg.steps as never, { capable: cfg.capable })));
  }, []);

  const connectChrome = async (auto = false) => {
    setLoading(true); setProgress(0); setProgressText('');
    try {
      const p = await createChromeProvider(x => setProgress(x));
      // An automatic connect never replaces a provider that is already set.
      setProvider(prev => (auto && prev ? prev : p));
      setChromeState('available');
    } catch (e) {
      setProgressText(`${tr.builtinFailed}: ${(e as Error).message}`);
    } finally { setLoading(false); }
  };

  // Detect Chrome's built-in model; with no saved choice, make it the default.
  // When it's already on the device, connect straight away (no click, no download).
  useEffect(() => {
    let live = true;
    void chromeAiState().then(st => {
      if (!live) return;
      setChromeState(st);
      const usable = st === 'available' || st === 'downloadable' || st === 'downloading';
      if (usable && !ls('gwt-agent-source')) setSource('chrome');
    });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (source === 'chrome' && chromeState === 'available' && !provider && !loading) void connectChrome(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, chromeState]);

  const connectFree = () => {
    const list = (['openrouter', 'groq'] as const).filter(k => freeKeys[k].trim()).map(k => {
      const c = FREE_CLOUD[k];
      save(c.storage, freeKeys[k].trim());
      return { name: c.label, provider: createCloudProvider({ kind: 'openai', baseUrl: c.baseUrl, model: c.model, apiKey: freeKeys[k].trim() }) };
    });
    if (!list.length) { setProgressText(tr.needKey); return; }
    setNote('');
    setProvider(createFallbackProvider(list, (n, why) => setNote(why ? tr.switched(n, why) : '')));
    setProgressText('');
  };

  const loadOndevice = async () => {
    setLoading(true); setProgressText('');
    try {
      const p = await createOnDeviceProvider(ondeviceModel, (pr, text) => { setProgress(pr); setProgressText(text); });
      ondeviceRef.current = p;
      setProvider(p);
    } catch (e) {
      setProgressText('Load failed: ' + (e as Error).message);
    } finally { setLoading(false); }
  };

  const deleteModel = async () => {
    setLoading(true); setProgressText('');
    try {
      await ondeviceRef.current?.unload();
      ondeviceRef.current = null; setProvider(null);
      await deleteModelCache(ondeviceModel);
      setProgressText('Deleted the cached model — storage freed.');
    } catch (e) {
      setProgressText('Delete failed: ' + (e as Error).message);
    } finally { setLoading(false); }
  };

  const redownload = async () => {
    try { await ondeviceRef.current?.unload(); ondeviceRef.current = null; setProvider(null); await deleteModelCache(ondeviceModel); }
    catch { /* best-effort; fresh load follows */ }
    await loadOndevice();
  };

  const useCloud = () => {
    if (cloudPreset === FREE) { connectFree(); return; }
    if (!apiKey.trim()) { setProgressText('Enter an API key.'); return; }
    localStorage.setItem('gwt-agent-key', apiKey);
    const p = CLOUD_PRESETS[cloudPreset];
    setProvider(createCloudProvider({ kind: p.kind, baseUrl: p.baseUrl, model: cloudModel, apiKey, proxy: useProxy }));
    setProgressText('');
  };

  const loaded = provider !== null;
  const inputCls = 'border-2 border-border bg-muted px-2 py-1.5 text-sm';

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-black uppercase tracking-tight">{tr.h1}</h1>
        <p className="text-sm text-muted-foreground">{tr.intro}</p>
      </header>

      <div className="space-y-3 border-2 border-border bg-muted p-4">
        <div className="flex gap-1 text-sm">
          {(chromeState === 'unsupported' ? ['ondevice', 'cloud'] as const : ['chrome', 'ondevice', 'cloud'] as const).map(s => (
            <button key={s} onClick={() => { setSource(s); save('gwt-agent-source', s); setProvider(null); setProgressText(''); setNote(''); }} aria-pressed={source === s}
              className={`border-2 px-3 py-1 font-bold uppercase ${source === s ? 'border-border bg-accent text-accent-foreground' : 'border-border'}`}>
              {s === 'chrome' ? tr.builtin : s === 'ondevice' ? 'On-device' : 'Cloud (API key)'}
            </button>
          ))}
        </div>

        {source === 'chrome' ? (
          <div data-testid="chrome-ai-panel" className="space-y-2 text-sm">
            {chromeState === 'unavailable' ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">{tr.builtinFailed}. Use On-device or Cloud.</p>
            ) : loaded ? (
              <p className="text-xs text-muted-foreground">{tr.builtinReady}</p>
            ) : (
              <>
                {chromeState !== 'available' && <p className="text-xs text-muted-foreground">{tr.builtinDownload}</p>}
                <button onClick={() => void connectChrome()} disabled={loading} className="border-2 border-border bg-accent px-3 py-1.5 text-sm font-bold uppercase text-accent-foreground press-brutal disabled:opacity-50">
                  {loading ? 'Loading…' : tr.builtinUse}
                </button>
                {loading && progress > 0 && <span className="ml-2 font-mono text-xs text-muted-foreground">{Math.round(progress * 100)}%</span>}
              </>
            )}
            {progressText && <span className="font-mono text-xs text-red-600">{progressText}</span>}
          </div>
        ) : source === 'ondevice' ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select value={ondeviceModel} onChange={e => { setOndeviceModel(e.target.value); setProvider(null); }} className={inputCls}>
              {ONDEVICE_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <button onClick={loadOndevice} disabled={loading} className="border-2 border-border bg-accent px-3 py-1.5 text-sm font-bold uppercase text-accent-foreground press-brutal disabled:opacity-50">
              {loaded ? 'Reload' : loading ? 'Loading…' : 'Load model'}
            </button>
            <button onClick={redownload} disabled={loading} title="Delete cached weights and download fresh" className="border-2 border-border bg-muted px-3 py-1.5 text-sm font-bold uppercase press-brutal disabled:opacity-50">Redownload</button>
            <button onClick={deleteModel} disabled={loading} title="Delete the cached model to free storage" className="border-2 border-border bg-rose-200 px-3 py-1.5 text-sm font-bold uppercase text-black press-brutal disabled:opacity-50 dark:bg-rose-900/40 dark:text-white">Delete cache</button>
            {loading && <span className="font-mono text-xs text-muted-foreground">{Math.round(progress * 100)}% {progressText}</span>}
            {!loading && progressText && <span className="font-mono text-xs text-red-600">{progressText}</span>}
            {!hasWebGPU() && <span className="text-xs text-amber-700 dark:text-amber-400">Your browser has no WebGPU — use Cloud (API key), or the ⌘K search.</span>}
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {cloudPreset === FREE ? tr.freeNote : useProxy
                ? '⚠ This provider blocks direct browser calls, so the request is routed through GoodWebTools’ edge (your key + conversation are forwarded to the provider, never stored). On-device keeps everything fully private.'
                : '⚠ Cloud mode sends your conversation to the provider using your key (direct from your browser, no GoodWebTools server). On-device keeps everything private.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select data-testid="cloud-preset" value={cloudPreset} onChange={e => { const k = e.target.value; const pr = CLOUD_PRESETS[k]; setCloudPreset(k); setCloudModel(pr?.model ?? ''); setUseProxy(!!pr?.proxied); save('gwt-agent-cloud-preset', k); save('gwt-agent-cloud-model', pr?.model ?? ''); save('gwt-agent-cloud-proxy', pr?.proxied ? '1' : '0'); setProvider(null); setNote(''); }} className={inputCls}>
                <option value={FREE}>{tr.freeLabel}</option>
                {Object.entries(CLOUD_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              {cloudPreset !== FREE && (
                <>
                  <input value={cloudModel} onChange={e => { setCloudModel(e.target.value); save('gwt-agent-cloud-model', e.target.value); }} placeholder="model" className={`${inputCls} w-48`} />
                  <input value={apiKey} onChange={e => setApiKey(e.target.value)} type="password" placeholder="API key" className={`${inputCls} w-56`} />
                </>
              )}
              <button onClick={useCloud} className="border-2 border-border bg-accent px-3 py-1.5 text-sm font-bold uppercase text-accent-foreground press-brutal">Use</button>
            </div>
            {cloudPreset === FREE && (
              <div className="space-y-1.5">
                {(['openrouter', 'groq'] as const).map(k => (
                  <div key={k} className="flex flex-wrap items-center gap-2">
                    <input data-testid={`free-key-${k}`} value={freeKeys[k]} onChange={e => setFreeKeys(v => ({ ...v, [k]: e.target.value }))} type="password"
                      placeholder={k === 'openrouter' ? 'OpenRouter key' : tr.groqOptional} className={`${inputCls} w-72`} />
                    <a href={FREE_CLOUD[k].keyUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold underline">{tr.getKey} ({FREE_CLOUD[k].label})</a>
                  </div>
                ))}
              </div>
            )}
            {cloudPreset !== FREE && <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={useProxy} onChange={e => { setUseProxy(e.target.checked); save('gwt-agent-cloud-proxy', e.target.checked ? '1' : '0'); setProvider(null); }} className="h-3.5 w-3.5" />
              Route through GoodWebTools (needed for providers that block direct browser calls, e.g. OpenCode)
            </label>}
            {note && <p data-testid="agent-provider-note" className="text-xs text-muted-foreground">{note}</p>}
            {progressText && <span className="font-mono text-xs text-red-600">{progressText}</span>}
          </div>
        )}
      </div>

      {loaded && (
        <>
          <div data-testid="agent-messages" className="min-h-[200px] space-y-2 border-2 border-border bg-muted p-3">
            {turns.length === 0 && <p className="text-sm text-muted-foreground">{tr.hint}</p>}
            {turns.map((t, i) => (
              <div key={i} className={t.role === 'user' ? 'text-right' : ''}>
                <span className={`inline-block max-w-[90%] border-2 border-border px-3 py-2 text-left text-sm ${t.role === 'user' ? 'bg-background' : 'bg-accent/20'}`}>
                  <span className="whitespace-pre-wrap break-words font-mono">{t.text}</span>
                  {t.imgUrl && <img src={t.imgUrl} alt="" className="mt-2 max-h-64 max-w-full border-2 border-border bg-white object-contain" />}
                  {(t.blobUrl || t.imgUrl) && (
                    <a href={t.blobUrl || t.imgUrl} download={t.filename || 'download'} className="ml-2 inline-block border-2 border-border bg-accent px-2 py-0.5 text-xs font-bold uppercase text-accent-foreground">Download</a>
                  )}
                  {t.href && <a href={t.href} className="ml-2 inline-block border-2 border-border bg-accent px-2 py-0.5 text-xs font-bold uppercase text-accent-foreground">Open</a>}
                </span>
              </div>
            ))}
            {busy && !pendingFile && <p className="text-sm text-muted-foreground">thinking…</p>}
            {pendingFile && (
              <div className="border-2 border-dashed border-accent p-4 text-center">
                <p className="mb-2 text-sm font-bold">The agent needs a file: {pendingFile.label}</p>
                <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) provideFile(f); }} className="text-sm" />
                <button onClick={cancelFile} className="ml-2 border-2 border-border bg-muted px-2 py-0.5 text-xs font-bold uppercase press-brutal">Cancel</button>
              </div>
            )}
            {pendingFiles && (
              <div className="border-2 border-dashed border-accent p-4 text-center">
                <p className="mb-2 text-sm font-bold">The agent needs files: {pendingFiles.label}</p>
                <input type="file" multiple onChange={e => { const fs = Array.from(e.target.files ?? []); if (fs.length) provideFiles(fs); }} className="text-sm" />
                <button onClick={cancelFiles} className="ml-2 border-2 border-border bg-muted px-2 py-0.5 text-xs font-bold uppercase press-brutal">Cancel</button>
              </div>
            )}
            {pendingInput && (
              <div className="border-2 border-dashed border-accent p-4">
                <p className="mb-2 text-sm font-bold">{pendingInput.label}</p>
                <div className="flex gap-2">
                  <input autoFocus value={inputValue}
                    onChange={e => setInputValue(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && inputValue.trim()) { provideInput(inputValue.trim()); setInputValue(''); } }}
                    placeholder={pendingInput.label} className="flex-1 border-2 border-border bg-background px-2 py-1.5 text-sm outline-none" />
                  <button onClick={() => { if (inputValue.trim()) { provideInput(inputValue.trim()); setInputValue(''); } }} className="border-2 border-border bg-accent px-3 py-1.5 text-xs font-bold uppercase text-accent-foreground press-brutal">OK</button>
                  <button onClick={() => { cancelInput(); setInputValue(''); }} className="border-2 border-border bg-muted px-2 py-1.5 text-xs font-bold uppercase press-brutal">Cancel</button>
                </div>
              </div>
            )}
          </div>
          {attached.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {attached.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 border-2 border-border bg-muted px-2 py-0.5 text-xs">
                  📎 {f.name}
                  <button onClick={() => setAttached(a => a.filter((_, j) => j !== i))} aria-label="Remove" className="font-bold text-muted-foreground hover:text-foreground">×</button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input ref={attachInputRef} data-testid="agent-attach-input" type="file" multiple className="hidden"
              onChange={e => { const fs = Array.from(e.target.files ?? []); if (fs.length) setAttached(a => [...a, ...fs]); e.target.value = ''; }} />
            <button onClick={() => attachInputRef.current?.click()} aria-label="Attach a file" title="Attach a file"
              className="border-2 border-border bg-muted px-3 font-bold text-muted-foreground press-brutal">📎</button>
            <input data-testid="agent-input" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit(); }}
              placeholder="Tell the agent what you want…" className="flex-1 border-2 border-border bg-muted p-3 outline-none focus:shadow-brutal-sm" />
            <button data-testid="agent-send" onClick={submit} disabled={busy || !input.trim()} className="border-2 border-border bg-accent px-4 font-bold uppercase text-accent-foreground press-brutal disabled:opacity-50">Send</button>
          </div>
        </>
      )}
    </div>
  );
}
