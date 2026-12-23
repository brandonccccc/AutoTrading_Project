import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, monthGrid, addMonth } from '../js/dates.js';

test('현지 날짜를 사용한다', () => {
  assert.equal(localDate(new Date(2026, 11, 23, 0, 30)), '2026-12-23');
  assert.equal(localDate(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});

test('달력은 일요일부터 시작하고 앞뒤 달로 채운다', () => {
  const grid = monthGrid(2026, 12);
  assert.equal(grid.length, 35);
  assert.deepEqual(grid[0], { date: '2026-11-29', day: 29, inMonth: false });
  assert.deepEqual(grid[2], { date: '2026-12-01', day: 1, inMonth: true });
  assert.equal(grid[34].date, '2027-01-02');
});

test('달마다 필요한 주 수만큼 표시한다', () => {
  assert.equal(monthGrid(2026, 2).length, 28);
  assert.equal(monthGrid(2026, 8).length, 42);
});

test('월을 이동하면 연도도 바뀐다', () => {
  assert.deepEqual(addMonth({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
  assert.deepEqual(addMonth({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 });
});
