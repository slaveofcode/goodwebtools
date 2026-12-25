import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import SignaturePadLib from 'signature_pad';
import {
  ArrowUpRight, Bold, Check, Copy, Eraser, Highlighter, Image as ImageIcon, Italic, Minus, MousePointer2, Pencil,
  PenLine, Redo2, Square, Trash2, Type, Undo2, X, ZoomIn, ZoomOut, type LucideIcon,
} from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { Modal } from '@/components/ui/Modal';
import { ResultActions } from '@/components/ui/ResultActions';
import { PdfPreview } from '@/components/ui/PdfPreview';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { normalizePdf } from '@/tools/pdf/mupdf.client';
import { isPasswordError, loadEditablePdf } from '@/tools/pdf/page-view.lib';
import { contentBounds } from '@/tools/pdf/pdf-crop.lib';
import {
  applyEdits, BASELINE, canEncode, createHistory, CSS_FONT, cssFontOf, duplicateItem, fitBox, handleAt, HIGHLIGHT_OPACITY, historyReducer,
  itemPath, LINE_HEIGHT, moveItem, resizeItem, strokeToItem, textBoxSize,
  type EditImage, type EditItem, type FontFamily, type Handle, type History, type HistoryAction, type Point, type TextItem,
} from '@/tools/pdf/pdf-edit.lib';
import { localizePath, type Lang } from '@/i18n/config';

type Tool = 'select' | 'text' | 'rect' | 'line' | 'arrow' | 'highlight' | 'draw' | 'check' | 'cross' | 'whiteout';

interface Strings {
  intro: string; drop: string; dropSub: string; note: string; noteLink: string; password: string; passwordLink: string;
  tools: Record<Tool, string>; image: string; signature: string; toolbar: string; hints: Partial<Record<Tool, string>>;
  undo: string; redo: string; zoomIn: string; zoomOut: string; del: string; duplicate: string; page: (n: number, total: number) => string;
  thumb: (n: number) => string; items: (n: number) => string; color: string; size: string; thickness: string; font: string; bold: string; italic: string; fill: string;
  textLabel: string; pictureText: string; save: string; saving: string; failed: string; badImage: string; clear: string; result: string; nothing: string;
  sigTitle: string; sigHint: string; sigClear: string; sigUse: string; stage: string; kinds: Record<EditItem['kind'], string>; loading: string; keys: string;
}

