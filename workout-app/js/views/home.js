import { h } from '../dom.js';
import { LIFTS, buildSets } from '../progression.js';

function planLines(plan) {
  const sets = buildSets(plan);
  const [first, last] = [sets[0], sets.at(-1)];
  return [
    h('span', { class: 'detail' }, `${first.weight}kg × ${first.targetReps}회 × ${sets.length - 1}세트`),
    h('span', { class: 'detail' }, `마지막 ${last.weight}kg × ${last.targetReps}회`),
  ];
}

export function render(state, ctx) {
  const cards = LIFTS.map(({ id, name }) => {
    const plan = state.progress[id];
    if (!plan) {
      return h('button', { class: 'card', onclick: () => ctx.go({ name: 'setup', lift: id, from: 'home' }) },
        h('span', { class: 'row' }, h('b', null, name)),
        h('span', { class: 'link' }, '시작 무게 설정'));
    }
    return h('button', { class: 'card' },
      h('span', { class: 'row' }, h('b', null, name), h('b', { class: 'stage' }, `${plan.stage}단계`)),
      h('span', { class: 'weight' }, String(plan.weight), h('i', null, 'kg')),
      planLines(plan));
  });
  return h('main', null, h('h1', null, '오늘 할 운동'), cards);
}
