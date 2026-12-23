import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/state.js';

const START = new Date(2026, 11, 22, 23, 50);
const T = START.getTime();
const PLAN = { stage: 2, weight: 75 };
const ready = () => S.setPlan(S.createState(), 'squat', PLAN);
const started = () => S.startWorkout(ready(), 'squat', START, 'a');
const checkAll = (state) => state.active.sets.reduce((s, _, i) => S.toggleSet(s, i, T), state);
const finish = (state, id) => S.completeWorkout(checkAll(S.startWorkout(state, 'squat', START, id)));

test('처음 상태에는 계획과 기록이 없고 휴식은 3분이다', () => {
  assert.deepEqual(S.createState(), {
    version: 1,
    restSeconds: 180,
    increments: { squat: 5, bench: 2.5, deadlift: 5, ohp: 2.5 },
    progress: { squat: null, bench: null, deadlift: null, ohp: null },
    history: [],
    active: null,
  });
});

test('모두 성공하면 다음 단계로 간다', () => {
  const state = S.completeWorkout(checkAll(started()));
  assert.deepEqual(state.progress.squat, { stage: 1, weight: 80, sessionId: 'a' });
  assert.equal(state.active, null);
  assert.equal(state.history.length, 1);
  const { sets, ...session } = state.history[0];
  assert.deepEqual(session, {
    id: 'a', lift: 'squat', date: '2026-12-22', startedAt: T, plan: PLAN, success: true,
    before: { ...PLAN, sessionId: null },
  });
  assert.equal(sets.length, 6);
});

test('본 세트 하나가 부족하면 실패하고 같은 계획을 유지한다', () => {
  const state = S.completeWorkout(S.setReps(checkAll(started()), 2, 4, T));
  assert.equal(state.history[0].success, false);
  assert.deepEqual(state.progress.squat, { ...PLAN, sessionId: 'a' });
});

test('체크하지 않은 세트가 있으면 실패한다', () => {
  assert.equal(S.completeWorkout(S.toggleSet(started(), 0, T)).history[0].success, false);
});

test('완료를 두 번 호출해도 한 번만 적용된다', () => {
  const once = S.completeWorkout(checkAll(started()));
  assert.deepEqual(S.completeWorkout(once), once);
});

test('자정을 넘겨도 시작 날짜로 기록한다', () => {
  const later = new Date(2026, 11, 23, 0, 10).getTime();
  assert.equal(S.completeWorkout(S.toggleSet(started(), 0, later)).history[0].date, '2026-12-22');
});

test('세트를 완료하면 휴식이 시작된다', () => {
  assert.deepEqual(S.toggleSet(started(), 0, T).active.rest, { endsAt: T + 180000 });
});

test('마지막 세트 뒤에는 휴식이 없다', () => {
  assert.equal(S.toggleSet(started(), 5, T).active.rest, null);
  assert.equal(checkAll(started()).active.rest, null);
});

test('건너뛴 세트를 마지막에 채워도 휴식이 없다', () => {
  let state = started();
  for (const i of [1, 2, 3, 4, 5, 0]) state = S.toggleSet(state, i, T);
  assert.equal(state.active.rest, null);
});

test('세트를 다시 누르면 체크와 휴식이 취소된다', () => {
  const { active } = S.toggleSet(S.toggleSet(started(), 0, T), 0, T);
  assert.equal(active.sets[0].actualReps, null);
  assert.equal(active.rest, null);
});

test('횟수를 입력하면 세트가 완료되고 휴식이 시작된다', () => {
  const { active } = S.setReps(started(), 0, 0, T);
  assert.equal(active.sets[0].actualReps, 0);
  assert.deepEqual(active.rest, { endsAt: T + 180000 });
});

test('완료한 세트의 횟수를 고쳐도 휴식은 유지된다', () => {
  const { active } = S.setReps(S.toggleSet(started(), 0, T), 0, 4, T + 60000);
  assert.deepEqual(active.rest, { endsAt: T + 180000 });
});

test('횟수는 0부터 99까지의 정수만 허용한다', () => {
  for (const bad of [-1, 100, 1.5, NaN]) assert.throws(() => S.setReps(started(), 0, bad, T), RangeError);
});

test('휴식 시간을 바꾸거나 끝낼 수 있다', () => {
  const resting = S.toggleSet(started(), 0, T);
  assert.deepEqual(S.changeRest(resting, 30, T).active.rest, { endsAt: T + 210000 });
  assert.equal(S.clearRest(resting).active.rest, null);
});

test('기본 휴식 시간은 30초부터 10분까지이다', () => {
  assert.equal(S.setRestSeconds(ready(), 90).restSeconds, 90);
  for (const bad of [0, 29, 601, NaN]) assert.throws(() => S.setRestSeconds(ready(), bad), RangeError);
});

test('취소하면 단계와 기록이 바뀌지 않는다', () => {
  assert.deepEqual(S.cancelWorkout(S.toggleSet(started(), 0, T)), ready());
});

test('진행 중에는 다른 운동을 시작하거나 그 종목의 계획을 바꿀 수 없다', () => {
  const state = started();
  assert.equal(S.startWorkout(state, 'squat', START, 'b'), state);
  assert.throws(() => S.setPlan(state, 'squat', PLAN));
  assert.deepEqual(S.setPlan(state, 'bench', PLAN).progress.bench, { ...PLAN, sessionId: null });
});

