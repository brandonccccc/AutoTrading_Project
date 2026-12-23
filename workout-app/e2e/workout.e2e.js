import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, readState, NOW } from './helpers.js';
import * as S from '../js/state.js';

const planned = (stage) => S.setPlan(S.createState(), 'squat', { stage, weight: 75 });
const begin = (stage = 2) => ({ state: S.startWorkout(planned(stage), 'squat', NOW, 'a') });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const set = (page, n) => button(page, `${n} 체크`);
// 화면이 바뀐 직후의 누름은 무시되므로, 사람이 누르는 것처럼 시간을 조금 보낸다.
const pause = (page) => page.clock.runFor(500);
const resume = async (page) => {
  await page.getByRole('button', { name: /이어서 하기/ }).click();
  await pause(page);
};
const pressed = (page, n) => set(page, n).getAttribute('aria-pressed');
const timer = (page) => page.getByRole('timer').innerText();
const ALL = ['1세트', '2세트', '3세트', '4세트', '5세트', '마지막'];

test('종목을 누르면 운동이 시작되고 세트를 체크하면 타이머가 흐른다', withApp({ state: planned(2) }, async (page) => {
  await page.getByRole('button', { name: /^스쿼트/ }).click();
  await page.getByRole('heading', { name: '스쿼트 2단계' }).waitFor();
  await pause(page);
  await set(page, '1세트').click();
  assert.equal(await timer(page), '3:00');
  await page.clock.runFor(19000);
  assert.equal(await timer(page), '2:41');
  await button(page, '+10초').click();
  assert.equal(await timer(page), '2:51');
  await button(page, '-10초').click();
  assert.equal(await timer(page), '2:41');
  await button(page, '건너뛰기').click();
  assert.equal(await page.getByRole('timer').count(), 0);
}));

test('도중에 새로고침해도 체크와 타이머가 이어진다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await set(page, '2세트').click();
  await page.clock.runFor(10000);
  await page.reload();
  await resume(page);
  assert.deepEqual(await Promise.all(ALL.map((n) => pressed(page, n))), ['true', 'true', 'false', 'false', 'false', 'false']);
  assert.match(await timer(page), /^2:(50|49|48)$/);
}));

test('휴식이 끝나면 다음 세트를 전체 화면으로 알린다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await page.clock.fastForward(180000);
  const alert = page.getByRole('alertdialog');
  const text = await alert.innerText();
  for (const part of ['휴식 끝', '2세트', '75kg × 5회']) assert.ok(text.includes(part), text);
  await button(page, '세트 시작').click();
  assert.equal(await alert.count(), 0);
  assert.equal((await readState(page)).active.rest, null);
}));

test('다른 탭에 있어도 휴식 종료를 알리고 운동 화면으로 돌아온다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await button(page, '뒤로').click();
  await button(page, '달력').click();
  await page.clock.fastForward(180000);
  await button(page, '세트 시작').click();
  await page.getByRole('heading', { name: '스쿼트 2단계' }).waitFor();
}));

const countSounds = (page) => page.evaluate(() => {
  window.sounds = 0;
  const original = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () { window.sounds++; return original.call(this); };
});
const sounds = (page) => page.evaluate(() => window.sounds);

test('종료 소리는 휴식마다 한 번만 난다', withApp(begin(), async (page) => {
  await countSounds(page);
  await resume(page);
  await set(page, '1세트').click();
  assert.equal(await sounds(page), 0);
  await page.clock.fastForward(180000);
  const first = await sounds(page);
  assert.ok(first > 0);
  await page.clock.runFor(2000);
  assert.equal(await sounds(page), first);
}));

test('휴식 중에 앱을 다시 열어도 종료 소리가 난다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await page.reload();
  await countSounds(page);
  await resume(page);
  await page.clock.fastForward(180000);
  assert.ok((await sounds(page)) > 0);
}));

