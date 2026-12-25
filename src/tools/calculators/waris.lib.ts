/**
 * Islamic inheritance (faraid / ilmu waris) for the common heirs, following the
 * Sunni majority as taught in the Syafi'i school (Matn ar-Rahbiyyah):
 *
 *  - ashabul furudh: the fixed shares 1/2, 1/4, 1/8, 2/3, 1/3, 1/6 (an-Nisa' 4:11, 12, 176);
 *  - 'asabah: bin nafsi (son, son's son, father, grandfather, brothers), bil ghair
 *    (daughters with sons, sisters with brothers — 2:1) and ma'al ghair (sisters with
 *    daughters, Bukhari 6736);
 *  - hajb hirman (blocking), 'aul when the shares exceed the estate, radd when they fall
 *    short (never to a spouse while another heir takes a share);
 *  - al-'Umariyyatain, al-Musytarakah (Syafi'i: full siblings share the maternal siblings'
 *    1/3), the grandfather with siblings after Zayd ibn Thabit (muqasamah, 1/3, 1/6,
 *    mu'addah) and al-Akdariyyah.
 *
 * Where the Kompilasi Hukum Islam (KHI, Indonesia) differs we keep the classical rule:
 *  - KHI Pasal 177 gives the father 1/3 when there is no child; SEMA 2/1994 reads it as
 *    the classical "residue" (asabah), which is what we do.
 *  - KHI Pasal 185 adds ahli waris pengganti (e.g. a daughter's children standing in for
 *    her); not modelled — such cases belong in court.
 *  - KHI Pasal 182 can let sisters be blocked only by children/father; we follow the
 *    classical hajb (son's son blocks too).
 *  - A spouse who is the only heir: classical Syafi'i sent the rest to Baitul Mal; later
 *    Syafi'i scholars and Indonesian court practice give it to the spouse by radd. We do
 *    the latter and say so.
 *  - Wasiat wajibah for adopted children/parents (KHI Pasal 209) is not modelled.
 *
 * An estimate for learning, not a fatwa. Pure.
 */

export interface Heirs {
  husband: number; wives: number; sons: number; daughters: number; father: number; mother: number;
  grandfather: number; grandmotherMaternal: number; grandmotherPaternal: number;
  sonsSons: number; sonsDaughters: number;
  fullBrothers: number; fullSisters: number; paternalBrothers: number; paternalSisters: number;
  maternalBrothers: number; maternalSisters: number;
}
export type HeirKey = keyof Heirs;

/** Display order (and the order of the blocked list). */
export const HEIR_ORDER: HeirKey[] = [
  'husband', 'wives', 'sons', 'daughters', 'sonsSons', 'sonsDaughters', 'father', 'mother', 'grandfather',
  'grandmotherMaternal', 'grandmotherPaternal', 'fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters',
  'maternalBrothers', 'maternalSisters',
];
/** Heirs that can only be one person. */
export const SINGLE: HeirKey[] = ['husband', 'father', 'mother', 'grandfather', 'grandmotherMaternal', 'grandmotherPaternal'];

// --- fractions -------------------------------------------------------------------------
export type Frac = [number, number];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const mk = (n: number, d = 1): Frac => { const g = gcd(n, d) || 1; return d < 0 ? [-n / g, -d / g] : [n / g, d / g]; };
export const frac = {
  mk,
  add: (a: Frac, b: Frac) => mk(a[0] * b[1] + b[0] * a[1], a[1] * b[1]),
  sub: (a: Frac, b: Frac) => mk(a[0] * b[1] - b[0] * a[1], a[1] * b[1]),
  mul: (a: Frac, b: Frac) => mk(a[0] * b[0], a[1] * b[1]),
  div: (a: Frac, b: Frac) => mk(a[0] * b[1], a[1] * b[0]),
  cmp: (a: Frac, b: Frac) => a[0] * b[1] - b[0] * a[1],
  num: (a: Frac) => a[0] / a[1],
  str: (a: Frac) => `${a[0]}/${a[1]}`,
};
const { add, sub, mul, div, cmp } = frac;
const ZERO: Frac = [0, 1];
const ONE: Frac = [1, 1];
const sum = (fs: Frac[]) => fs.reduce(add, ZERO);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

