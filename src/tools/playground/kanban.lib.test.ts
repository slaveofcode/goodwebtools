import { describe, it, expect } from 'vitest';
import { addCard, addColumn, boardCsv, cardAt, dueState, fromJson, moveCard, moveColumn, newCard, nudge, removeCard, removeColumn, toJson, updateCard, type Board } from './kanban.lib';

const c = (id: string) => ({ ...newCard(id), id });
const board = (): Board => ({ labels: {}, columns: [{ id: 'A', title: 'To do', cards: [c('1'), c('2'), c('3')] }, { id: 'B', title: 'Doing', cards: [c('4')] }, { id: 'C', title: 'Done', cards: [] }] });
const ids = (b: Board) => b.columns.map(x => x.cards.map(k => k.id).join('')).join('|');

describe('moving cards', () => {
  it('within a column the index counts without the moved card', () => {
    expect(ids(moveCard(board(), '1', 'A', 1))).toBe('213|4|');
    expect(ids(moveCard(board(), '3', 'A', 0))).toBe('312|4|');
    expect(ids(moveCard(board(), '2', 'A', 1))).toBe('123|4|');
  });
  it('to another column, at an index or the end', () => {
    expect(ids(moveCard(board(), '1', 'B', 0))).toBe('23|14|');
    expect(ids(moveCard(board(), '1', 'C', 99))).toBe('23|4|1');
    const b = board();
    expect(moveCard(b, 'x', 'B', 0)).toBe(b);
    expect(moveCard(b, '1', 'nope', 0)).toBe(b);
  });
  it('by keyboard, stopping at the edges', () => {
    expect(ids(nudge(board(), '1', 'down'))).toBe('213|4|');
    expect(ids(nudge(board(), '3', 'right'))).toBe('12|43|');
    expect(ids(nudge(board(), '2', 'right'))).toBe('13|42|');
    const b = board();
    expect(nudge(b, '1', 'up')).toBe(b);
    expect(nudge(b, '1', 'left')).toBe(b);
    expect(nudge(b, '3', 'down')).toBe(b);
    expect(cardAt(b, '4')).toEqual({ col: 1, row: 0 });
  });
});

describe('columns and cards', () => {
  it('adds, changes and removes', () => {
    let b = addColumn(board(), 'Later');
    expect(b.columns).toHaveLength(4);
    b = addCard(b, 'C', newCard('Hello'));
    expect(b.columns[2].cards[0].title).toBe('Hello');
    expect(updateCard(board(), '4', { due: '2027-01-02' }).columns[1].cards[0].due).toBe('2027-01-02');
    expect(ids(removeCard(board(), '2'))).toBe('13|4|');
    expect(removeColumn(board(), 'A').columns.map(x => x.id)).toEqual(['B', 'C']);
    expect(moveColumn(board(), 'A', 1).columns.map(x => x.id)).toEqual(['B', 'A', 'C']);
    const same = board();
    expect(moveColumn(same, 'A', -1)).toBe(same);
  });
});

it('tells how close a due date is', () => {
  expect(dueState('2027-08-16', '2027-08-17')).toBe('late');
  expect(dueState('2027-08-17', '2027-08-17')).toBe('today');
  expect(dueState('2027-08-20', '2027-08-17')).toBe('soon');
  expect(dueState('2027-08-21', '2027-08-17')).toBe('later');
  expect(dueState('2028-01-01', '2027-12-31')).toBe('soon');
  expect(dueState('', '2027-08-17')).toBeNull();
});

describe('files', () => {
  it('round-trips JSON, repairs doubled ids and drops bad values', () => {
    const b = updateCard(board(), '1', { labels: ['red', 'blue'], note: 'x', due: '2027-08-17' });
    expect(fromJson(toJson(b))).toEqual(b);
    expect(fromJson('[]')).toBeNull();
    expect(fromJson('{"board":{"columns":[]}}')).toBeNull();
    const odd = fromJson(JSON.stringify({ board: { columns: [{ id: 'A', title: 'x', cards: [{ id: '1', title: 'a', due: '2027-02-31', labels: ['red', 'nope', 'red'] }, { id: '1', title: 'b' }, 5] }] } }))!;
    expect(odd.columns[0].cards).toHaveLength(2);
    expect(odd.columns[0].cards[0]).toMatchObject({ due: '', labels: ['red'] });
    expect(odd.columns[0].cards[1].id).not.toBe('1');
  });
  it('writes CSV with quotes and neutralised formulas', () => {
    const b = updateCard(board(), '4', { title: '=SUM(A1), "x"', labels: ['red'], due: '2027-08-17' });
    const csv = boardCsv({ ...b, labels: { red: 'Urgent' } }, ['Column', 'Card', 'Labels', 'Due', 'Note']);
    expect(csv.split('\r\n')[0]).toBe('Column,Card,Labels,Due,Note');
    expect(csv).toContain(`Doing,"'=SUM(A1), ""x""",Urgent,2027-08-17,`);
  });
});