test('운동이 진행되는 동안에는 어느 화면에서든 화면 꺼짐을 막는다', withApp(begin(), async (page) => {
  await page.addInitScript(() => {
    window.locks = 0;
    const request = async () => {
      window.locks++;
      const lock = { released: false, async release() { if (!lock.released) { lock.released = true; window.locks--; } } };
      return lock;
    };
    Object.defineProperty(navigator, 'wakeLock', { value: { request } });
  });
  await page.reload();
  const locks = () => page.evaluate(() => window.locks);
  await resume(page);
  await set(page, '1세트').click();
  assert.equal(await locks(), 1);
  await button(page, '뒤로').click();
  assert.equal(await locks(), 1);
  await resume(page);
  await button(page, '취소').click();
  await button(page, '운동 취소').click();
  await page.getByRole('heading', { name: '오늘 할 운동' }).waitFor();
  assert.equal(await locks(), 0);
}));

test('빠르게 두 번 눌러도 다음 화면의 버튼은 눌리지 않는다', withApp({ state: planned(2) }, async (page) => {
  const box = await page.getByRole('button', { name: /^스쿼트/ }).boundingBox();
  await page.mouse.dblclick(box.x + 60, box.y + box.height / 2);
  await page.getByRole('heading', { name: '스쿼트 2단계' }).waitFor();
  assert.deepEqual(await Promise.all(ALL.map((n) => pressed(page, n))), Array(6).fill('false'));
  await pause(page);
  await set(page, '1세트').click();
  await page.clock.fastForward(180000);
  const start = await button(page, '세트 시작').boundingBox();
  await page.mouse.dblclick(start.x + start.width / 2, start.y + start.height / 2);
  assert.equal((await readState(page)).active.sets.filter((s) => s.actualReps !== null).length, 1);
}));

test('저장 오류는 아래로 스크롤해도 보인다', withApp(begin(1), async (page) => {
  await resume(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  for (const n of ['1세트', '2세트', '3세트', '4세트', '5세트', '6세트']) await set(page, n).click();
  assert.ok((await page.evaluate(() => window.scrollY)) > 0);
  const box = await page.getByRole('alert').boundingBox();
  assert.ok(box.y >= 0, `top ${box.y}`);
}));

test('모두 성공하면 다음 단계를 보여준다', withApp(begin(), async (page) => {
  await resume(page);
  for (const n of ALL) await set(page, n).click();
  await button(page, '운동 완료').click();
  const text = await page.getByRole('main').innerText();
  for (const part of ['성공', '1단계', '80kg']) assert.ok(text.includes(part), text);
  assert.equal((await readState(page)).history.length, 1);
}));

test('목표보다 적게 하면 실패하고 같은 단계를 유지한다', withApp(begin(), async (page) => {
  await resume(page);
  for (const n of ALL) await set(page, n).click();
  await button(page, '3세트 횟수').click();
  await page.getByLabel('실제로 한 횟수').fill('4');
  await button(page, '확인').click();
  await page.getByText('4회').waitFor();
  await button(page, '운동 완료').click();
  const text = await page.getByRole('main').innerText();
  for (const part of ['실패', '2단계', '75kg']) assert.ok(text.includes(part), text);
}));

test('잘못된 횟수는 저장하지 않는다', withApp(begin(), async (page) => {
  await resume(page);
  await button(page, '1세트 횟수').click();
  await page.getByLabel('실제로 한 횟수').fill('');
  await button(page, '확인').click();
  await page.getByText('0부터 99까지의 숫자를 입력해 주세요.').waitFor();
  await button(page, '돌아가기').click();
  assert.equal(await pressed(page, '1세트'), 'false');
}));

test('운동에 들어가서 중량을 바꾼다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await button(page, '중량 수정').click();
  await page.getByLabel('운동 중량 (kg)').fill('70.3');
  await button(page, '확인').click();
  await page.getByText('0.5kg 단위로 500kg까지 입력해 주세요.').waitFor();
  await page.getByLabel('운동 중량 (kg)').fill('70');
  await button(page, '확인').click();
  await page.getByText('운동 중량 70kg').waitFor();
  const rows = page.getByRole('listitem');
  assert.match(await rows.nth(0).innerText(), /75/);
  assert.match(await rows.nth(1).innerText(), /70/);
  assert.match(await rows.nth(5).innerText(), /75/);
  assert.deepEqual((await readState(page)).active.plan, { stage: 2, weight: 70 });
}));

