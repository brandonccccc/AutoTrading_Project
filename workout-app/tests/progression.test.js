import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIFTS, buildSets, isSuccess, nextPlan, startWeight, isValidWeight } from '../js/progression.js';

const shape = (plan, increment) => buildSets(plan, increment).map((s) => [s.weight, s.targetReps]);
const done = (plan, change = {}) =>
  buildSets(plan, 2.5).map((s, i) => ({ ...s, actualReps: i in change ? change[i] : s.targetReps }));

test('종목은 네 개이다', () => {
  assert.deepEqual(LIFTS.map((l) => l.id), ['squat', 'bench', 'deadlift', 'ohp']);
});

test('1단계는 3회 7세트와 같은 무게 5회이다', () => {
  assert.deepEqual(shape({ stage: 1, weight: 75 }, 5), [...Array(7).fill([75, 3]), [75, 5]]);
});

test('2단계는 5회 5세트와 증량한 무게 3회이다', () => {
  assert.deepEqual(shape({ stage: 2, weight: 75 }, 2.5), [...Array(5).fill([75, 5]), [77.5, 3]]);
  assert.deepEqual(shape({ stage: 2, weight: 75 }, 5), [...Array(5).fill([75, 5]), [80, 3]]);
});

test('새 세트는 아직 수행하지 않은 상태이다', () => {
  assert.ok(buildSets({ stage: 1, weight: 75 }, 5).every((s) => s.actualReps === null));
});

test('다음 계획은 성공 여부에 따라 정해진다', () => {
  assert.deepEqual(nextPlan({ stage: 1, weight: 75 }, true, 5), { stage: 2, weight: 75 });
  assert.deepEqual(nextPlan({ stage: 1, weight: 75 }, false, 5), { stage: 1, weight: 75 });
  assert.deepEqual(nextPlan({ stage: 2, weight: 75 }, true, 5), { stage: 1, weight: 80 });
  assert.deepEqual(nextPlan({ stage: 2, weight: 75 }, true, 2.5), { stage: 1, weight: 77.5 });
  assert.deepEqual(nextPlan({ stage: 2, weight: 75 }, false, 5), { stage: 2, weight: 75 });
});

test('모든 세트가 목표 이상이어야 성공이다', () => {
  const plan = { stage: 2, weight: 75 };
  assert.equal(isSuccess(done(plan)), true);
  assert.equal(isSuccess(done(plan, { 5: 4 })), true);
  assert.equal(isSuccess(done(plan, { 2: 4 })), false);
  assert.equal(isSuccess(done(plan, { 5: 2 })), false);
  assert.equal(isSuccess(done(plan, { 5: null })), false);
});

test('시작 무게는 2.5kg 단위로 반올림한다', () => {
  assert.equal(startWeight(100, 75), 75);
  assert.equal(startWeight(110, 70), 77.5);
  assert.equal(startWeight(1, 70), 2.5);
});

test('무게는 2.5 이상 500 이하인 0.5의 배수만 허용한다', () => {
  assert.equal(isValidWeight(77.5), true);
  assert.equal(isValidWeight(70.5), true);
  assert.equal(isValidWeight(500), true);
  for (const bad of [0, -5, 2, 76.3, 500.5, NaN, Infinity, '75', null]) assert.equal(isValidWeight(bad), false, String(bad));
});
