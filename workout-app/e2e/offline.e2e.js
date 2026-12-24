import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { withApp, readState, NOW } from './helpers.js';
import * as S from '../js/state.js';

const planned = S.setPlan(S.createState(), 'squat', { stage: 2, weight: 75 });
const saved = S.completeWorkout(S.startWorkout(planned, 'squat', NOW, 'a'));
const settings = (page) => page.getByRole('button', { name: '설정', exact: true }).click();
const upload = (page, text) =>
  page.getByLabel('백업 불러오기').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
async function workerReady(page) {
  const active = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  for (let i = 0; i < 50; i++) {
    if (await active()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('서비스 워커가 준비되지 않았습니다.');
}

test('백업 파일을 내보낸다', withApp({ state: saved }, async (page) => {
  await settings(page);
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '백업 내보내기' }).click();
  const download = await waiting;
  assert.equal(download.suggestedFilename(), 'workout-backup-2026-12-23.json');
  assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')), saved);
}));

test('공유 창을 닫아도 오류로 처리하지 않는다', withApp({ state: saved }, async (page) => {
  await page.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async () => { window.shared = true; throw new DOMException('closed', 'AbortError'); };
  });
  await settings(page);
  await page.getByRole('button', { name: '백업 내보내기' }).click();
  await page.waitForFunction(() => window.shared);
  assert.equal(await page.getByRole('alert').count(), 0);
}));

test('확인을 거쳐 백업을 불러온다', withApp({}, async (page) => {
  await settings(page);
  await upload(page, JSON.stringify(saved));
  await page.getByText('현재 기록이 모두 백업 내용으로 바뀝니다.').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('workout-app')), null);
  await page.getByRole('button', { name: '불러오기', exact: true }).click();
  await page.getByText('2단계 75kg').waitFor();
  assert.deepEqual(await readState(page), saved);
}));

test('잘못된 백업은 거부하고 기존 기록을 유지한다', withApp({ state: saved }, async (page) => {
  await settings(page);
  await upload(page, '{"version":1}');
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('alert').innerText(), '올바른 백업 파일이 아닙니다.');
  assert.deepEqual(await readState(page), saved);
}));

test('인터넷이 없어도 앱이 열린다', withApp({ state: saved }, async (page, context) => {
  await workerReady(page);
  await context.setOffline(true);
  const online = await page.evaluate(() => fetch('not-cached').then(() => true, () => false));
  assert.equal(online, false);
  await page.reload();
  await page.getByRole('heading', { name: '오늘 할 운동' }).waitFor();
  await page.getByRole('button', { name: /^스쿼트/ }).waitFor();
}));

test('서비스 워커가 모든 앱 파일을 보관한다', withApp({}, async (page) => {
  await workerReady(page);
  const root = new URL('..', import.meta.url);
  const scripts = (await readdir(new URL('js', root), { recursive: true })).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);
  const files = ['./', 'styles.css', 'manifest.webmanifest', 'icons/icon-180.png', ...scripts];
  const missing = await page.evaluate(async (list) => {
    const hits = await Promise.all(list.map((f) => caches.match(f)));
    return list.filter((_, i) => !hits[i]);
  }, files);
  assert.deepEqual(missing, []);
}));

test('신호가 약해도 앱이 바로 열린다', withApp({ state: saved }, async (page, _, server) => {
  await workerReady(page);
  server.hanging = true;
  await page.reload({ waitUntil: 'commit' });
  await page.getByRole('heading', { name: '오늘 할 운동' }).waitFor({ timeout: 1500 });
}));

// 새 버전을 배포한 것처럼 서버의 파일을 바꾼다.
async function deploy(server) {
  const root = new URL('..', import.meta.url);
  const [worker, html] = await Promise.all(['sw.js', 'index.html'].map((f) => readFile(new URL(f, root), 'utf8')));
  server.newer = {
    'sw.js': worker.replace(/VERSION = '\w+'/, "VERSION = 'newer'"),
    'index.html': html.replace('<title>증량 기록', '<title>새 버전'),
  };
}
const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('앱으로 돌아오면 새 버전을 찾아 버튼으로 바로 적용한다', withApp({ state: saved }, async (page, _, server) => {
  await workerReady(page);
  assert.equal(await page.getByRole('button', { name: '업데이트' }).count(), 0);
  await deploy(server);
  await comeBack(page);
  await page.getByText('새 버전이 있습니다.').waitFor();
  assert.equal(await page.title(), '증량 기록');
  await page.getByRole('button', { name: '업데이트' }).click();
  await page.waitForFunction(() => document.title === '새 버전', null, { polling: 100 });
  assert.deepEqual(await readState(page), saved);
}));

test('업데이트를 미룬 뒤 앱을 다시 열어도 알려준다', withApp({ state: saved }, async (page, _, server) => {
  await workerReady(page);
  await deploy(server);
  await page.reload();
  await page.getByText('새 버전이 있습니다.').waitFor();
  await page.reload();
  await page.getByText('새 버전이 있습니다.').waitFor();
}));
