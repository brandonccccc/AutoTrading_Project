import { h, ask } from './dom.js';
import { load, save } from './storage.js';
import { remainingSeconds, formatTime } from './timer.js';
import { nextSetIndex } from './state.js';
import { beep, keepAwake, unlockSound } from './device.js';
import * as home from './views/home.js';
import * as workout from './views/workout.js';
import * as calendar from './views/calendar.js';
import * as settings from './views/settings.js';

const VIEWS = {
  home: home.render,
  workout: workout.render,
  result: workout.renderResult,
  calendar: calendar.render,
  session: calendar.renderSession,
  settings: settings.render,
  setup: settings.renderSetup,
};
const TABS = [['home', '운동'], ['calendar', '달력'], ['settings', '설정']];

const root = document.getElementById('app');
const notice = document.getElementById('notice');
const loaded = load(localStorage);
let state = loaded.state;
let route = { name: 'home' };
let shownNext = null; // 마지막으로 스크롤해서 보여준 세트
let changedAt = 0; // 화면을 바꾼 시각
let lastTap = null; // 마지막으로 누른 위치
let beepedFor = null; // 이미 소리를 낸 휴식의 종료 시각

function showNotice(text) {
  notice.replaceChildren(...(text ? [h('p', { role: 'alert' }, text)] : []));
}

const ctx = {
  get route() { return route; },
  now: () => new Date(),
  ask,
  showNotice,
  go(next) {
    route = next;
    changedAt = Date.now();
    shownNext = null;
    window.scrollTo(0, 0);
    render();
  },
  update(change, next) {
    state = change(state);
    showNotice(save(localStorage, state) ? '' : '저장하지 못했습니다. 저장 공간을 확인해 주세요.');
    if (next) ctx.go(next);
    else render();
  },
};

function tabs() {
  return h('nav', null, TABS.map(([name, label]) =>
    h('button', { 'aria-current': route.name === name && 'page', onclick: () => ctx.go({ name }) }, label)));
}

function scrollToNextSet() {
  const next = route.name === 'workout' ? nextSetIndex(state.active) : null;
  if (next !== shownNext) root.querySelector('.set.next')?.scrollIntoView({ block: 'center' });
  shownNext = next;
}

function render() {
  const showTabs = TABS.some(([name]) => name === route.name);
  root.replaceChildren(VIEWS[route.name](state, ctx), ...(showTabs ? [tabs()] : []));
  scrollToNextSet();
  keepAwake(Boolean(state.active));
  tick();
}

// 화면 전체를 다시 그리지 않고 타이머 글자와 휴식 종료 알림만 갱신한다.
function tick() {
  const rest = state.active?.rest;
  if (!rest) return;
  const left = remainingSeconds(rest, Date.now());
  const time = root.querySelector('.time');
  if (time) time.textContent = formatTime(left);
  if (left > 0 || root.querySelector('.rest-over')) return;
  root.append(workout.restOver(state, ctx));
  if (beepedFor !== rest.endsAt) beep();
  beepedFor = rest.endsAt;
}

// 빠르게 두 번 눌렀을 때, 두 번째 누름이 새로 바뀐 화면의 버튼에 전달되지 않게 한다.
function isAccidentalTap({ detail, clientX: x, clientY: y }) {
  const previous = lastTap;
  if (detail === 0) return false; // 키보드나 화면 읽기 기능으로 누른 경우
  lastTap = { x, y };
  return previous !== null && Date.now() - changedAt < 400 && Math.hypot(x - previous.x, y - previous.y) < 40;
}

document.addEventListener('click', (event) => {
  if (isAccidentalTap(event)) {
    event.preventDefault();
    event.stopPropagation();
  } else if (state.active) unlockSound();
}, true);

setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  tick();
  keepAwake(Boolean(state.active));
});

render();
if (loaded.corrupt) showNotice('저장된 기록을 읽지 못했습니다. 원본은 따로 보관했습니다.');

function offerUpdate(worker) {
  const apply = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage('update');
  };
  document.getElementById('update').replaceChildren(
    h('p', { role: 'status' }, '새 버전이 있습니다.'), h('button', { onclick: apply }, '업데이트'));
}

async function watchUpdates() {
  const registration = await navigator.serviceWorker.register('sw.js');
  // 처음 설치할 때는 controller가 없으므로 알리지 않는다.
  const check = () => {
    if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
  };
  registration.addEventListener('updatefound', () => registration.installing.addEventListener('statechange', check));
  check();
  // iOS는 앱을 다시 열어도 새로 불러오지 않고 이어서 보여주므로, 돌아올 때마다 새 버전을 확인한다.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}

if (navigator.serviceWorker) watchUpdates().catch(() => {});
navigator.storage?.persist?.().catch(() => {});
