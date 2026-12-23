import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/state.js';
import { KEY, CORRUPT_KEY, load, save, exportBackup, parseBackup } from '../js/storage.js';

function memory(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); } };
}

const NOW = new Date(2026, 11, 22, 20, 0);
function sample() {
  let s = S.setPlan(S.createState(), 'squat', { stage: 2, weight: 75 });
  s = S.completeWorkout(S.startWorkout(s, 'squat', NOW, 'a'));
  return S.toggleSet(S.startWorkout(s, 'squat', NOW, 'b'), 0, NOW.getTime());
}

test('진행 중인 운동과 휴식까지 저장하고 불러온다', () => {
  const storage = memory();
  assert.equal(save(storage, sample()), true);
  assert.deepEqual(load(storage), { state: sample(), corrupt: false });
});

test('저장된 값이 없으면 처음 상태로 시작한다', () => {
  assert.deepEqual(load(memory()), { state: S.createState(), corrupt: false });
});

test('손상된 데이터는 원본을 따로 보관한다', () => {
  const storage = memory({ [KEY]: '{깨짐' });
  assert.deepEqual(load(storage), { state: S.createState(), corrupt: true });
  assert.equal(storage.data[CORRUPT_KEY], '{깨짐');
});

test('손상된 원본을 보관하지 못해도 앱은 열린다', () => {
  const storage = { getItem: () => '{깨짐', setItem() { throw new Error('QuotaExceededError'); } };
  assert.equal(load(storage).corrupt, true);
});

test('저장할 수 없으면 false를 반환한다', () => {
  const storage = { setItem() { throw new Error('QuotaExceededError'); } };
  assert.equal(save(storage, sample()), false);
});

test('백업을 내보내고 다시 불러올 수 있다', () => {
  assert.deepEqual(parseBackup(exportBackup(sample())), sample());
});

test('0.5kg 단위의 기록도 읽을 수 있다', () => {
  const s = S.completeWorkout(S.setWeight(S.startWorkout(S.setPlan(S.createState(), 'ohp', { stage: 1, weight: 40 }), 'ohp', NOW, 'a'), 40.5));
  assert.deepEqual(parseBackup(exportBackup(s)), s);
});

test('500kg을 넘게 증량한 기록도 읽을 수 있다', () => {
  let s = S.setPlan(S.createState(), 'deadlift', { stage: 2, weight: 500 });
  s = S.startWorkout(s, 'deadlift', NOW, 'a');
  s.active.sets.forEach((_, i) => { s = S.toggleSet(s, i, NOW.getTime()); });
  s = S.completeWorkout(s);
  assert.deepEqual(parseBackup(exportBackup(s)), s);
});

test('증량 무게 설정이 없던 이전 버전의 기록도 그대로 읽는다', () => {
  const { increments, ...old } = sample();
  const storage = memory({ [KEY]: JSON.stringify(old) });
  assert.deepEqual(load(storage), { state: { ...old, increments: S.createState().increments }, corrupt: false });
  assert.deepEqual(parseBackup(JSON.stringify(old)).history, old.history);
});

const invalid = {
  '증량 무게가 잘못됨': (s) => { s.increments.squat = 0; },
  '종목의 증량 무게가 빠짐': (s) => { delete s.increments.ohp; },
  '버전이 다름': (s) => { s.version = 2; },
  '휴식 시간이 범위를 벗어남': (s) => { s.restSeconds = 5; },
  '종목이 빠짐': (s) => { delete s.progress.bench; },
  '무게가 문자열': (s) => { s.progress.squat.weight = '75'; },
  '단계가 잘못됨': (s) => { s.progress.squat.stage = 3; },
  '기록이 배열이 아님': (s) => { s.history = {}; },
  '모르는 종목': (s) => { s.history[0].lift = 'curl'; },
  '없는 날짜': (s) => { s.history[0].date = '2026-13-40'; },
  '2월 30일': (s) => { s.history[0].date = '2026-02-30'; },
  '세트가 없음': (s) => { s.history[0].sets = []; },
  '횟수가 음수': (s) => { s.history[0].sets[0].actualReps = -1; },
  '성공 여부가 없음': (s) => { delete s.history[0].success; },
  '이전 상태가 없음': (s) => { delete s.history[0].before; },
  '중복된 id': (s) => { s.history.push(s.history[0]); },
  '진행 중인 운동의 휴식이 잘못됨': (s) => { s.active.rest = { endsAt: 'x' }; },
};
for (const [name, change] of Object.entries(invalid)) {
  test(`백업 거부: ${name}`, () => {
    const s = structuredClone(sample());
    change(s);
    assert.throws(() => parseBackup(JSON.stringify(s)), { message: '올바른 백업 파일이 아닙니다.' });
  });
}

test('JSON 객체가 아닌 백업은 거부한다', () => {
  for (const bad of ['', '[]', 'null', '3']) {
    assert.throws(() => parseBackup(bad), { message: '올바른 백업 파일이 아닙니다.' });
  }
});
