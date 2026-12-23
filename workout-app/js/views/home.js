import { h } from '../dom.js';
import { LIFTS, buildSets } from '../progression.js';
import { startWorkout } from '../state.js';

function planLines(plan, increment) {
  const sets = buildSets(plan, increment);
  const [first, last] = [sets[0], sets.at(-1)];
  return [
    h('span', { class: 'detail' }, `${first.weight}kg × ${first.targetReps}회 × ${sets.length - 1}세트`),
    h('span', { class: 'detail' }, `마지막 ${last.weight}kg × ${last.targetReps}회`),
  ];
}

const newId = (now) => crypto.randomUUID?.() ?? String(now.getTime());

export function render(state, ctx) {
  const { active } = state;
  const start = (lift) => () => {
    const now = ctx.now();
    ctx.update((s) => startWorkout(s, lift, now, newId(now)), { name: 'workout' });
  };
  const cards = LIFTS.map(({ id, name }) => {
    const plan = state.progress[id];
    if (!plan) {
      return h('button', { class: 'card', onclick: () => ctx.go({ name: 'setup', lift: id, from: 'home' }) },
        h('span', { class: 'row' }, h('b', null, name)),
        h('span', { class: 'link' }, '시작 무게 설정'));
    }
    return h('button', { class: 'card', disabled: Boolean(active), onclick: start(id) },
      h('span', { class: 'row' }, h('b', null, name), h('b', { class: 'stage' }, `${plan.stage}단계`)),
      h('span', { class: 'weight' }, String(plan.weight), h('i', null, 'kg')),
      planLines(plan, state.increments[id]));
  });
  return h('main', null, h('h1', null, '오늘 할 운동'),
    active && h('button', { class: 'resume', onclick: () => ctx.go({ name: 'workout' }) },
      h('b', null, '이어서 하기'),
      h('span', null, `${LIFTS.find((l) => l.id === active.lift).name} ${active.plan.stage}단계`)),
    cards);
}