const TR: Record<Lang, Strings> = {
  en: {
    intro: 'Add text, pictures, your signature, shapes, highlights and marks to the pages of a PDF, then save it. The original text stays selectable. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a PDF here or click to browse', dropSub: 'Edited on your device',
    note: 'This tool adds things on top of the page. It can’t change text that is already there. White-out only covers: the text underneath stays in the file and can still be copied. To really remove it, use',
    noteLink: 'Redact PDF',
    password: 'This PDF is protected with a password or has editing locked. Remove the protection first with', passwordLink: 'Unlock PDF',
    tools: { select: 'Select', text: 'Text', rect: 'Rectangle', line: 'Line', arrow: 'Arrow', highlight: 'Highlight', draw: 'Draw', check: 'Check mark', cross: 'Cross mark', whiteout: 'White-out' },
    image: 'Image', signature: 'Signature', toolbar: 'Tools',
    hints: {
      select: 'Tap an item to select it, drag to move it. Tap selected text again to change it.', text: 'Tap where the text should go.',
      rect: 'Drag on the page to draw a rectangle.', line: 'Drag on the page to draw a line.', arrow: 'Drag from the start to the point of the arrow.',
      highlight: 'Drag over the words to highlight.', draw: 'Draw on the page with your finger or mouse.', check: 'Tap where the check mark should go.',
      cross: 'Tap where the cross should go.', whiteout: 'Drag over the part to cover. This only covers it.',
    },
    undo: 'Undo', redo: 'Redo', zoomIn: 'Zoom in', zoomOut: 'Zoom out', del: 'Delete', duplicate: 'Duplicate',
    page: (n, total) => `Page ${n} of ${total}`, thumb: n => `Page ${n}`, items: n => `${n} added`,
    color: 'Colour', size: 'Text size', thickness: 'Thickness', font: 'Font', bold: 'Bold', italic: 'Italic', fill: 'Filled',
    textLabel: 'Text on the page', pictureText: 'This text has characters the built-in PDF fonts can’t draw, so it is saved as a picture (it can’t be selected in the PDF).',
    save: 'Save PDF', saving: 'Saving…', failed: 'Could not edit this PDF.', badImage: 'That picture could not be opened.', clear: 'Start over', result: 'Edited PDF', nothing: 'Add something to a page first.',
    sigTitle: 'Draw your signature', sigHint: 'Sign in the box. You can also use Image to add a photo or PNG of your signature.', sigClear: 'Clear', sigUse: 'Add to page',
    stage: 'PDF page. With a tool chosen, press Enter to add the item in the middle.', loading: 'Opening the PDF…',
    kinds: { text: 'Text', image: 'Image', rect: 'Rectangle', line: 'Line', arrow: 'Arrow', draw: 'Drawing', highlight: 'Highlight', check: 'Check mark', cross: 'Cross mark', whiteout: 'White-out' },
    keys: 'Keyboard: arrows move, Delete removes, Ctrl+Z undoes, Ctrl+D duplicates.',
  },
  id: {
    intro: 'Tambahkan teks, gambar, tanda tangan, bentuk, stabilo, dan tanda ke halaman PDF, lalu simpan. Teks aslinya tetap bisa dipilih. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan PDF di sini atau klik untuk memilih', dropSub: 'Diedit di perangkat Anda',
    note: 'Tool ini menambahkan sesuatu di atas halaman. Teks yang sudah ada tidak bisa diubah. Penutup putih hanya menutupi: teks di bawahnya tetap ada di berkas dan masih bisa disalin. Untuk benar-benar menghapusnya, gunakan',
    noteLink: 'Redaksi PDF',
    password: 'PDF ini dilindungi kata sandi atau dikunci dari pengeditan. Hapus dulu perlindungannya dengan', passwordLink: 'Buka Kunci PDF',
    tools: { select: 'Pilih', text: 'Teks', rect: 'Kotak', line: 'Garis', arrow: 'Panah', highlight: 'Stabilo', draw: 'Coret', check: 'Tanda centang', cross: 'Tanda silang', whiteout: 'Penutup putih' },
    image: 'Gambar', signature: 'Tanda tangan', toolbar: 'Peralatan edit',
    hints: {
      select: 'Ketuk item untuk memilihnya, geser untuk memindahkannya. Ketuk lagi teks yang terpilih untuk mengubahnya.', text: 'Ketuk tempat teks akan diletakkan.',
      rect: 'Geser di halaman untuk menggambar kotak.', line: 'Geser di halaman untuk menggambar garis.', arrow: 'Geser dari pangkal ke ujung panah.',
      highlight: 'Geser di atas kata yang ingin distabilo.', draw: 'Coret di halaman dengan jari atau mouse.', check: 'Ketuk tempat tanda centang diletakkan.',
      cross: 'Ketuk tempat tanda silang diletakkan.', whiteout: 'Geser di atas bagian yang ingin ditutupi. Ini hanya menutupi.',
    },
    undo: 'Urungkan', redo: 'Ulangi', zoomIn: 'Perbesar', zoomOut: 'Perkecil', del: 'Hapus', duplicate: 'Gandakan',
    page: (n, total) => `Halaman ${n} dari ${total}`, thumb: n => `Halaman ${n}`, items: n => `${n} ditambahkan`,
    color: 'Warna', size: 'Ukuran teks', thickness: 'Ketebalan', font: 'Font', bold: 'Tebal', italic: 'Miring', fill: 'Diisi',
    textLabel: 'Teks di halaman', pictureText: 'Teks ini berisi karakter yang tidak dimiliki font bawaan PDF, jadi disimpan sebagai gambar (tidak bisa dipilih di PDF).',
    save: 'Simpan PDF', saving: 'Menyimpan…', failed: 'PDF ini tidak bisa diedit.', badImage: 'Gambar itu tidak bisa dibuka.', clear: 'Mulai lagi', result: 'PDF hasil edit', nothing: 'Tambahkan sesuatu ke halaman dulu.',
    sigTitle: 'Gambar tanda tangan Anda', sigHint: 'Tanda tangani di kotak ini. Anda juga bisa memakai Gambar untuk menambahkan foto atau PNG tanda tangan.', sigClear: 'Bersihkan', sigUse: 'Tambahkan ke halaman',
    stage: 'Halaman PDF. Setelah memilih peralatan, tekan Enter untuk menambahkan item di tengah.', loading: 'Membuka PDF…',
    kinds: { text: 'Teks', image: 'Gambar', rect: 'Kotak', line: 'Garis', arrow: 'Panah', draw: 'Coretan', highlight: 'Stabilo', check: 'Tanda centang', cross: 'Tanda silang', whiteout: 'Penutup putih' },
    keys: 'Keyboard: tombol panah memindahkan, Delete menghapus, Ctrl+Z mengurungkan, Ctrl+D menggandakan.',
  },
};

const TOOL_ICON: Record<Tool, LucideIcon> = {
  select: MousePointer2, text: Type, rect: Square, line: Minus, arrow: ArrowUpRight, highlight: Highlighter, draw: Pencil, check: Check, cross: X, whiteout: Eraser,
};
const TOOLS = Object.keys(TOOL_ICON) as Tool[];
/** Tools that stay on, since you usually add several in a row. */
const STICKY: Tool[] = ['highlight', 'draw', 'check', 'cross'];
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4];
const FONTS: Record<FontFamily, string> = { helvetica: 'Helvetica / Arial', times: 'Times', courier: 'Courier' };

interface PageInfo { width: number; height: number; thumb: string }
interface Style { color: string; highlight: string; stroke: number; size: number; font: FontFamily; bold: boolean; italic: boolean; fill: boolean }
const DEFAULT_STYLE: Style = { color: '#111827', highlight: '#ffe600', stroke: 2, size: 14, font: 'helvetica', bold: false, italic: false, fill: false };