test('버튼으로 중량을 0.5kg씩 바꾼다', withApp(begin(), async (page) => {
  await resume(page);
  await button(page, '중량 수정').click();
  const input = page.getByLabel('운동 중량 (kg)');
  await button(page, '+0.5kg').click();
  assert.equal(await input.inputValue(), '75.5');
  await button(page, '-0.5kg').click();
  await button(page, '-0.5kg').click();
  assert.equal(await input.inputValue(), '74.5');
  await button(page, '확인').click();
  await page.getByText('운동 중량 74.5kg').waitFor();
}));

test('모든 세트를 마치면 중량 수정 버튼이 없다', withApp(begin(), async (page) => {
  await resume(page);
  for (const n of ALL) await set(page, n).click();
  await button(page, '운동 완료').waitFor();
  assert.equal(await button(page, '중량 수정').count(), 0);
}));

const GUIDE = '체크하지 않은 세트에서 실제로 몇 회까지 했는지 적어 주세요.';

test('실패한 세트의 실제 횟수를 안내에 따라 적고 완료한다', withApp(begin(1), async (page) => {
  await resume(page);
  for (const n of ['1세트', '2세트', '3세트', '4세트', '5세트', '6세트', '7세트']) await set(page, n).click();
  await button(page, '여기까지만 하고 완료').click();
  await page.getByText(GUIDE).waitFor();
  assert.equal(await page.getByRole('dialog').getByRole('textbox').count(), 1);
  await page.getByLabel('마지막 75kg (목표 5회)').fill('3');
  await button(page, '완료').click();
  await page.getByRole('heading', { name: '실패' }).waitFor();
  const [session] = (await readState(page)).history;
  assert.deepEqual(session.sets.map((s) => s.actualReps), [3, 3, 3, 3, 3, 3, 3, 3]);
  assert.equal(session.success, false);
}));

test('비워 둔 세트는 하지 않은 것으로 저장한다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await button(page, '여기까지만 하고 완료').click();
  await page.getByLabel('2세트 75kg (목표 5회)').fill('4');
  await button(page, '완료').click();
  await page.getByRole('heading', { name: '실패' }).waitFor();
  assert.deepEqual((await readState(page)).history[0].sets.map((s) => s.actualReps), [5, 4, null, null, null, null]);
}));

test('안내 창에서 돌아가거나 잘못 적으면 완료하지 않는다', withApp(begin(), async (page) => {
  await resume(page);
  await set(page, '1세트').click();
  await button(page, '여기까지만 하고 완료').click();
  await page.getByLabel('2세트 75kg (목표 5회)').fill('네번');
  await button(page, '완료').click();
  await page.getByText('0부터 99까지의 숫자를 입력해 주세요.').waitFor();
  await button(page, '돌아가기').click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  const state = await readState(page);
  assert.equal(state.history.length, 0);
  assert.deepEqual(state.active.sets.map((s) => s.actualReps), [5, null, null, null, null, null]);
}));

test('확인을 거쳐 운동을 취소한다', withApp(begin(), async (page) => {
  await resume(page);
  await button(page, '취소').click();
  await page.getByText('이 운동은 저장되지 않습니다.').waitFor();
  await button(page, '운동 취소').click();
  await page.getByRole('heading', { name: '오늘 할 운동' }).waitFor();
  assert.deepEqual(await readState(page), planned(2));
}));

test('세트가 많아도 다음 세트가 타이머에 가려지지 않는다', withApp(begin(1), async (page) => {
  await resume(page);
  for (const n of ['1세트', '2세트', '3세트', '4세트', '5세트', '6세트', '7세트']) {
    await set(page, n).click();
    const next = n === '7세트' ? '마지막' : `${Number(n[0]) + 1}세트`;
    const row = await set(page, next).boundingBox();
    const panel = await page.locator('.panel').boundingBox();
    assert.ok(row.y >= 0 && row.y + row.height <= panel.y, `${next}: ${row.y + row.height} > ${panel.y}`);
  }
}));
