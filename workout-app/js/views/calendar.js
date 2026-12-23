import { h } from '../dom.js';
import { LIFTS } from '../progression.js';
import { localDate, monthGrid, addMonth } from '../dates.js';
import { sessionsOn, deleteSession } from '../state.js';

const WEEKDAYS = [...'일월화수목금토'];
const liftName = (id) => LIFTS.find((l) => l.id === id).name;
const outcome = (success) => h('em', { class: success ? 'ok' : 'no' }, success ? '성공' : '실패');

function dayLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}`;
}

function monthOf(date) {
  const [year, month] = date.split('-').map(Number);
  return { year, month };
}

export function render(state, ctx) {
  const today = localDate(ctx.now());
  const selected = ctx.route.date ?? today;
  const { year, month } = ctx.route.month ?? monthOf(selected);
  const trained = new Set(state.history.map((s) => s.date));
  const show = (date, to) => ctx.go({ name: 'calendar', date, month: to });
  const move = (delta) => () => show(selected, addMonth({ year, month }, delta));

  const days = monthGrid(year, month).map(({ date, day, inMonth }) =>
    h('button', {
      class: ['day', !inMonth && 'out', date === selected && 'selected', date === today && 'today'].filter(Boolean).join(' '),
      'aria-label': `${dayLabel(date)}${trained.has(date) ? ', 운동함' : ''}`,
      'aria-pressed': String(date === selected),
      onclick: () => show(date, monthOf(date)),
    }, h('span', null, String(day)), trained.has(date) && h('u')));

  const sessions = sessionsOn(state, selected);
  const records = sessions.map((s) =>
    h('button', { class: 'record', onclick: () => ctx.go({ name: 'session', id: s.id, date: selected, month: { year, month } }) },
      h('span', { class: 'record-name' }, h('b', null, liftName(s.lift)), h('small', null, `${s.plan.stage}단계`)),
      h('strong', null, `${s.plan.weight}kg`),
      outcome(s.success)));

  return h('main', { class: 'calendar' },
    h('header', null,
      h('button', { class: 'icon', 'aria-label': '이전 달', onclick: move(-1) }, '‹'),
      h('h1', null, `${year}년 ${month}월`),
      h('button', { class: 'today-button', onclick: () => show(today, monthOf(today)) }, '오늘'),
      h('button', { class: 'icon', 'aria-label': '다음 달', onclick: move(1) }, '›')),
    h('div', { class: 'grid' }, WEEKDAYS.map((w) => h('span', { class: 'weekday' }, w)), days),
    h('section', { class: 'records' },
      h('h2', null, dayLabel(selected)),
      records.length ? records : h('p', { class: 'hint' }, '운동 기록이 없습니다.')));
}

function setResult({ actualReps, targetReps }) {
  if (actualReps !== null && actualReps >= targetReps) return h('span', { class: 'ok' }, `${actualReps}회 성공`);
  return h('span', { class: 'no' },
    actualReps === null ? '안 함' : `${actualReps}회에서 실패`,
    h('small', null, `목표 ${targetReps}회`));
}

export function renderSession(state, ctx) {
  const { id, date, month } = ctx.route;
  const session = state.history.find((s) => s.id === id);
  const back = { name: 'calendar', date, month };
  const remove = async () => {
    const ok = await ctx.ask({
      title: '기록을 삭제할까요?',
      body: '이 종목의 가장 최근 기록이라면 단계와 무게도 운동하기 전으로 돌아갑니다.',
      confirmLabel: '삭제',
    });
    if (!ok) return;
    try {
      ctx.update((s) => deleteSession(s, id), back);
    } catch (error) {
      ctx.showNotice(error.message);
    }
  };
  const last = session.sets.length - 1;
  return h('main', { class: 'no-tabs' },
    h('header', null,
      h('button', { class: 'icon', 'aria-label': '뒤로', onclick: () => ctx.go(back) }, '‹'),
      h('h1', null, `${liftName(session.lift)} ${session.plan.stage}단계`),
      h('span', { class: 'icon' })),
    h('p', { class: 'session-date' }, `${dayLabel(session.date)} `, outcome(session.success)),
    h('ol', null, session.sets.map((s, i) => h('li', { class: 'item' },
      h('span', null, `${i + 1}세트${i === last ? ' (마지막)' : ''}`),
      h('b', null, `${s.weight}kg`),
      setResult(s)))),
    h('button', { class: 'plain danger', onclick: remove }, '기록 삭제'));
}
