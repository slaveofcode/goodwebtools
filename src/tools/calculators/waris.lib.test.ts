import { describe, it, expect } from 'vitest';
import { calcWaris, frac, type Heirs } from './waris.lib';

/**
 * Textbook faraid cases. Sources:
 *  - Al-Qur'an an-Nisa' 4:11, 4:12, 4:176 (the fixed shares).
 *  - Sahih al-Bukhari 6736 (Ibn Mas'ud: daughter 1/2, son's daughter 1/6, sister the rest).
 *  - Matn ar-Rahbiyyah (Syafi'i faraid primer): hajb, 'asabah bil ghair / ma'al ghair,
 *    al-'Umariyyatain (al-Gharrawain), al-Musytarakah (al-Himariyyah), al-Akdariyyah,
 *    the grandfather with siblings (Zayd ibn Thabit's view).
 *  - The Mimbariyyah case of 'Ali ibn Abi Thalib (wife, two daughters, both parents: 'aul 24 → 27).
 *  - Kompilasi Hukum Islam (KHI) Buku II, Pasal 176–193 (shares as used in Indonesian courts).
 */
const none: Heirs = {
  husband: 0, wives: 0, sons: 0, daughters: 0, father: 0, mother: 0, grandfather: 0,
  grandmotherMaternal: 0, grandmotherPaternal: 0, sonsSons: 0, sonsDaughters: 0,
  fullBrothers: 0, fullSisters: 0, paternalBrothers: 0, paternalSisters: 0, maternalBrothers: 0, maternalSisters: 0,
};
const run = (h: Partial<Heirs>, estate = 1_000_000_000) => calcWaris({ estate, debts: 0, funeral: 0, wasiat: 0, heirs: { ...none, ...h } });
/** Heir → share of the estate as "n/d". */
const shares = (h: Partial<Heirs>) => {
  const r = run(h);
  if (!r.ok) throw new Error(r.error);
  return Object.fromEntries(r.shares.map(s => [s.heir, frac.str(s.fraction)]));
};
const blocked = (h: Partial<Heirs>) => { const r = run(h); if (!r.ok) throw new Error(r.error); return r.blocked.map(b => b.heir); };

describe('fixed shares and asabah', () => {
  it('1. wife, son, daughter — wife 1/8, children share the rest 2:1 (4:11, 4:12)', () => {
    expect(shares({ wives: 1, sons: 1, daughters: 1 })).toEqual({ wives: '1/8', sons: '7/12', daughters: '7/24' });
  });

  it('2. father with a daughter takes 1/6 plus the rest (4:11)', () => {
    expect(shares({ father: 1, daughters: 1 })).toEqual({ daughters: '1/2', father: '1/2' });
  });

  it('3. son blocks the brothers; wife 1/8', () => {
    expect(shares({ wives: 1, sons: 1, fullBrothers: 2, paternalSisters: 1, maternalBrothers: 1 })).toEqual({ wives: '1/8', sons: '7/8' });
    expect(blocked({ wives: 1, sons: 1, fullBrothers: 2, paternalSisters: 1, maternalBrothers: 1 })).toEqual(['fullBrothers', 'paternalSisters', 'maternalBrothers']);
  });

  it('4. daughter, son’s daughter and full sister — Ibn Mas’ud (Bukhari 6736)', () => {
    expect(shares({ daughters: 1, sonsDaughters: 1, fullSisters: 1 })).toEqual({ daughters: '1/2', sonsDaughters: '1/6', fullSisters: '1/3' });
  });

  it('5. full sister with a daughter is ‘asabah ma’al ghair and blocks a paternal brother', () => {
    expect(shares({ daughters: 1, fullSisters: 1, paternalBrothers: 1 })).toEqual({ daughters: '1/2', fullSisters: '1/2' });
    expect(blocked({ daughters: 1, fullSisters: 1, paternalBrothers: 1 })).toEqual(['paternalBrothers']);
  });

  it('6. two siblings bring the mother down to 1/6 even when the father blocks them', () => {
    expect(shares({ father: 1, mother: 1, fullBrothers: 2 })).toEqual({ mother: '1/6', father: '5/6' });
  });

  it('7. two grandmothers share 1/6; the father blocks his own mother (Syafi’i)', () => {
    expect(shares({ grandmotherMaternal: 1, grandmotherPaternal: 1, sons: 1 })).toEqual({ grandmotherMaternal: '1/12', grandmotherPaternal: '1/12', sons: '5/6' });
    expect(blocked({ father: 1, grandmotherPaternal: 1, grandmotherMaternal: 1, sons: 1 })).toEqual(['grandmotherPaternal']);
  });

  it('8. maternal siblings share 1/3 equally, brothers and sisters alike (4:12)', () => {
    expect(shares({ mother: 1, maternalBrothers: 1, maternalSisters: 1, fullBrothers: 1 })).toEqual({ mother: '1/6', maternalBrothers: '1/6', maternalSisters: '1/6', fullBrothers: '1/2' });
  });

  it('9. two daughters exhaust 2/3 and block the son’s daughter unless a son’s son makes her ‘asabah', () => {
    expect(shares({ daughters: 2, sonsDaughters: 1, father: 1 })).toEqual({ daughters: '2/3', father: '1/3' });
    expect(shares({ daughters: 2, sonsDaughters: 1, sonsSons: 1 })).toEqual({ daughters: '2/3', sonsSons: '2/9', sonsDaughters: '1/9' });
  });
});