// --- result types ----------------------------------------------------------------------
export interface Text { en: string; id: string }
export interface Share {
  heir: HeirKey; count: number;
  /** Share of the distributable estate, after 'aul / radd. */
  fraction: Frac;
  /** The rule's share before 'aul / radd, e.g. "1/8", "1/6 + sisa", "sisa". */
  basis: string;
  amount: number; perPerson: number; note: Text;
}
export interface Blocked { heir: HeirKey; count: number; by: Text }
export type WarisError = 'bothSpouses' | 'noHeirs' | 'debtsExceed';
export interface WarisInput { estate: number; debts: number; funeral: number; wasiat: number; heirs: Heirs }
export type WarisResult = { ok: false; error: WarisError } | {
  ok: true; net: number; wasiat: number; wasiatCapped: boolean; distributable: number;
  shares: Share[]; blocked: Blocked[];
  /** Asal masalah raised by 'aul, e.g. 24 → 27. */
  aul: { from: number; to: number } | null;
  radd: boolean; special: Text | null;
};

const T = (en: string, id: string): Text => ({ en, id });
const NAME: Record<HeirKey, Text> = {
  husband: T('husband', 'suami'), wives: T('wife', 'istri'), sons: T('son', 'anak laki-laki'), daughters: T('daughter', 'anak perempuan'),
  sonsSons: T('son’s son', 'cucu laki-laki (dari anak laki-laki)'), sonsDaughters: T('son’s daughter', 'cucu perempuan (dari anak laki-laki)'),
  father: T('father', 'ayah'), mother: T('mother', 'ibu'), grandfather: T('paternal grandfather', 'kakek (dari ayah)'),
  grandmotherMaternal: T('maternal grandmother', 'nenek (dari ibu)'), grandmotherPaternal: T('paternal grandmother', 'nenek (dari ayah)'),
  fullBrothers: T('full brother', 'saudara laki-laki kandung'), fullSisters: T('full sister', 'saudara perempuan kandung'),
  paternalBrothers: T('paternal half-brother', 'saudara laki-laki seayah'), paternalSisters: T('paternal half-sister', 'saudara perempuan seayah'),
  maternalBrothers: T('maternal half-brother', 'saudara laki-laki seibu'), maternalSisters: T('maternal half-sister', 'saudara perempuan seibu'),
};
export const heirName = (k: HeirKey, lang: 'en' | 'id') => NAME[k][lang];

interface Part { heir: HeirKey; fard: Frac | null; asabah?: boolean; basis: string; note: Text }

const clampInt = (v: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));