type Drag =
  | { mode: 'move'; id: number; start: EditItem; at: Point; moved: boolean; wasSelected: boolean }
  | { mode: 'resize'; id: number; start: EditItem; handle: Handle; grab: Point }
  | { mode: 'create'; tool: Tool; points: Point[] };

let measureCtx: CanvasRenderingContext2D | null = null;
function withTextSize(t: TextItem): TextItem {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  const ctx = measureCtx!;
  ctx.font = cssFontOf(t);
  return { ...t, ...textBoxSize(t, line => ctx.measureText(line).width) };
}

const toBytes = async (canvas: HTMLCanvasElement, mime: string) => {
  const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, mime, 0.92));
  if (!blob) throw new Error('encode failed');
  return { blob, bytes: new Uint8Array(await blob.arrayBuffer()) };
};

/** Decode any picture the browser can open (applies the photo's rotation) into PNG or JPEG. */
async function readPicture(file: Blob) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const { blob, bytes } = await toBytes(canvas, mime);
  return { url: URL.createObjectURL(blob), bytes, mime, width: canvas.width, height: canvas.height };
}

/** A sharp transparent picture of a text item, for scripts the PDF fonts don't have. */
async function pictureOfText(t: TextItem): Promise<EditImage> {
  const k = 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(t.w * k); canvas.height = Math.ceil(t.h * k);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(k, k);
  ctx.font = cssFontOf(t);
  ctx.fillStyle = t.color;
  t.text.split('\n').forEach((line, i) => ctx.fillText(line, 0, t.size * (BASELINE[t.font] + i * LINE_HEIGHT)));
  return { bytes: (await toBytes(canvas, 'image/png')).bytes, mime: 'image/png' };
}