describe('al-‘Umariyyatain (al-Gharrawain)', () => {
  it('10a. husband, mother, father — mother takes 1/3 of what is left (1/6)', () => {
    expect(shares({ husband: 1, mother: 1, father: 1 })).toEqual({ husband: '1/2', mother: '1/6', father: '1/3' });
  });
  it('10b. wife, mother, father — mother 1/4, father 1/2', () => {
    expect(shares({ wives: 1, mother: 1, father: 1 })).toEqual({ wives: '1/4', mother: '1/4', father: '1/2' });
  });
});

describe('‘aul and radd', () => {
  it('11. the Mimbariyyah: wife, two daughters, father, mother — ‘aul 24 → 27', () => {
    const r = run({ wives: 1, daughters: 2, father: 1, mother: 1 });
    expect(shares({ wives: 1, daughters: 2, father: 1, mother: 1 })).toEqual({ wives: '1/9', daughters: '16/27', father: '4/27', mother: '4/27' });
    expect(r.ok && r.aul).toEqual({ from: 24, to: 27 });
  });

  it('12. husband and two full sisters — ‘aul 6 → 7; a paternal brother is left with nothing', () => {
    expect(shares({ husband: 1, fullSisters: 2 })).toEqual({ husband: '3/7', fullSisters: '4/7' });
    expect(shares({ husband: 1, fullSisters: 2, paternalBrothers: 1 })).toEqual({ husband: '3/7', fullSisters: '4/7' });
    expect(blocked({ husband: 1, fullSisters: 2, paternalBrothers: 1 })).toEqual(['paternalBrothers']);
  });

  it('12b. grandfather, daughter and full sister: the sister shares the rest with him (Zayd)', () => {
    expect(shares({ daughters: 1, grandfather: 1, fullSisters: 1 })).toEqual({ daughters: '1/2', grandfather: '1/3', fullSisters: '1/6' });
  });

  it('13. mother and daughter — radd 4/6 → mother 1/4, daughter 3/4', () => {
    const r = run({ mother: 1, daughters: 1 });
    expect(shares({ mother: 1, daughters: 1 })).toEqual({ mother: '1/4', daughters: '3/4' });
    expect(r.ok && r.radd).toBe(true);
  });

  it('14. radd never goes to the spouse: wife 1/8, daughter 7/8', () => {
    expect(shares({ wives: 1, daughters: 1 })).toEqual({ wives: '1/8', daughters: '7/8' });
  });

  it('15. a spouse alone receives the rest by radd (later Syafi’i view, as in Indonesian practice)', () => {
    expect(shares({ husband: 1 })).toEqual({ husband: '1/1' });
  });
});