export function calcWaris(input: WarisInput): WarisResult {
  const h = {} as Heirs;
  for (const k of HEIR_ORDER) h[k] = clampInt(input.heirs[k], SINGLE.includes(k) ? 1 : k === 'wives' ? 4 : 99);
  if (h.husband && h.wives) return { ok: false, error: 'bothSpouses' };
  if (HEIR_ORDER.every(k => !h[k])) return { ok: false, error: 'noHeirs' };

  const estate = Math.max(0, Number(input.estate) || 0);
  const net = estate - Math.max(0, Number(input.funeral) || 0) - Math.max(0, Number(input.debts) || 0);
  if (net < 0) return { ok: false, error: 'debtsExceed' };
  const wantWasiat = Math.max(0, Number(input.wasiat) || 0);
  const wasiat = Math.min(wantWasiat, net / 3);
  const distributable = net - wasiat;

  const blocked: Blocked[] = [];
  const blockedSet = new Set<HeirKey>();
  const block = (k: HeirKey, by: Text) => { if (h[k] && !blockedSet.has(k)) { blockedSet.add(k); blocked.push({ heir: k, count: h[k], by }); } };
  const live = (k: HeirKey) => h[k] > 0 && !blockedSet.has(k);

  const maleDesc = h.sons + h.sonsSons > 0;
  const femaleDesc = h.daughters + h.sonsDaughters > 0;
  const desc = maleDesc || femaleDesc;
  const siblingCount = h.fullBrothers + h.fullSisters + h.paternalBrothers + h.paternalSisters + h.maternalBrothers + h.maternalSisters;
  const by = (k: HeirKey) => T(`blocked by the ${NAME[k].en}`, `terhalang (mahjub) oleh ${NAME[k].id}`);

  // --- hajb hirman ---
  if (h.father) block('grandfather', by('father'));
  if (h.mother) { block('grandmotherMaternal', by('mother')); block('grandmotherPaternal', by('mother')); }
  if (h.father) block('grandmotherPaternal', by('father'));
  if (h.sons) { block('sonsSons', by('sons')); block('sonsDaughters', by('sons')); }
  if (h.daughters >= 2 && !h.sonsSons) block('sonsDaughters', T('blocked: two or more daughters already take the full 2/3', 'terhalang: dua anak perempuan atau lebih sudah mengambil 2/3'));
  for (const k of ['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters', 'maternalBrothers', 'maternalSisters'] as HeirKey[]) {
    if (h.sons) block(k, by('sons'));
    else if (h.sonsSons) block(k, by('sonsSons'));
    else if (h.father) block(k, by('father'));
  }
  for (const k of ['maternalBrothers', 'maternalSisters'] as HeirKey[]) {
    if (h.daughters) block(k, by('daughters'));
    else if (h.sonsDaughters) block(k, by('sonsDaughters'));
    else if (h.grandfather) block(k, by('grandfather'));
  }
  const gf = live('grandfather');
  const zayd = gf && (live('fullBrothers') || live('fullSisters') || live('paternalBrothers') || live('paternalSisters'));
  if (!zayd) {
    const fsMaalGhair = live('fullSisters') && !h.fullBrothers && femaleDesc;
    for (const k of ['paternalBrothers', 'paternalSisters'] as HeirKey[]) {
      if (live('fullBrothers')) block(k, by('fullBrothers'));
      else if (fsMaalGhair) block(k, T('blocked by the full sister, who takes the rest with the daughter (‘asabah ma’al ghair)', 'terhalang oleh saudara perempuan kandung yang menjadi ‘asabah ma’al ghair bersama anak perempuan'));
    }
    if (live('fullSisters') && h.fullSisters >= 2 && !h.paternalBrothers) block('paternalSisters', T('blocked: two or more full sisters already take the full 2/3', 'terhalang: dua saudara perempuan kandung atau lebih sudah mengambil 2/3'));
  }

  const parts: Part[] = [];
  const fard = (heir: HeirKey, f: Frac, note: Text, basis = frac.str(f)) => parts.push({ heir, fard: f, basis, note });
  const asabah = (heir: HeirKey, note: Text, basis = 'sisa') => parts.push({ heir, fard: null, asabah: true, basis, note });
  const childNote = desc ? T('because the deceased left children or a son’s children', 'karena pewaris meninggalkan anak atau cucu dari anak laki-laki') : T('because the deceased left no children', 'karena pewaris tidak meninggalkan anak');

  // --- spouses ---
  if (h.husband) fard('husband', desc ? mk(1, 4) : mk(1, 2), T(`${desc ? '1/4' : '1/2'} ${childNote.en} (an-Nisa’ 4:12)`, `${desc ? '1/4' : '1/2'} ${childNote.id} (an-Nisa’ 4:12)`));
  if (h.wives) fard('wives', desc ? mk(1, 8) : mk(1, 4), T(`${desc ? '1/8' : '1/4'} ${childNote.en}${h.wives > 1 ? ', shared equally by the wives' : ''} (4:12)`, `${desc ? '1/8' : '1/4'} ${childNote.id}${h.wives > 1 ? ', dibagi rata antar istri' : ''} (4:12)`));
  const spouseShare: Frac = h.husband ? (desc ? mk(1, 4) : mk(1, 2)) : h.wives ? (desc ? mk(1, 8) : mk(1, 4)) : ZERO;

  // --- children ---
  if (h.sons) {
    asabah('sons', T('‘asabah: takes what is left; a son gets twice a daughter (4:11)', '‘asabah: mengambil sisa; anak laki-laki mendapat dua kali bagian anak perempuan (4:11)'));
    if (h.daughters) asabah('daughters', T('‘asabah bil ghair with her brother: half a son’s share (4:11)', '‘asabah bil ghair bersama saudara laki-lakinya: separuh bagian anak laki-laki (4:11)'), 'sisa (2:1)');
  } else if (h.daughters) {
    fard('daughters', h.daughters === 1 ? mk(1, 2) : mk(2, 3), h.daughters === 1
      ? T('1/2: an only daughter with no son (4:11)', '1/2: anak perempuan tunggal tanpa anak laki-laki (4:11)')
      : T('2/3 shared: two or more daughters with no son (4:11)', '2/3 dibagi rata: dua anak perempuan atau lebih tanpa anak laki-laki (4:11)'));
  }
  if (live('sonsSons')) {
    asabah('sonsSons', T('‘asabah: the son’s son takes what is left when there is no son', '‘asabah: cucu laki-laki mengambil sisa bila tidak ada anak laki-laki'));
    if (live('sonsDaughters')) asabah('sonsDaughters', T('‘asabah bil ghair with the son’s son (2:1)', '‘asabah bil ghair bersama cucu laki-laki (2:1)'), 'sisa (2:1)');
  } else if (live('sonsDaughters')) {
    if (h.daughters === 1) fard('sonsDaughters', mk(1, 6), T('1/6 to complete 2/3 with the one daughter (takmilah, Bukhari 6736)', '1/6 sebagai penyempurna 2/3 bersama satu anak perempuan (takmilah, HR Bukhari 6736)'));
    else fard('sonsDaughters', h.sonsDaughters === 1 ? mk(1, 2) : mk(2, 3), T(`${h.sonsDaughters === 1 ? '1/2' : '2/3'}: in place of daughters, as there are none`, `${h.sonsDaughters === 1 ? '1/2' : '2/3'}: menggantikan anak perempuan karena tidak ada`));
  }

  // --- parents and grandparents ---
  const umariyyah = !!h.father && !!h.mother && (h.husband || h.wives) > 0 && !desc && siblingCount < 2;
  if (h.mother) {
    if (desc || siblingCount >= 2) fard('mother', mk(1, 6), desc ? T('1/6 because the deceased left children (4:11)', '1/6 karena pewaris meninggalkan anak (4:11)') : T('1/6 because the deceased left two or more siblings, even if they are blocked (4:11)', '1/6 karena pewaris meninggalkan dua saudara atau lebih, walaupun mereka terhalang (4:11)'));
    else if (umariyyah) fard('mother', div(sub(ONE, spouseShare), mk(3)), T('1/3 of what is left after the spouse (al-‘Umariyyatain, ruling of ‘Umar)', '1/3 dari sisa setelah bagian suami/istri (al-‘Umariyyatain, ketetapan ‘Umar)'), '1/3 sisa');
    else fard('mother', mk(1, 3), T('1/3: no children and fewer than two siblings (4:11)', '1/3: tidak ada anak dan saudara kurang dari dua (4:11)'));
  }
  const fatherLike = (k: 'father' | 'grandfather') => {
    const who = k === 'father' ? T('', '') : T(' (in the father’s place)', ' (menggantikan ayah)');
    if (maleDesc) fard(k, mk(1, 6), T(`1/6 because the deceased left a son or son’s son${who.en} (4:11)`, `1/6 karena pewaris meninggalkan anak/cucu laki-laki${who.id} (4:11)`));
    else if (femaleDesc) parts.push({ heir: k, fard: mk(1, 6), asabah: true, basis: '1/6 + sisa', note: T(`1/6 plus whatever is left, as there are only daughters${who.en}`, `1/6 ditambah sisa, karena hanya ada anak perempuan${who.id}`) });
    else asabah(k, T(`‘asabah: takes what is left after the fixed shares${who.en}`, `‘asabah: mengambil sisa setelah bagian tetap${who.id}`));
  };
  if (h.father) fatherLike('father');
  else if (gf && !zayd) fatherLike('grandfather');

  const gms = (['grandmotherMaternal', 'grandmotherPaternal'] as HeirKey[]).filter(live);
  for (const k of gms) fard(k, mk(1, 6 * gms.length), gms.length > 1 ? T('1/6 shared by the two grandmothers', '1/6 dibagi berdua dengan nenek yang lain') : T('1/6 for a grandmother when there is no mother', '1/6 untuk nenek bila tidak ada ibu'), gms.length > 1 ? '1/6 ÷ 2' : '1/6');

  // --- maternal siblings ---
  const mat = (['maternalBrothers', 'maternalSisters'] as HeirKey[]).filter(live);
  const matHeads = mat.reduce((a, k) => a + h[k], 0);
  const matTotal = matHeads === 1 ? mk(1, 6) : mk(1, 3);
  for (const k of mat) fard(k, mul(matTotal, mk(h[k], matHeads)), matHeads === 1
    ? T('1/6: one maternal sibling, no children and no father or grandfather (4:12)', '1/6: satu saudara seibu, tanpa anak dan tanpa ayah/kakek (4:12)')
    : T('1/3 shared equally by all maternal siblings, men and women alike (4:12)', '1/3 dibagi rata antar semua saudara seibu, laki-laki dan perempuan sama (4:12)'), matHeads === 1 ? '1/6' : '1/3 ÷ ' + matHeads);

  // --- full / paternal siblings (without the grandfather) ---
  if (!zayd) {
    if (live('fullBrothers')) {
      asabah('fullBrothers', T('‘asabah: takes what is left when there is no son, son’s son or father', '‘asabah: mengambil sisa bila tidak ada anak/cucu laki-laki atau ayah'));
      if (live('fullSisters')) asabah('fullSisters', T('‘asabah bil ghair with her full brother (2:1, 4:176)', '‘asabah bil ghair bersama saudara laki-laki kandung (2:1, 4:176)'), 'sisa (2:1)');
    } else if (live('fullSisters')) {
      if (femaleDesc) asabah('fullSisters', T('‘asabah ma’al ghair: with a daughter, the sister takes what is left (Bukhari 6736)', '‘asabah ma’al ghair: bersama anak perempuan, saudari mengambil sisa (HR Bukhari 6736)'));
      else fard('fullSisters', h.fullSisters === 1 ? mk(1, 2) : mk(2, 3), T(`${h.fullSisters === 1 ? '1/2: one full sister' : '2/3 shared: two or more full sisters'} with no children or father (4:176)`, `${h.fullSisters === 1 ? '1/2: satu saudara perempuan kandung' : '2/3 dibagi rata: dua saudara perempuan kandung atau lebih'} tanpa anak dan ayah (4:176)`));
    }
    if (live('paternalBrothers')) {
      asabah('paternalBrothers', T('‘asabah: takes what is left when there is no closer male heir', '‘asabah: mengambil sisa bila tidak ada ahli waris laki-laki yang lebih dekat'));
      if (live('paternalSisters')) asabah('paternalSisters', T('‘asabah bil ghair with her paternal brother (2:1)', '‘asabah bil ghair bersama saudara laki-laki seayah (2:1)'), 'sisa (2:1)');
    } else if (live('paternalSisters')) {
      if (femaleDesc && !live('fullSisters')) asabah('paternalSisters', T('‘asabah ma’al ghair with the daughter', '‘asabah ma’al ghair bersama anak perempuan'));
      else if (h.fullSisters === 1) fard('paternalSisters', mk(1, 6), T('1/6 to complete 2/3 with the one full sister (takmilah)', '1/6 sebagai penyempurna 2/3 bersama satu saudara perempuan kandung (takmilah)'));
      else fard('paternalSisters', h.paternalSisters === 1 ? mk(1, 2) : mk(2, 3), T(`${h.paternalSisters === 1 ? '1/2' : '2/3'}: in place of full sisters, as there are none (4:176)`, `${h.paternalSisters === 1 ? '1/2' : '2/3'}: menggantikan saudara perempuan kandung karena tidak ada (4:176)`));
    }
  }

  // --- settle: fixed shares, then the grandfather with siblings, then 'aul / residue / radd ---
  const fards = parts.filter(p => p.fard);
  let S = sum(fards.map(p => p.fard!));
  const final = new Map<HeirKey, Frac>();
  let aul: { from: number; to: number } | null = null;
  let radd = false;
  let special: Text | null = null;
  const base = () => fards.reduce((a, p) => lcm(a, p.fard![1]), 1);

  if (zayd) {
    const sisterKey: HeirKey | null = live('fullSisters') ? 'fullSisters' : live('paternalSisters') ? 'paternalSisters' : null;
    const akdariyyah = h.husband && h.mother && sisterKey && h[sisterKey] === 1 && !h.fullBrothers && !h.paternalBrothers
      && !(sisterKey === 'fullSisters' && h.paternalSisters) && !desc && !h.wives;
    if (akdariyyah) {
      special = T('al-Akdariyyah: the sister is given 1/2 and the grandfather 1/6, the case rises to 9, then their 4 parts are shared 2:1 (Zayd) — 27 parts in all',
        'al-Akdariyyah: saudari diberi 1/2 dan kakek 1/6, masalah ‘aul menjadi 9, lalu 4 bagian mereka dibagi 2:1 (Zayd) — seluruhnya 27 bagian');
      const out: [HeirKey, Frac, string, Text][] = [
        ['husband', mk(9, 27), '1/2', parts.find(p => p.heir === 'husband')!.note],
        ['mother', mk(6, 27), '1/3', T('1/3: no children and fewer than two siblings (4:11)', '1/3: tidak ada anak dan saudara kurang dari dua (4:11)')],
        ['grandfather', mk(8, 27), '1/6 → 2:1', T('1/6, then shares with the sister 2:1 (al-Akdariyyah)', '1/6, lalu berbagi dengan saudari 2:1 (al-Akdariyyah)')],
        [sisterKey, mk(4, 27), '1/2 → 2:1', T('1/2, then shares with the grandfather 1:2 (al-Akdariyyah)', '1/2, lalu berbagi dengan kakek 1:2 (al-Akdariyyah)')],
      ];
      return finish(out.map(([heir, f, basis, note]) => ({ heir, fraction: f, basis, note })), { from: 6, to: 9 }, false, special);
    }
    const R = sub(ONE, S);
    const fb = live('fullBrothers') ? h.fullBrothers : 0, fs = live('fullSisters') ? h.fullSisters : 0;
    const pb = live('paternalBrothers') ? h.paternalBrothers : 0, ps = live('paternalSisters') ? h.paternalSisters : 0;
    const units = 2 + 2 * (fb + pb) + fs + ps;
    const options: [Frac, Text][] = [
      [mul(R, mk(2, units)), T('shares with the siblings as one more brother (muqasamah, Zayd)', 'berbagi dengan saudara seperti seorang saudara laki-laki (muqasamah, Zayd)')],
      [div(R, mk(3)), T(S[0] ? 'takes 1/3 of what is left after the fixed shares, which is more than sharing (Zayd)' : 'takes 1/3 of the estate, which is more than sharing (Zayd)', S[0] ? 'mengambil 1/3 sisa setelah bagian tetap, karena lebih besar daripada berbagi (Zayd)' : 'mengambil 1/3 harta, karena lebih besar daripada berbagi (Zayd)')],
    ];
    if (S[0]) options.push([mk(1, 6), T('takes 1/6 of the estate, the most he can get here (Zayd)', 'mengambil 1/6 harta, bagian terbesar baginya di sini (Zayd)')]);
    let best = options[0];
    for (const o of options) if (cmp(o[0], best[0]) > 0) best = o;
    const g = best[0];
    const sib = cmp(R, g) > 0 ? sub(R, g) : ZERO;
    const gfBasis = best === options[0] ? 'muqasamah' : best === options[1] ? (S[0] ? '1/3 sisa' : '1/3') : '1/6';
    parts.push({ heir: 'grandfather', fard: g, basis: gfBasis, note: T(`Paternal grandfather with siblings: ${best[1].en}`, `Kakek bersama saudara: ${best[1].id}`) });
    const sibParts: [HeirKey, Frac][] = [];
    const split = (total: Frac, keys: HeirKey[]) => {
      const w = keys.reduce((a, k) => a + h[k] * (k.endsWith('Brothers') ? 2 : 1), 0);
      for (const k of keys) if (h[k]) sibParts.push([k, mul(total, mk(h[k] * (k.endsWith('Brothers') ? 2 : 1), w))]);
    };
    const muaddah = T('counted against the grandfather, then gives way to the full sibling (mu’addah, Zayd)', 'dihitung untuk mengurangi bagian kakek, lalu bagiannya kembali ke saudara kandung (mu’addah, Zayd)');
    if (fb) {
      split(sib, ['fullBrothers', 'fullSisters'].filter(k => live(k as HeirKey)) as HeirKey[]);
      if (pb) block('paternalBrothers', muaddah);
      if (ps) block('paternalSisters', muaddah);
    } else if (fs && (pb || ps)) {
      const cap = fs === 1 ? mk(1, 2) : mk(2, 3);
      const fsGet = cmp(sib, cap) > 0 ? cap : sib;
      sibParts.push(['fullSisters', fsGet]);
      const rest = sub(sib, fsGet);
      if (rest[0] > 0) split(rest, ['paternalBrothers', 'paternalSisters'].filter(k => live(k as HeirKey)) as HeirKey[]);
      else { if (pb) block('paternalBrothers', muaddah); if (ps) block('paternalSisters', muaddah); }
    } else {
      split(sib, (['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters'] as HeirKey[]).filter(live));
    }
    for (const [k, f] of sibParts) parts.push({ heir: k, fard: f, basis: 'muqasamah', note: T('shares what is left with the grandfather, a man twice a woman (Zayd)', 'berbagi sisa bersama kakek, laki-laki dua kali perempuan (Zayd)') });
    if (!sibParts.length) for (const k of (['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters'] as HeirKey[]).filter(live)) block(k, T('nothing is left after the grandfather’s 1/6', 'tidak ada sisa setelah 1/6 untuk kakek'));
    const all = parts.filter(p => p.fard && !blockedSet.has(p.heir));
    S = sum(all.map(p => p.fard!));
    if (cmp(S, ONE) > 0) {
      const b = all.filter(p => p.basis !== 'muqasamah').reduce((a, p) => lcm(a, p.fard![1]), 1);
      aul = { from: b, to: frac.mul(S, mk(b))[0] };
      for (const p of all) final.set(p.heir, div(p.fard!, S));
    } else for (const p of all) final.set(p.heir, p.fard!);
  } else if (cmp(S, ONE) > 0) {
    const b = base();
    aul = { from: b, to: mul(S, mk(b))[0] };
    for (const p of fards) final.set(p.heir, div(p.fard!, S));
  } else {
    for (const p of fards) final.set(p.heir, p.fard!);
    let residue = sub(ONE, S);
    // al-Musytarakah: nothing left for the full siblings, who share the maternal siblings' 1/3.
    const musy = residue[0] === 0 && h.husband && (h.mother || gms.length) && matHeads >= 2 && live('fullBrothers');
    if (musy) {
      special = T('al-Musytarakah (al-Himariyyah): nothing is left for the full siblings, so they share the maternal siblings’ 1/3 equally, as they have the same mother (Syafi’i)',
        'al-Musytarakah (al-Himariyyah): tidak ada sisa untuk saudara kandung, maka mereka ikut berbagi 1/3 bagian saudara seibu secara rata karena seibu (mazhab Syafi’i)');
      const keys = [...mat, ...(['fullBrothers', 'fullSisters'] as HeirKey[]).filter(live)];
      const heads = keys.reduce((a, k) => a + h[k], 0);
      for (const k of keys) final.set(k, mul(mk(1, 3), mk(h[k], heads)));
      for (const p of parts) if (p.heir === 'fullBrothers' || p.heir === 'fullSisters') { p.basis = '1/3 ÷ ' + heads; p.note = T('shares the 1/3 of the maternal siblings equally (al-Musytarakah)', 'ikut berbagi rata 1/3 bagian saudara seibu (al-Musytarakah)'); }
      for (const k of mat) { const p = parts.find(q => q.heir === k)!; p.basis = '1/3 ÷ ' + heads; }
    } else {
      // The first 'asabah group in order of closeness takes the residue.
      const groups: HeirKey[][] = [['sons', 'daughters'], ['sonsSons', 'sonsDaughters'], ['father'], ['grandfather'], ['fullBrothers', 'fullSisters'], ['fullSisters'], ['paternalBrothers', 'paternalSisters'], ['paternalSisters']];
      const asabahHeirs = new Set(parts.filter(p => p.asabah).map(p => p.heir));
      const group = groups.map(g => g.filter(k => asabahHeirs.has(k))).find(g => g.length);
      if (group && residue[0] > 0) {
        const w = group.reduce((a, k) => a + h[k] * (/^(sons|sonsSons|father|grandfather|fullBrothers|paternalBrothers)$/.test(k) ? 2 : 1), 0);
        for (const k of group) {
          const part = mul(residue, mk(h[k] * (/^(sons|sonsSons|father|grandfather|fullBrothers|paternalBrothers)$/.test(k) ? 2 : 1), w));
          final.set(k, add(final.get(k) ?? ZERO, part));
        }
        residue = ZERO;
      }
      if (residue[0] > 0) {
        const nonSpouse = fards.filter(p => p.heir !== 'husband' && p.heir !== 'wives');
        radd = true;
        if (nonSpouse.length) {
          const ns = sum(nonSpouse.map(p => p.fard!));
          for (const p of nonSpouse) final.set(p.heir, add(p.fard!, mul(residue, div(p.fard!, ns))));
        } else {
          for (const p of fards) final.set(p.heir, add(p.fard!, mul(residue, div(p.fard!, S))));
          special = T('Only the spouse inherits, so the rest also goes to the spouse by radd (later Syafi’i scholars and Indonesian court practice; the early view sent it to the Baitul Mal).',
            'Hanya suami/istri yang mewarisi, maka sisa juga diberikan kepadanya secara radd (pendapat ulama Syafi’iyah muta’akhkhirin dan praktik pengadilan di Indonesia; pendapat awal menyerahkannya ke Baitul Mal).');
        }
      }
    }
  }
  for (const p of parts) if (p.asabah && !final.has(p.heir)) block(p.heir, T('nothing is left after the fixed shares', 'tidak ada sisa setelah bagian tetap'));

  const out = HEIR_ORDER.filter(k => final.has(k) && !blockedSet.has(k)).map(k => {
    const p = parts.find(q => q.heir === k)!;
    return { heir: k, fraction: final.get(k)!, basis: p.basis, note: p.note };
  });
  return finish(out, aul, radd, special);

  function finish(list: { heir: HeirKey; fraction: Frac; basis: string; note: Text }[], aulV: typeof aul, raddV: boolean, specialV: Text | null): WarisResult {
    const shares: Share[] = list.map(s => {
      const amount = distributable * frac.num(s.fraction);
      return { ...s, count: h[s.heir], amount, perPerson: amount / (h[s.heir] || 1) };
    });
    const order = (k: HeirKey) => HEIR_ORDER.indexOf(k);
    return {
      ok: true, net, wasiat, wasiatCapped: wantWasiat > wasiat + 1e-9, distributable,
      shares: shares.sort((a, b) => order(a.heir) - order(b.heir)),
      blocked: blocked.filter(b => !shares.some(s => s.heir === b.heir)).sort((a, b) => order(a.heir) - order(b.heir)),
      aul: aulV, radd: raddV, special: specialV,
    };
  }
}