export default function PdfEdit({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [current, setCurrent] = useState(0);
  const [pageUrl, setPageUrl] = useState('');
  const [history, dispatch] = useReducer(historyReducer as (h: History<EditItem[]>, a: HistoryAction<EditItem[]>) => History<EditItem[]>, [], createHistory<EditItem[]>);
  const items = history.present;
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [style, setStyle] = useState<Style>(DEFAULT_STYLE);
  const [draft, setDraft] = useState<EditItem | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(0);
  const [signing, setSigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Blob | null>(null);

  const rendererRef = useRef<PdfRenderer | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null);
  const imagesRef = useRef(new Map<string, EditImage & { url: string }>());
  const nextId = useRef(1);
  const jobRef = useRef(0); // bumped when a file is opened or closed, so late renders are dropped
  const viewRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const pictureInput = useRef<HTMLInputElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const padCanvas = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);

  const size = pages[current];
  const sel = items.find(i => i.id === selected && i.page === current) ?? null;
  const stageWidth = Math.max(1, Math.min(fitWidth, 900) * zoom);
  const scale = size ? stageWidth / size.width : 1; // CSS pixels per point

  useEffect(() => { setResult(null); }, [items]);

  const reset = () => {
    jobRef.current++;
    rendererRef.current?.destroy();
    rendererRef.current = null; bytesRef.current = null;
    pages.forEach(p => p.thumb && URL.revokeObjectURL(p.thumb));
    imagesRef.current.forEach(i => URL.revokeObjectURL(i.url));
    imagesRef.current.clear();
    setFile(null); setPages([]); setCurrent(0); setPageUrl(''); setSelected(null); setEditing(null); setTool('select'); setDraft(null);
    setZoom(1); setError(''); setLocked(false); setResult(null); setOpening(false);
    dispatch({ type: 'reset', value: [] });
  };
  useEffect(() => () => { jobRef.current++; rendererRef.current?.destroy(); }, []);

  const onDrop = async (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    reset();
    const job = jobRef.current;
    setFile(f); setOpening(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const renderer = await openPdfRenderer(bytes.slice());
      if (job !== jobRef.current) { renderer.destroy(); return; }
      rendererRef.current = renderer;
      // Check now that the file can be saved, not after the work is done.
      bytesRef.current = bytes;
      await loadEditablePdf(bytes, async () => (bytesRef.current = await normalizePdf(f)));
      const info: PageInfo[] = [];
      for (let i = 1; i <= renderer.pageCount; i++) info.push({ ...(await renderer.pageSize(i)), thumb: '' });
      if (job !== jobRef.current) return;
      setPages(info); setOpening(false);
      for (let i = 0; i < info.length; i++) {
        const { blob } = await renderer.renderPage(i + 1, Math.min(0.3, 120 / info[i].width));
        if (job !== jobRef.current) return;
        const thumb = URL.createObjectURL(blob);
        setPages(p => p.map((x, k) => (k === i ? { ...x, thumb } : x)));
      }
    } catch (e) {
      if (job !== jobRef.current) return;
      setOpening(false); setPages([]); setFile(null);
      if (isPasswordError(e)) setLocked(true);
      else setError(e instanceof Error ? e.message : t.failed);
    }
  };

  // Fit the page to the space there is.
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pages.length]);

  // Render the page sharp enough for the zoom level.
  const renderScale = size && fitWidth ? Math.min(Math.ceil(scale * Math.min(window.devicePixelRatio || 1, 2) * 2) / 2, 4000 / Math.max(size.width, size.height)) : 0;
  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !renderScale) return;
    let live = true, url = '';
    r.renderPage(current + 1, renderScale).then(({ blob }) => {
      if (!live) return;
      url = URL.createObjectURL(blob);
      setPageUrl(url);
    }).catch(() => { /* closed meanwhile */ });
    return () => { live = false; if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); };
  }, [current, renderScale]);

  // Stop the page from scrolling while an item is dragged or drawn with a finger.
  // React's touch listeners are passive, so this one is attached by hand.
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const hasPages = pages.length > 0;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (e: TouchEvent) => {
      if (e.touches.length === 1 && (toolRef.current !== 'select' || (e.target as Element).closest('[data-item],[data-handle]'))) e.preventDefault();
    };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, [hasPages]);

  const replace = useCallback((item: EditItem) => items.map(i => (i.id === item.id ? item : i)), [items]);

  /** Change the style of the selected item (part of one undo step until commit) and of the next ones. */
  const restyle = (patch: Partial<Style>, commit = false) => {
    setStyle(s => {
      if (sel?.kind === 'highlight' && patch.color) return { ...s, highlight: patch.color };
      return { ...s, ...patch };
    });
    if (!sel) return;
    let next = { ...sel } as EditItem;
    for (const [k, v] of Object.entries(patch)) if (k in next) (next as unknown as Record<string, unknown>)[k] = v;
    if (next.kind === 'text') next = withTextSize(next);
    dispatch({ type: 'preview', value: replace(next) });
    if (commit) dispatch({ type: 'commit' });
  };
  const commit = () => dispatch({ type: 'commit' });

  const add = (item: EditItem) => {
    dispatch({ type: 'set', value: [...items, item] });
    setSelected(item.id);
  };

  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * size.width) / r.width, ((e.clientY - r.top) * size.height) / r.height];
  };

  const make = (kind: Tool, points: Point[]): EditItem | null => {
    const base = { id: nextId.current, page: current };
    const first = points[0], last = points[points.length - 1];
    const small = Math.hypot(last[0] - first[0], last[1] - first[1]) < 4;
    const { color, stroke } = style;
    switch (kind) {
      case 'check': case 'cross': return { ...base, kind, x: last[0] - 9, y: last[1] - 9, w: 18, h: 18, color, stroke };
      case 'draw': return { ...base, kind, ...strokeToItem(points), color, stroke };
      case 'line': case 'arrow': return { ...base, kind, ...strokeToItem([first, small ? [first[0] + 100, first[1]] : last]), color, stroke };
      case 'rect': case 'highlight': case 'whiteout': {
        const box = strokeToItem([first, small ? [first[0] + 100, first[1] + (kind === 'rect' ? 60 : 16)] : last]);
        const { x, y, w, h } = box;
        if (kind === 'rect') return { ...base, kind, x, y, w, h, color, stroke, fill: style.fill };
        return kind === 'highlight' ? { ...base, kind, x, y, w, h, color: style.highlight } : { ...base, kind, x, y, w, h };
      }
      default: return null;
    }
  };

  const finish = (kind: Tool, points: Point[]) => {
    if (kind === 'text') {
      const item = withTextSize({ id: nextId.current++, page: current, kind: 'text', x: points[0][0], y: points[0][1] - style.size / 2, w: 0, h: 0, text: '', font: style.font, size: style.size, bold: style.bold, italic: style.italic, color: style.color });
      dispatch({ type: 'preview', value: [...items, item] });
      setSelected(item.id); setEditing(item.id); setTool('select');
      return;
    }
    const item = make(kind, points);
    if (!item) return;
    nextId.current++;
    add(item);
    if (!STICKY.includes(kind)) setTool('select');
  };

  const endEditing = () => {
    if (editing === null) return;
    const item = items.find(i => i.id === editing);
    if (item?.kind === 'text' && !item.text.trim()) {
      // An empty new text leaves no undo step; emptying an old one deletes it.
      if (history.base?.some(i => i.id === editing)) { dispatch({ type: 'preview', value: items.filter(i => i.id !== editing) }); commit(); }
      else dispatch({ type: 'cancel' });
      setSelected(null);
    } else commit();
    setEditing(null);
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !e.isPrimary || !size) return;
    if (editing !== null) endEditing();
    const at = pointOf(e);
    const target = e.target as Element;
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle') as Handle | null;
    if (handle && sel) {
      dragRef.current = { mode: 'resize', id: sel.id, start: sel, handle, grab: [at[0] - handleAt(sel, handle)[0], at[1] - handleAt(sel, handle)[1]] };
    } else if (tool !== 'select') {
      dragRef.current = { mode: 'create', tool, points: [at] };
      if (tool !== 'text') setDraft(null);
    } else {
      const id = Number(target.closest('[data-item]')?.getAttribute('data-item'));
      const item = items.find(i => i.id === id);
      if (!item) { setSelected(null); return; }
      dragRef.current = { mode: 'move', id, start: item, at, moved: false, wasSelected: selected === id };
      setSelected(id);
    }
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !e.isPrimary) return;
    const at = pointOf(e);
    if (d.mode === 'create') {
      if (d.tool === 'text') return;
      d.points.push(at);
      setDraft(make(d.tool, d.points));
    } else if (d.mode === 'resize') {
      let item = resizeItem(d.start, d.handle, at[0] - d.grab[0], at[1] - d.grab[1]);
      if (item.kind === 'text') {
        const { x, y, w, h } = item;
        item = withTextSize(item);
        // The measured box can differ a hair from the scaled one: keep the fixed corner fixed.
        item = { ...item, x: d.handle.endsWith('w') ? x + w - item.w : x, y: d.handle.startsWith('n') ? y + h - item.h : y };
      }
      dispatch({ type: 'preview', value: replace(item) });
    } else {
      const dx = at[0] - d.at[0], dy = at[1] - d.at[1];
      if (!d.moved && Math.hypot(dx, dy) * scale < 4) return;
      d.moved = true;
      dispatch({ type: 'preview', value: replace(moveItem(d.start, dx, dy, size.width, size.height)) });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !e.isPrimary) return;
    dragRef.current = null;
    if (d.mode === 'create') {
      setDraft(null);
      if (e.type !== 'pointercancel') finish(d.tool, d.points);
    } else if (d.mode === 'move' && !d.moved) {
      if (d.wasSelected && d.start.kind === 'text' && e.type !== 'pointercancel') setEditing(d.id);
    } else commit();
  };

  useEffect(() => {
    if (editing === null) return;
    const el = textRef.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  const remove = () => {
    if (!sel) return;
    dispatch({ type: 'set', value: items.filter(i => i.id !== sel.id) });
    setSelected(null);
  };
  const duplicate = () => { if (sel) add(duplicateItem(sel, nextId.current++)); };

  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (signing || !hasPages || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    const step = e.shiftKey ? 10 : 1;
    const arrow = ({ arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] } as Record<string, Point>)[key];
    if (mod && key === 'z') dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
    else if (mod && key === 'y') dispatch({ type: 'redo' });
    else if (mod && key === 'd' && sel) duplicate();
    else if (mod) return;
    else if (key === 'escape') { setSelected(null); setTool('select'); return; }
    else if ((key === 'delete' || key === 'backspace') && sel) remove();
    else if (arrow && sel) dispatch({ type: 'set', value: replace(moveItem(sel, arrow[0], arrow[1], size.width, size.height)) });
    else if (key === 'enter' && (el as Element) === svgRef.current && tool !== 'select') finish(tool, [[size.width / 2, size.height / 2]]);
    else if (key === 'enter' && sel?.kind === 'text' && svgRef.current?.contains(el)) setEditing(sel.id);
    else return;
    e.preventDefault();
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const addPicture = async (blob: Blob, maxW?: number) => {
    setError('');
    try {
      const pic = await readPicture(blob);
      const key = `img${nextId.current}`;
      imagesRef.current.set(key, pic);
      const box = fitBox(pic.width * 0.75, pic.height * 0.75, maxW ? maxW * 2 : size.width, size.height);
      add({ id: nextId.current++, page: current, kind: 'image', image: key, ...box, x: (size.width - box.w) / 2 });
      setTool('select');
    } catch { setError(t.badImage); }
  };

  // Signature pad
  useEffect(() => {
    const canvas = padCanvas.current;
    if (!signing || !canvas) return;
    const k = Math.max(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.offsetWidth * k; canvas.height = canvas.offsetHeight * k;
    canvas.getContext('2d')?.scale(k, k);
    const pad = new SignaturePadLib(canvas, { penColor: '#111827' });
    padRef.current = pad;
    return () => pad.off();
  }, [signing]);
  const closeSigning = useCallback(() => setSigning(false), []);
  const addSignature = async () => {
    const src = padCanvas.current;
    if (!src || !padRef.current || padRef.current.isEmpty()) return;
    const px = src.getContext('2d')!.getImageData(0, 0, src.width, src.height);
    const b = contentBounds(px.data, px.width, px.height);
    if (!b) return;
    const cut = document.createElement('canvas');
    cut.width = b.x1 - b.x0 + 1; cut.height = b.y1 - b.y0 + 1;
    cut.getContext('2d')!.drawImage(src, -b.x0, -b.y0);
    const { blob } = await toBytes(cut, 'image/png');
    setSigning(false);
    await addPicture(blob, 160);
  };

  const save = async () => {
    if (!file || !bytesRef.current) return;
    if (editing !== null) endEditing();
    setBusy(true); setError('');
    try {
      const images = new Map<string, EditImage>(imagesRef.current);
      for (const it of items) if (it.kind === 'text' && it.text && !canEncode(it.text)) images.set(`text:${it.id}`, await pictureOfText(it));
      const doc = await loadEditablePdf(bytesRef.current, () => normalizePdf(file));
      const out = await applyEdits(doc, items, images);
      setResult(new Blob([out as BlobPart], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setBusy(false);
    }
  };

  const goPage = (i: number) => { if (editing !== null) endEditing(); setSelected(null); setCurrent(i); };
  const setZoomStep = (dir: 1 | -1) => setZoom(z => ZOOMS[Math.min(Math.max(ZOOMS.indexOf(z) + dir, 0), ZOOMS.length - 1)]);

  const drawItem = (item: EditItem) => {
    if (item.kind === 'image') return <image href={imagesRef.current.get(item.image)?.url} x={item.x} y={item.y} width={item.w} height={item.h} preserveAspectRatio="none" />;
    if (item.kind === 'text') {
      if (item.id === editing) return null;
      return (
        <text fontFamily={CSS_FONT[item.font]} fontSize={item.size} fontWeight={item.bold ? 700 : 400} fontStyle={item.italic ? 'italic' : 'normal'} fill={item.color} style={{ whiteSpace: 'pre' }}>
          {item.text.split('\n').map((line, i) => <tspan key={i} x={item.x} y={item.y + item.size * (BASELINE[item.font] + i * LINE_HEIGHT)}>{line}</tspan>)}
        </text>
      );
    }
    const d = itemPath(item);
    if (item.kind === 'whiteout') return <path d={d} fill="#fff" />;
    if (item.kind === 'highlight') return <path d={d} fill={item.color} fillOpacity={HIGHLIGHT_OPACITY} style={{ mixBlendMode: 'multiply' }} />;
    return <path d={d} fill={item.kind === 'rect' && item.fill ? item.color : 'none'} stroke={item.color} strokeWidth={item.stroke} strokeLinecap="round" strokeLinejoin="round" />;
  };

  /** The part that reacts to a tap — at least finger-friendly, also for thin lines. */
  const hitArea = (item: EditItem) => {
    if (item.kind === 'line' || item.kind === 'arrow' || item.kind === 'draw') return <path d={itemPath(item)} fill="none" stroke="transparent" strokeWidth={Math.max(item.stroke, 18 / scale)} strokeLinecap="round" />;
    const pad = 3 / scale;
    return <rect x={item.x - pad} y={item.y - pad} width={item.w + 2 * pad} height={item.h + 2 * pad} fill="transparent" />;
  };

  const out = 5 / scale; // corner handles sit just outside the box, so a small item can still be grabbed
  const handles: [Handle, number, number][] = !sel || editing !== null ? []
    : sel.kind === 'line' || sel.kind === 'arrow'
      ? (['p0', 'p1'] as const).map(h => [h, ...handleAt(sel, h)])
      : (['nw', 'ne', 'sw', 'se'] as const).map(h => {
        const [x, y] = handleAt(sel, h);
        return [h, x + (h.endsWith('w') ? -out : out), y + (h.startsWith('n') ? -out : out)];
      });
  const handleProps = (h: Handle) => ({ 'data-handle': h, style: { touchAction: 'none', cursor: h === 'ne' || h === 'sw' ? 'nesw-resize' : h.startsWith('p') ? 'move' : 'nwse-resize' } });

  const editItem = items.find(i => i.id === editing && i.kind === 'text') as TextItem | undefined;
  const mine = items.filter(i => i.page === current);
  const showText = sel ? sel.kind === 'text' : tool === 'text';
  const showStroke = sel ? 'stroke' in sel : ['rect', 'line', 'arrow', 'draw', 'check', 'cross'].includes(tool);
  const showFill = sel ? sel.kind === 'rect' : tool === 'rect';
  const highlighting = sel ? sel.kind === 'highlight' : tool === 'highlight';
  const showColor = showText || showStroke || highlighting;
  const colorValue = sel && 'color' in sel ? sel.color : highlighting ? style.highlight : style.color;
  const shown: Style = { ...style, ...(sel ? (sel as unknown as Partial<Style>) : {}) };
  const setColor = (color: string) => (!sel && highlighting ? setStyle(s => ({ ...s, highlight: color })) : restyle({ color }));

  const toolBtn = 'flex min-h-10 items-center gap-1.5 border-2 px-2 py-1.5 text-xs font-bold';
  const iconBtn = 'inline-flex h-10 w-10 items-center justify-center border-2 border-border bg-muted disabled:opacity-40';
  const baseName = file ? file.name.replace(/\.pdf$/i, '') : 'document';

  return (
    <div className="space-y-4">
      {!hasPages && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      <p data-testid="edit-note" className="border-2 border-border bg-yellow-200 p-3 text-sm text-black">
        {t.note} <a className="font-bold underline" href={localizePath('/tools/pdf-redact', lang)}>{t.noteLink}</a>.
      </p>

      {!hasPages && !opening && (
        <Dropzone onDrop={onDrop} accept="application/pdf,.pdf" multiple={false}>
          <div className="space-y-1">
            <p className="text-lg font-bold">{t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}
      {opening && <p className="animate-pulse text-sm text-muted-foreground">{t.loading}</p>}
      {locked && <Alert variant="error">{t.password} <a className="font-bold underline" href={localizePath('/tools/pdf-unlock', lang)}>{t.passwordLink}</a>.</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {file && hasPages && size && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-bold">{file.name}</p>
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>

          {pages.length > 1 && (
            <div data-testid="thumbs" className="flex gap-2 overflow-x-auto p-0.5 pb-2">
              {pages.map((p, i) => {
                const count = items.filter(it => it.page === i).length;
                return (
                  <button key={i} type="button" onClick={() => goPage(i)} aria-label={count ? `${t.thumb(i + 1)}, ${t.items(count)}` : t.thumb(i + 1)} aria-pressed={i === current}
                    className={`relative h-20 shrink-0 border-2 bg-white ${i === current ? 'border-accent outline outline-2 outline-accent' : 'border-border'}`} style={{ width: (76 * p.width) / p.height + 4 }}>
                    {p.thumb && <img src={p.thumb} alt="" className="h-full w-full" />}
                    <span className="absolute bottom-0 left-0 bg-background/90 px-1 text-[10px] font-bold">{i + 1}{count ? ` · +${count}` : ''}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div role="toolbar" aria-label={t.toolbar} className="flex flex-wrap gap-1.5">
            {TOOLS.map(k => {
              const Icon = TOOL_ICON[k];
              return (
                <button key={k} type="button" aria-pressed={tool === k} onClick={() => { if (editing !== null) endEditing(); setTool(k); if (k !== 'select') setSelected(null); }}
                  className={`${toolBtn} border-border ${tool === k ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>
                  <Icon className="h-4 w-4" />{t.tools[k]}
                </button>
              );
            })}
            <button type="button" className={`${toolBtn} border-border bg-muted`} onClick={() => pictureInput.current?.click()}><ImageIcon className="h-4 w-4" />{t.image}</button>
            <button type="button" className={`${toolBtn} border-border bg-muted`} onClick={() => setSigning(true)}><PenLine className="h-4 w-4" />{t.signature}</button>
            <input ref={pictureInput} type="file" accept="image/*" aria-label={t.image} className="hidden" data-testid="picture-input"
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPicture(f); }} />
          </div>
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            <button type="button" className={iconBtn} aria-label={t.undo} title={t.undo} disabled={!history.past.length} onClick={() => { dispatch({ type: 'undo' }); setSelected(null); }}><Undo2 className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={t.redo} title={t.redo} disabled={!history.future.length} onClick={() => { dispatch({ type: 'redo' }); setSelected(null); }}><Redo2 className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={t.zoomOut} title={t.zoomOut} disabled={zoom === ZOOMS[0]} onClick={() => setZoomStep(-1)}><ZoomOut className="h-4 w-4" /></button>
            <span data-testid="zoom" className="w-12 text-center text-xs font-bold">{Math.round(zoom * 100)}%</span>
            <button type="button" className={iconBtn} aria-label={t.zoomIn} title={t.zoomIn} disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => setZoomStep(1)}><ZoomIn className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={t.duplicate} title={t.duplicate} disabled={!sel} onClick={duplicate}><Copy className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={t.del} title={t.del} disabled={!sel} onClick={remove}><Trash2 className="h-4 w-4" /></button>
          </div>

          {/* preventDefault keeps the focus in the text being typed while its style is changed */}
          {/* always there with a fixed least height, so the page doesn't jump under the finger */}
          {showColor ? (
            <div data-testid="style-bar" className="flex min-h-[8.75rem] flex-wrap content-start items-center gap-3 border-2 sm:min-h-[3.25rem] border-border bg-muted p-2 text-xs font-bold" onMouseDown={e => { if ((e.target as Element).closest('button')) e.preventDefault(); }}>
              <label className="flex items-center gap-2">{t.color}
                <input type="color" value={colorValue} onChange={e => setColor(e.target.value)} onBlur={() => editing === null && commit()} className="h-8 w-10 border-2 border-border bg-background" />
              </label>
              {showText && (
                <>
                  <label className="flex items-center gap-2">{t.font}
                    <select value={shown.font} onChange={e => restyle({ font: e.target.value as FontFamily }, editing === null)} className="border-2 border-border bg-background px-1 py-1 font-normal">
                      {(Object.keys(FONTS) as FontFamily[]).map(f => <option key={f} value={f}>{FONTS[f]}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2">{t.size}
                    <input type="number" min={4} max={300} value={Math.round(shown.size)} onChange={e => { const v = Number(e.target.value); if (v >= 1 && v <= 300) restyle({ size: v }); }} onBlur={() => editing === null && commit()}
                      className="w-16 border-2 border-border bg-background px-1 py-1 font-normal" />
                  </label>
                  <button type="button" aria-label={t.bold} aria-pressed={shown.bold} onClick={() => restyle({ bold: !shown.bold }, editing === null)} className={`h-8 w-8 border-2 border-border p-1.5 ${shown.bold ? 'bg-accent text-accent-foreground' : 'bg-background'}`}><Bold className="h-4 w-4" /></button>
                  <button type="button" aria-label={t.italic} aria-pressed={shown.italic} onClick={() => restyle({ italic: !shown.italic }, editing === null)} className={`h-8 w-8 border-2 border-border p-1.5 ${shown.italic ? 'bg-accent text-accent-foreground' : 'bg-background'}`}><Italic className="h-4 w-4" /></button>
                </>
              )}
              {showStroke && (
                <label className="flex items-center gap-2">{t.thickness}
                  <input type="range" min={0.5} max={20} step={0.5} value={shown.stroke} onChange={e => restyle({ stroke: Number(e.target.value) })} onPointerUp={commit} onBlur={commit} className="w-28 accent-accent" />
                </label>
              )}
              {showFill && (
                <label className="flex items-center gap-2"><input type="checkbox" checked={shown.fill} onChange={e => restyle({ fill: e.target.checked }, true)} />{t.fill}</label>
              )}
              <span className="font-normal text-muted-foreground">{t.hints[sel ? 'select' : tool]}</span>
            </div>
          ) : (
            <p className="min-h-[8.75rem] border-2 border-border bg-muted p-2 text-xs text-muted-foreground sm:min-h-[3.25rem]">{t.hints[tool]}</p>
          )}
          {sel?.kind === 'text' && !canEncode(sel.text) && <p className="text-xs text-muted-foreground">{t.pictureText}</p>}

          <div ref={viewRef} className="max-h-[80vh] overflow-auto border-2 border-border bg-neutral-300 dark:bg-neutral-700">
            <div data-testid="edit-stage" className="relative mx-auto bg-white" style={{ width: stageWidth, height: (stageWidth * size.height) / size.width }}>
              <svg
                ref={svgRef}
                viewBox={`0 0 ${size.width} ${size.height}`}
                role="group"
                aria-label={`${t.page(current + 1, pages.length)}. ${t.stage}`}
                tabIndex={0}
                className={`absolute inset-0 h-full w-full select-none ${tool === 'select' ? '' : 'cursor-crosshair touch-none'}`}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
              >
                {pageUrl && <image data-testid="page-image" href={pageUrl} x={0} y={0} width={size.width} height={size.height} preserveAspectRatio="none" />}
                {/* finger-sized corner targets, below the items so they never cover a small one */}
                {handles.filter(([h]) => !h.startsWith('p')).map(([h, x, y]) => <circle key={h} {...handleProps(h)} cx={x} cy={y} r={18 / scale} fill="transparent" />)}
                {mine.map(item => (
                  <g key={item.id} data-item={item.id} data-kind={item.kind} tabIndex={0} role="button" aria-label={item.kind === 'text' ? `${t.kinds.text}: ${item.text}` : t.kinds[item.kind]}
                    className={tool === 'select' ? 'cursor-move' : ''} style={{ touchAction: 'none', outline: 'none' }} onFocus={() => { if (tool === 'select' && !dragRef.current) setSelected(item.id); }}>
                    {drawItem(item)}
                    {hitArea(item)}
                  </g>
                ))}
                {draft && <g pointerEvents="none">{drawItem(draft)}</g>}
                {sel && editing === null && (
                  <g>
                    <rect x={sel.x - 2 / scale} y={sel.y - 2 / scale} width={sel.w + 4 / scale} height={sel.h + 4 / scale} fill="none" stroke="#2563eb" strokeWidth={1.5 / scale} strokeDasharray={`${4 / scale}`} pointerEvents="none" />
                    {handles.map(([h, x, y]) => (
                      <g key={h} {...handleProps(h)}>
                        {h.startsWith('p') && <circle cx={x} cy={y} r={14 / scale} fill="transparent" />}
                        <circle cx={x} cy={y} r={6 / scale} fill="#fff" stroke="#2563eb" strokeWidth={2 / scale} />
                      </g>
                    ))}
                  </g>
                )}
              </svg>
              {editItem && (
                <textarea
                  ref={textRef}
                  aria-label={t.textLabel}
                  value={editItem.text}
                  onChange={e => dispatch({ type: 'preview', value: replace(withTextSize({ ...editItem, text: e.target.value })) })}
                  onBlur={e => { if (!(e.relatedTarget as Element | null)?.closest('[data-testid="style-bar"]')) endEditing(); }}
                  onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); endEditing(); } }}
                  spellCheck={false}
                  wrap="off"
                  className="absolute resize-none overflow-hidden border-0 bg-blue-100/60 p-0 outline outline-2 outline-blue-600"
                  style={{
                    left: editItem.x * scale, top: editItem.y * scale, width: (editItem.w + editItem.size) * scale, height: editItem.h * scale,
                    fontFamily: CSS_FONT[editItem.font], fontSize: editItem.size * scale, lineHeight: LINE_HEIGHT, color: editItem.color,
                    fontWeight: editItem.bold ? 700 : 400, fontStyle: editItem.italic ? 'italic' : 'normal', whiteSpace: 'pre',
                  }}
                />
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t.page(current + 1, pages.length)}<span className="hidden sm:inline"> · {t.keys}</span></p>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void save()} disabled={busy || items.length === 0}>{busy ? t.saving : t.save}</Button>
            {items.length === 0 && <span className="text-xs text-muted-foreground">{t.nothing}</span>}
          </div>
          {result && (
            <div className="space-y-2">
              <PdfPreview source={result} label={t.result} />
              <ResultActions blob={result} filename={`${baseName}-edited.pdf`} />
            </div>
          )}
        </div>
      )}

      {signing && (
        <Modal title={t.sigTitle} onClose={closeSigning}>
          <div className="space-y-3">
            <canvas ref={padCanvas} data-testid="signature-pad" className="h-40 w-full touch-none border-2 border-border bg-white" />
            <p className="text-xs text-muted-foreground">{t.sigHint}</p>
            <div className="flex gap-2">
              <Button onClick={() => void addSignature()}>{t.sigUse}</Button>
              <Button variant="ghost" onClick={() => padRef.current?.clear()}>{t.sigClear}</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
