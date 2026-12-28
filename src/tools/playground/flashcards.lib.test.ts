import { describe, it, expect } from 'vitest';
import { backupJson, countDue, dayNumber, deckCsv, grade, newCard, nextIntervals, parseCards, readBackup, studyQueue, type Deck } from './flashcards.lib';

const today = 20000;
const deck = (cards = [newCard('a', 'A'), newCard('b', 'B')]): Deck => ({ id: 'd', name: 'Deck', cards });

describe('spaced repetition', () => {
  it('grows 1, 3, then by the ease factor', () => {
    let c = newCard('q', 'a');
    c = grade(c, 'good', today); expect(c.interval).toBe(1); expect(c.due).toBe(today + 1);
    c = grade(c, 'good', today + 1); expect(c.interval).toBe(3);
    c = grade(c, 'good', today + 4); expect(c.interval).toBe(8); // 3 × 2.5 rounded
    c = grade(c, 'good', today + 12); expect(c.interval).toBe(20);
  });
  it('a forgotten card comes back today and later gets shorter steps', () => {
    let c = grade(grade(grade(newCard('q', 'a'), 'good', today), 'good', today), 'good', today);
    c = grade(c, 'again', today);
    expect(c).toMatchObject({ interval: 0, due: today, reps: 0, ease: 2.3, lapses: 1 });
    expect(grade(c, 'good', today).interval).toBe(1);
  });
  it('keeps ease at 1.3 or more and always moves forward', () => {
    let c = newCard('q', 'a');
    for (let i = 0; i < 20; i++) c = grade(c, 'hard', today);
    expect(c.ease).toBe(1.3);
    let last = 0;
    for (let i = 0; i < 8; i++) { c = grade(c, 'hard', today); expect(c.interval).toBeGreaterThan(last); last = c.interval; }
    for (let i = 0; i < 60; i++) c = grade(c, 'easy', today);
    expect(c.interval).toBeLessThanOrEqual(3650);
  });
  it('orders the answers', () => {
    const n = nextIntervals(grade(grade(newCard('q', 'a'), 'good', today), 'good', today), today);
    expect(n.again).toBe(0);
    expect(n.hard).toBeLessThan(n.good); expect(n.good).toBeLessThan(n.easy);
  });
});

it('counts days in local time', () => {
  const a = new Date(2027, 7, 17, 0, 1).getTime(), b = new Date(2027, 7, 17, 23, 59).getTime(), c = new Date(2027, 7, 18, 0, 1).getTime();
  expect(dayNumber(a)).toBe(dayNumber(b));
  expect(dayNumber(c)).toBe(dayNumber(a) + 1);
});

describe('study queue', () => {
  it('takes due cards first and limits new ones', () => {
    const seen = { ...newCard('old', 'x'), reps: 1, interval: 1, due: today - 1 }, later = { ...newCard('later', 'x'), reps: 1, interval: 5, due: today + 4 };
    const d = deck([newCard('n1', 'x'), later, newCard('n2', 'x'), seen]);
    expect(studyQueue(d, today, 1).map(c => c.front)).toEqual(['old', 'n1']);
    expect(countDue(d, today)).toEqual({ due: 1, fresh: 2 });
    expect(studyQueue(deck([]), today, 20)).toEqual([]);
  });
});

describe('import and export', () => {
  it('reads tabs, commas, semicolons and a title row', () => {
    expect(parseCards('Front\tBack\nrumah\thouse')).toEqual([['rumah', 'house']]);
    expect(parseCards('depan;belakang\nrumah;house;home')).toEqual([['rumah', 'house']]);
    expect(parseCards('"apa, siapa","what, who"')).toEqual([['apa, siapa', 'what, who']]);
    expect(parseCards('rumah = house\nmobil = car')).toEqual([['rumah', 'house'], ['mobil', 'car']]);
    expect(parseCards('kata - word')).toEqual([['kata', 'word']]);
    expect(parseCards('satu saja\n\n')).toEqual([]);
  });
  it('round-trips through CSV', () => {
    const d = deck([newCard('a "quoted", one', 'line 1\nline 2'), newCard('x', 'y')]);
    expect(parseCards(deckCsv(d))).toEqual([['a "quoted", one', 'line 1\nline 2'], ['x', 'y']]);
  });
  it('restores a backup and ignores broken data', () => {
    const d = deck();
    expect(readBackup(backupJson([d]))).toEqual([d]);
    expect(readBackup('nonsense')).toBeNull();
    expect(readBackup('{"decks":5}')).toBeNull();
    const bad = readBackup(JSON.stringify({ decks: [{ name: 'X', cards: [{ front: 'a', back: 'b', ease: 'NaN', due: null }, null, { front: '' }] }] }))!;
    expect(bad[0].cards).toHaveLength(1);
    expect(bad[0].cards[0]).toMatchObject({ front: 'a', ease: 2.5, interval: 0, due: 0 });
  });
});
