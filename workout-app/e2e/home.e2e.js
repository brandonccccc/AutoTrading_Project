import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, readState, NOW } from './helpers.js';
import * as S from '../js/state.js';

const card = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}`) });

test('처음 열면 네 종목의 시작 무게를 설정하게 한다', withApp({}, async (page) => {
  await page.getByText('시작 무게 설정').first().waitFor();
  assert.equal(await page.getByText('시작 무게 설정').count(), 4);
}));

test('1RM으로 시작 무게를 계산하고 새로고침해도 유지한다', withApp({}, async (page) => {
  await card(page, '스쿼트').click();
  await page.getByLabel('1RM').fill('100');
  assert.equal(await page.getByLabel('시작 무게').inputValue(), '75');
  await page.getByRole('radio', { name: '80%' }).check();
  assert.equal(await page.getByLabel('시작 무게').inputValue(), '80');
  await page.getByRole('radio', { name: '75%' }).check();
  await page.getByRole('button', { name: '저장' }).click();
  const check = async () => {
    const text = await card(page, '스쿼트').innerText();
    for (const part of ['1단계', '75kg × 3회 × 7세트', '75kg × 5회']) assert.ok(text.includes(part), text);
  };
  await check();
  await page.reload();
  await check();
}));

test('진행 중이던 무게와 단계를 직접 입력한다', withApp({}, async (page) => {
  await card(page, '스쿼트').click();
  await page.getByLabel('시작 무게').fill('75');
  await page.getByRole('radio', { name: '2단계' }).check();
  await page.getByRole('button', { name: '저장' }).click();
  assert.match(await card(page, '스쿼트').innerText(), /80kg × 3회/);
}));

test('0.5kg 단위가 아닌 무게는 저장하지 않는다', withApp({}, async (page) => {
  await card(page, '스쿼트').click();
  await page.getByLabel('시작 무게').fill('76.3');
  await page.getByRole('button', { name: '저장' }).click();
  await page.getByText('0.5kg 단위로 입력해 주세요.').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('workout-app')), null);
}));

test('저장에 실패하면 알리고 화면의 내용은 유지한다', withApp({}, async (page) => {
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await card(page, '스쿼트').click();
  await page.getByLabel('시작 무게').fill('75');
  await page.getByRole('button', { name: '저장' }).click();
  assert.equal(await page.getByRole('alert').innerText(), '저장하지 못했습니다. 저장 공간을 확인해 주세요.');
  assert.match(await card(page, '스쿼트').innerText(), /75kg × 3회 × 7세트/);
}));

test('손상된 기록은 보관하고 알린다', withApp({ raw: '{깨짐' }, async (page) => {
  assert.equal(await page.getByRole('alert').innerText(), '저장된 기록을 읽지 못했습니다. 원본은 따로 보관했습니다.');
  assert.equal(await page.evaluate(() => localStorage.getItem('workout-app:corrupt')), '{깨짐');
}));

const planned = S.setPlan(S.createState(), 'squat', { stage: 2, weight: 75 });

test('설정에서 휴식 시간과 계획을 바꾼다', withApp({ state: planned }, async (page) => {
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByText('3:00').waitFor();
  await page.getByRole('button', { name: '휴식 10초 줄이기' }).click();
  await page.getByText('2:50').waitFor();
  assert.equal((await readState(page)).restSeconds, 170);
  await page.getByRole('button', { name: '휴식 10초 늘리기' }).click();
  await page.getByText('3:00').waitFor();
  await card(page, '스쿼트').click();
  assert.equal(await page.getByLabel('시작 무게').inputValue(), '75');
  await page.getByLabel('시작 무게').fill('80');
  await page.getByRole('button', { name: '저장' }).click();
  await page.getByRole('heading', { name: '설정' }).waitFor();
  assert.deepEqual((await readState(page)).progress.squat, { stage: 2, weight: 80, sessionId: null });
}));

test('설정에서 종목별 증량 무게를 바꾼다', withApp({ state: planned }, async (page) => {
  await page.getByRole('button', { name: '설정', exact: true }).click();
  const value = (name) => page.getByRole('group', { name: `${name} 증량 무게` }).locator('.step-value').innerText();
  assert.deepEqual(await Promise.all(['스쿼트', '벤치프레스', '데드리프트', '오버헤드프레스'].map(value)), ['5kg', '2.5kg', '5kg', '2.5kg']);
  await page.getByRole('button', { name: '증량 줄이기: 스쿼트' }).click();
  assert.equal(await value('스쿼트'), '2.5kg');
  assert.equal(await page.getByRole('button', { name: '증량 줄이기: 스쿼트' }).isDisabled(), true);
  await page.getByRole('button', { name: '증량 늘리기: 벤치프레스' }).click();
  assert.equal(await value('벤치프레스'), '5kg');
  await page.reload();
  assert.match(await card(page, '스쿼트').innerText(), /77\.5kg × 3회/);
}));

test('진행 중인 종목은 설정에서 바꿀 수 없다', withApp({ state: S.startWorkout(planned, 'squat', NOW, 'a') }, async (page) => {
  await page.getByRole('button', { name: '설정', exact: true }).click();
  assert.equal(await card(page, '스쿼트').isDisabled(), true);
  assert.match(await card(page, '스쿼트').innerText(), /운동 중/);
  assert.equal(await page.getByRole('button', { name: '증량 늘리기: 스쿼트' }).isDisabled(), true);
}));
