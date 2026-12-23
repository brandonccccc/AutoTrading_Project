import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp } from './helpers.js';
import * as S from '../js/state.js';

const DAY = new Date(2026, 11, 22, 20, 0);
const t = DAY.getTime();
function history() {
  let s = S.setPlan(S.setPlan(S.createState(), 'squat', { stage: 2, weight: 75 }), 'bench', { stage: 1, weight: 60 });
  s = S.startWorkout(s, 'squat', DAY, 'a');
  s.active.sets.forEach((_, i) => { s = S.toggleSet(s, i, t); });
  s = S.startWorkout(S.completeWorkout(s), 'bench', DAY, 'b');
  return S.completeWorkout(S.setReps(s, 0, 2, t));
}
const day = (page, d) => page.getByRole('button', { name: new RegExp(`^12월 ${d}일`) });
const record = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const open = (state, run) => withApp({ state }, async (page) => {
  await page.getByRole('button', { name: '달력', exact: true }).click();
  await run(page);
});

test('오늘이 선택되어 있고 기록이 없으면 알려준다', open(history(), async (page) => {
  assert.equal(await day(page, 23).getAttribute('aria-pressed'), 'true');
  await page.getByText('운동 기록이 없습니다.').waitFor();
}));

test('운동한 날짜를 누르면 종목, 단계, 무게, 결과를 보여준다', open(history(), async (page) => {
  assert.equal(await page.locator('.day u').count(), 1);
  assert.equal(await day(page, 22).locator('u').count(), 1);
  await day(page, 22).click();
  const squat = await record(page, '스쿼트').innerText();
  for (const part of ['2단계', '75kg', '성공']) assert.ok(squat.includes(part), squat);
  const bench = await record(page, '벤치프레스').innerText();
  for (const part of ['1단계', '60kg', '실패']) assert.ok(bench.includes(part), bench);
}));

test('기록을 누르면 세트별 무게와 횟수를 보여준다', open(history(), async (page) => {
  await day(page, 22).click();
  await record(page, '스쿼트').click();
  const rows = await page.getByRole('listitem').allInnerTexts();
  assert.equal(rows.length, 6);
  assert.match(rows[5], /6세트 \(마지막\)[\s\S]*80kg[\s\S]*3회 성공/);
  await page.getByRole('button', { name: '뒤로' }).click();
  await record(page, '벤치프레스').click();
  const bench = await page.getByRole('listitem').allInnerTexts();
  assert.match(bench[0], /1세트[\s\S]*2회에서 실패/);
  assert.match(bench[0], /목표 3회/);
  assert.match(bench[1], /안 함/);
}));

test('최신 기록을 삭제하면 이전 단계로 돌아간다', open(history(), async (page) => {
  await day(page, 22).click();
  await record(page, '스쿼트').click();
  await page.getByRole('button', { name: '기록 삭제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();
  await page.getByRole('heading', { name: '12월 22일 화' }).waitFor();
  assert.equal(await record(page, '스쿼트').count(), 0);
  assert.equal(await record(page, '벤치프레스').count(), 1);
  await page.getByRole('button', { name: '운동', exact: true }).click();
  assert.match(await record(page, '스쿼트').innerText(), /2단계[\s\S]*75/);
}));

test('진행 중인 종목의 최신 기록은 삭제하지 않고 알린다', open(S.startWorkout(history(), 'squat', DAY, 'c'), async (page) => {
  await day(page, 22).click();
  await record(page, '스쿼트').click();
  await page.getByRole('button', { name: '기록 삭제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();
  assert.equal(await page.getByRole('alert').innerText(), '진행 중인 운동을 먼저 끝내 주세요.');
}));

test('달을 이동하고 오늘로 돌아온다', open(history(), async (page) => {
  await page.getByRole('button', { name: '다음 달' }).click();
  await page.getByRole('heading', { name: '2027년 1월' }).waitFor();
  await page.getByRole('button', { name: '오늘', exact: true }).click();
  await page.getByRole('heading', { name: '2026년 12월' }).waitFor();
  assert.equal(await day(page, 23).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: '이전 달' }).click();
  await page.getByRole('heading', { name: '2026년 11월' }).waitFor();
}));