describe('special cases', () => {
  it('16. al-Musytarakah: full brother shares the maternal siblings’ 1/3 (Syafi’i)', () => {
    expect(shares({ husband: 1, mother: 1, maternalBrothers: 2, fullBrothers: 1 })).toEqual({ husband: '1/2', mother: '1/6', maternalBrothers: '2/9', fullBrothers: '1/9' });
  });

  it('17. al-Akdariyyah: husband, mother, grandfather, full sister — 9, 6, 8, 4 of 27', () => {
    expect(shares({ husband: 1, mother: 1, grandfather: 1, fullSisters: 1 })).toEqual({ husband: '1/3', mother: '2/9', grandfather: '8/27', fullSisters: '4/27' });
  });

  it('18. grandfather with a full brother shares like a brother (Zayd: muqasamah)', () => {
    expect(shares({ grandfather: 1, fullBrothers: 1 })).toEqual({ grandfather: '1/2', fullBrothers: '1/2' });
  });

  it('19. grandfather with many brothers takes a third instead (Zayd)', () => {
    expect(shares({ grandfather: 1, fullBrothers: 3 })).toEqual({ grandfather: '1/3', fullBrothers: '2/3' });
  });

  it('20. grandfather with a fard heir and brothers: best of 1/6, 1/3 of the rest, sharing', () => {
    // Wife 1/4; rest 3/4. Sharing with 4 brothers: 3/4 × 2/10 = 3/20; a third of the rest: 1/4; 1/6. → 1/4.
    expect(shares({ wives: 1, grandfather: 1, fullBrothers: 4 })).toEqual({ wives: '1/4', grandfather: '1/4', fullBrothers: '1/2' });
  });

  it('21. the grandfather blocks maternal siblings, and with him the mother gets 1/3 of the whole (no ‘Umariyyah)', () => {
    expect(shares({ husband: 1, mother: 1, grandfather: 1, maternalSisters: 1 })).toEqual({ husband: '1/2', mother: '1/3', grandfather: '1/6' });
    expect(blocked({ husband: 1, mother: 1, grandfather: 1, maternalSisters: 1 })).toEqual(['maternalSisters']);
  });
});

describe('estate, debts, wasiat and errors', () => {
  it('takes funeral costs and debts first, caps the wasiat at 1/3 and splits in rupiah', () => {
    const r = calcWaris({ estate: 1_300_000_000, funeral: 50_000_000, debts: 50_000_000, wasiat: 600_000_000, heirs: { ...none, wives: 1, sons: 1, daughters: 1 } });
    if (!r.ok) throw new Error(r.error);
    expect(r.net).toBe(1_200_000_000);
    expect(r.wasiat).toBe(400_000_000);
    expect(r.wasiatCapped).toBe(true);
    expect(r.distributable).toBe(800_000_000);
    const by = Object.fromEntries(r.shares.map(s => [s.heir, s]));
    expect(by.wives.amount).toBe(100_000_000);
    expect(by.sons.amount).toBeCloseTo(466_666_666.67, 1);
    expect(by.daughters.amount).toBeCloseTo(233_333_333.33, 1);
    expect(r.shares.reduce((a, s) => a + s.amount, 0)).toBeCloseTo(800_000_000, 3);
  });

  it('splits a group’s share per person', () => {
    const r = run({ wives: 2, sons: 2 }, 800);
    if (!r.ok) throw new Error(r.error);
    const wives = r.shares.find(s => s.heir === 'wives')!;
    expect(wives.amount).toBe(100);
    expect(wives.perPerson).toBe(50);
  });

  it('every share line carries an explanation in both languages', () => {
    const r = run({ wives: 1, daughters: 2, father: 1, mother: 1 });
    if (!r.ok) throw new Error(r.error);
    for (const s of r.shares) { expect(s.note.en.length).toBeGreaterThan(5); expect(s.note.id.length).toBeGreaterThan(5); }
  });

  it('refuses a husband and a wife together, no heirs, and debts above the estate', () => {
    expect(run({ husband: 1, wives: 1 })).toEqual({ ok: false, error: 'bothSpouses' });
    expect(run({})).toEqual({ ok: false, error: 'noHeirs' });
    expect(calcWaris({ estate: 10, debts: 20, funeral: 0, wasiat: 0, heirs: { ...none, sons: 1 } })).toEqual({ ok: false, error: 'debtsExceed' });
  });
});
