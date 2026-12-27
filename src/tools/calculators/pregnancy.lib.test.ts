import { describe, it, expect } from 'vitest';
import { dayZero, dueDate, gestation, milestones, redate, checkDating, type Dating } from './pregnancy.lib';

const base: Dating = { method: 'lmp', date: '2026-01-01', cycle: 28, embryoDay: 5, scanWeeks: 0, scanDays: 0 };
const due = (d: Partial<Dating>) => dueDate(dayZero({ ...base, ...d }));

describe('due date', () => {
  it('follows Naegele: minus 3 months, plus 7 days, plus a year', () => {
    expect(due({ date: '2026-01-01' })).toBe('2026-10-08');
    expect(due({ date: '2025-06-10' })).toBe('2026-03-17');
  });
  it('moves with the cycle length', () => {
    expect(due({ cycle: 35 })).toBe('2026-10-15');
    expect(due({ cycle: 21 })).toBe('2026-10-01');
  });
  it('is 266 days after conception', () => {
    expect(due({ method: 'conception', date: '2026-01-15' })).toBe('2026-10-08');
  });
  it('is 261 days after a day-5 and 263 after a day-3 transfer (ACOG 700)', () => {
    expect(due({ method: 'ivf', date: '2026-01-20', embryoDay: 5 })).toBe('2026-10-08');
    expect(due({ method: 'ivf', date: '2026-01-18', embryoDay: 3 })).toBe('2026-10-08');
  });
  it('counts on from the age measured in a scan', () => {
    expect(due({ method: 'ultrasound', date: '2026-03-12', scanWeeks: 10, scanDays: 0 })).toBe('2026-10-08');
    expect(due({ method: 'ultrasound', date: '2026-03-15', scanWeeks: 10, scanDays: 3 })).toBe('2026-10-08');
  });
  it('gets leap years right', () => {
    expect(due({ date: '2027-06-01' })).toBe('2028-03-07');
  });
});

describe('gestation', () => {
  it('gives completed weeks, days and what is left', () => {
    expect(gestation('2026-01-01', '2026-03-15')).toMatchObject({ weeks: 10, days: 3, trimester: 1, left: 207, state: 'ongoing' });
    expect(gestation('2026-01-01', '2026-04-08')).toMatchObject({ weeks: 13, days: 6, trimester: 1 });
    expect(gestation('2026-01-01', '2026-04-09')).toMatchObject({ weeks: 14, days: 0, trimester: 2 });
    expect(gestation('2026-01-01', '2026-07-16')).toMatchObject({ weeks: 28, days: 0, trimester: 3 });
  });
  it('knows before, after and long past', () => {
    expect(gestation('2026-01-01', '2025-12-20').state).toBe('before');
    expect(gestation('2026-01-01', '2026-10-10')).toMatchObject({ state: 'overdue', left: -2 });
    expect(gestation('2026-01-01', '2027-02-01').state).toBe('past');
  });
});

describe('milestones', () => {
  it('has dates in order and the due date at 40 weeks', () => {
    const m = milestones('2026-01-01', '2026-05-15');
    expect(m.find(x => x.id === 'due')!.from).toBe('2026-10-08');
    expect(m.find(x => x.id === 'anatomy')).toMatchObject({ from: '2026-05-07', to: '2026-05-28', state: 'now' });
    expect(m.find(x => x.id === 'dating')!.state).toBe('past');
    expect(m.find(x => x.id === 'fullTerm')).toMatchObject({ from: '2026-10-01', state: 'next' });
    expect([...m].map(x => x.from)).toEqual([...m].map(x => x.from).sort());
  });
});

describe('redate (ACOG 700)', () => {
  it('keeps the period date for small gaps and switches for large ones', () => {
    expect(redate(56, 51)).toEqual({ gap: 5, limit: 5, use: 'lmp' });
    expect(redate(56, 50).use).toBe('scan');
    expect(redate(70, 77)).toEqual({ gap: 7, limit: 7, use: 'lmp' });
    expect(redate(120, 131)).toMatchObject({ limit: 10, use: 'scan' });
    expect(redate(160, 172)).toMatchObject({ limit: 14, use: 'lmp' });
    expect(redate(210, 190)).toMatchObject({ limit: 21, use: 'lmp' });
  });
});

describe('checkDating', () => {
  const today = '2026-06-01';
  it('accepts sane input', () => expect(checkDating(base, today)).toBeNull());
  it('names what is wrong', () => {
    expect(checkDating({ ...base, date: '' }, today)).toBe('date');
    expect(checkDating({ ...base, date: '0002-01-01' }, today)).toBe('range');
    expect(checkDating({ ...base, date: '2027-06-01' }, today)).toBe('range');
    expect(checkDating({ ...base, cycle: 0 }, today)).toBe('cycle');
    expect(checkDating({ ...base, cycle: 90 }, today)).toBe('cycle');
    expect(checkDating({ ...base, method: 'ultrasound', scanWeeks: 0, scanDays: 0 }, today)).toBe('scan');
    expect(checkDating({ ...base, method: 'ultrasound', scanWeeks: 12, scanDays: 7 }, today)).toBe('scan');
  });
});
