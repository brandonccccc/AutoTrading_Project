import { h, ask } from './dom.js';
import { load, save } from './storage.js';
import * as home from './views/home.js';
import * as calendar from './views/calendar.js';
import * as settings from './views/settings.js';

const VIEWS = {
  home: home.render,
  calendar: calendar.render,
  settings: settings.render,
  setup: settings.renderSetup,
};
const TABS = [['home', '운동'], ['calendar', '달력'], ['settings', '설정']];

const root = document.getElementById('app');
const notice = document.getElementById('notice');
const loaded = load(localStorage);
let state = loaded.state;
let route = { name: 'home' };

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
    render();
    window.scrollTo(0, 0);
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

function render() {
  const showTabs = TABS.some(([name]) => name === route.name);
  root.replaceChildren(VIEWS[route.name](state, ctx), ...(showTabs ? [tabs()] : []));
}

render();
if (loaded.corrupt) showNotice('저장된 기록을 읽지 못했습니다. 원본은 따로 보관했습니다.');
