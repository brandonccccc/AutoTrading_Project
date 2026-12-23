import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startRest, remainingSeconds, adjustRest, formatTime } from '../js/timer.js';

const rest = startRest(1000, 180);

test('종료 시각을 기준으로 남은 시간을 계산한다', () => {
  assert.equal(remainingSeconds(rest, 1000), 180);
  assert.equal(remainingSeconds(rest, 20000), 161);
  assert.equal(remainingSeconds(rest, 999999), 0);
});

test('휴식 시간을 늘리거나 줄일 수 있다', () => {
  assert.equal(remainingSeconds(adjustRest(rest, 30, 1000), 1000), 210);
  assert.deepEqual(adjustRest(rest, -300, 1000), { endsAt: 1000 });
});

test('시간을 분과 초로 표시한다', () => {
  assert.equal(formatTime(161), '2:41');
  assert.equal(formatTime(5), '0:05');
  assert.equal(formatTime(600), '10:00');
});