test('최신 기록을 삭제하면 이전 단계로 되돌린다', () => {
  assert.deepEqual(S.deleteSession(finish(ready(), 'a'), 'a'), ready());
});

test('두 기록을 최신순으로 삭제하면 처음으로 돌아간다', () => {
  const two = finish(finish(ready(), 'a'), 'b');
  assert.deepEqual(S.deleteSession(S.deleteSession(two, 'b'), 'a'), ready());
});

test('완료 뒤 직접 바꾼 계획은 삭제해도 유지된다', () => {
  const state = S.setPlan(finish(ready(), 'a'), 'squat', { stage: 1, weight: 60 });
  assert.deepEqual(S.deleteSession(state, 'a').progress.squat, { stage: 1, weight: 60, sessionId: null });
});

test('이전 기록을 삭제해도 현재 단계는 유지된다', () => {
  const two = finish(finish(ready(), 'a'), 'b');
  const state = S.deleteSession(two, 'a');
  assert.deepEqual(state.progress, two.progress);
  assert.deepEqual(state.history.map((s) => s.id), ['b']);
});

test('진행 중인 종목의 최신 기록은 삭제할 수 없다', () => {
  const state = S.startWorkout(finish(ready(), 'a'), 'squat', START, 'b');
  assert.throws(() => S.deleteSession(state, 'a'));
});

test('종목마다 정해진 폭으로 증량한다', () => {
  let state = S.startWorkout(S.setPlan(S.createState(), 'bench', PLAN), 'bench', START, 'a');
  assert.equal(state.active.sets.at(-1).weight, 77.5);
  state = S.completeWorkout(checkAll(state));
  assert.equal(state.progress.bench.weight, 77.5);
});

test('종목별 증량 무게를 바꾸면 그 종목에만 적용된다', () => {
  const state = S.setIncrement(ready(), 'squat', 10);
  assert.deepEqual(state.increments, { squat: 10, bench: 2.5, deadlift: 5, ohp: 2.5 });
  const active = S.startWorkout(state, 'squat', START, 'a');
  assert.equal(active.active.sets.at(-1).weight, 85);
  assert.equal(S.completeWorkout(checkAll(active)).progress.squat.weight, 85);
});

test('증량 무게는 2.5kg부터 20kg까지 2.5kg 단위로 정한다', () => {
  for (const bad of [0, 1, 3, 22.5, NaN]) assert.throws(() => S.setIncrement(ready(), 'squat', bad), RangeError);
});

test('진행 중인 종목의 증량 무게는 바꿀 수 없다', () => {
  assert.throws(() => S.setIncrement(started(), 'squat', 10));
  assert.equal(S.setIncrement(started(), 'bench', 5).increments.bench, 5);
});

test('운동 중량을 바꾸면 남은 세트와 다음 계획에 적용된다', () => {
  const state = S.setWeight(started(), 70);
  assert.deepEqual(state.active.sets.map((s) => s.weight), [70, 70, 70, 70, 70, 75]);
  assert.deepEqual(state.active.plan, { stage: 2, weight: 70 });
  const done = S.completeWorkout(checkAll(state));
  assert.deepEqual(done.progress.squat, { stage: 1, weight: 75, sessionId: 'a' });
});

test('0.5kg 단위로 바꾼 중량에서도 증량 폭만큼 올린다', () => {
  const state = S.completeWorkout(checkAll(S.setWeight(started(), 70.5)));
  assert.equal(state.history[0].sets.at(-1).weight, 75.5);
  assert.equal(state.progress.squat.weight, 75.5);
});

test('이미 완료한 세트의 무게와 휴식은 바뀌지 않는다', () => {
  const before = S.setReps(started(), 0, 4, T);
  const { active } = S.setWeight(before, 70);
  assert.deepEqual(active.sets[0], before.active.sets[0]);
  assert.equal(active.sets[1].weight, 70);
  assert.deepEqual(active.rest, before.active.rest);
});

test('바꾼 중량은 운동을 취소하거나 기록을 삭제하면 되돌아간다', () => {
  const state = S.setWeight(started(), 70);
  assert.deepEqual(S.cancelWorkout(state), ready());
  assert.deepEqual(S.deleteSession(S.completeWorkout(state), 'a'), ready());
});

test('운동 중량은 0.5kg 단위만 허용한다', () => {
  for (const bad of [0, 71.3, 502.5, NaN]) assert.throws(() => S.setWeight(started(), bad), RangeError);
});

test('종목별 진행은 독립적이다', () => {
  const state = finish(S.setPlan(ready(), 'bench', { stage: 1, weight: 60 }), 'a');
  assert.deepEqual(state.progress.bench, { stage: 1, weight: 60, sessionId: null });
});

test('다음 세트는 아직 수행하지 않은 첫 세트이다', () => {
  assert.equal(S.nextSetIndex(S.toggleSet(started(), 0, T).active), 1);
  assert.equal(S.nextSetIndex(checkAll(started()).active), -1);
});

test('선택한 날짜의 기록만 찾는다', () => {
  const state = finish(ready(), 'a');
  assert.deepEqual(S.sessionsOn(state, '2026-12-22').map((s) => s.id), ['a']);
  assert.deepEqual(S.sessionsOn(state, '2026-12-23'), []);
});
