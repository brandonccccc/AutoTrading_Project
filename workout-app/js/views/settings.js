import { h } from '../dom.js';
import { LIFTS, INCREMENT_STEP, MAX_INCREMENT, startWeight, isValidWeight } from '../progression.js';
import { REST_MIN, REST_MAX, setIncrement, setPlan, setRestSeconds } from '../state.js';
import { formatTime } from '../timer.js';
import { localDate } from '../dates.js';
import { exportBackup, parseBackup } from '../storage.js';
import { shareFile } from '../device.js';

function stepper({ group, label, value, down, up }) {
  return h('div', { class: 'item', role: 'group', 'aria-label': group },
    label && h('b', { class: 'step-label' }, label),
    h('button', { class: 'step', 'aria-label': down.name, disabled: down.disabled, onclick: down.onclick }, '−'),
    h('b', { class: 'step-value' }, value),
    h('button', { class: 'step', 'aria-label': up.name, disabled: up.disabled, onclick: up.onclick }, '+'));
}

export function render(state, ctx) {
  const lifts = LIFTS.map(({ id, name }) => {
    const plan = state.progress[id];
    const busy = state.active?.lift === id;
    const value = plan ? `${plan.stage}단계 ${plan.weight}kg` : '설정 안 함';
    return h('button', { class: 'item', disabled: busy, onclick: () => ctx.go({ name: 'setup', lift: id, from: 'settings' }) },
      h('b', null, name), h('span', null, busy ? `${value} · 운동 중` : value));
  });
  const increments = LIFTS.map(({ id, name }) => {
    const busy = state.active?.lift === id;
    const value = state.increments[id];
    const change = (delta) => () => ctx.update((s) => setIncrement(s, id, s.increments[id] + delta));
    return stepper({
      group: `${name} 증량 무게`, label: name, value: `${value}kg`,
      down: { name: `증량 줄이기: ${name}`, disabled: busy || value <= INCREMENT_STEP, onclick: change(-INCREMENT_STEP) },
      up: { name: `증량 늘리기: ${name}`, disabled: busy || value >= MAX_INCREMENT, onclick: change(INCREMENT_STEP) },
    });
  });
  const rest = state.restSeconds;
  const step = (delta) => () => ctx.update((s) => setRestSeconds(s, Math.min(REST_MAX, Math.max(REST_MIN, s.restSeconds + delta))));
  const exportFile = async () => {
    try {
      await shareFile(`workout-backup-${localDate(ctx.now())}.json`, exportBackup(state));
    } catch {
      ctx.showNotice('백업 파일을 내보내지 못했습니다.');
    }
  };
  const importFile = async (event) => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      const ok = await ctx.ask({ title: '백업을 불러올까요?', body: '현재 기록이 모두 백업 내용으로 바뀝니다.', confirmLabel: '불러오기' });
      if (ok) ctx.update(() => backup);
    } catch (error) {
      ctx.showNotice(error.message);
    }
    input.value = '';
  };
  return h('main', null,
    h('h1', null, '설정'),
    h('h2', null, '종목별 현재 무게'),
    lifts,
    h('h2', null, '종목별 증량 무게'),
    increments,
    h('h2', null, '휴식 시간'),
    stepper({
      group: '휴식 시간', value: formatTime(rest),
      down: { name: '휴식 10초 줄이기', disabled: rest <= REST_MIN, onclick: step(-10) },
      up: { name: '휴식 10초 늘리기', disabled: rest >= REST_MAX, onclick: step(10) },
    }),
    h('h2', null, '백업'),
    h('button', { class: 'item', onclick: exportFile }, h('b', null, '백업 내보내기')),
    h('label', { class: 'item file' }, h('b', null, '백업 불러오기'),
      h('input', { type: 'file', accept: '.json,application/json', onchange: importFile })),
    h('p', { class: 'hint' }, '기록은 이 기기에만 저장됩니다. 홈 화면에서 앱을 지우면 기록도 사라지므로 가끔 백업해 주세요.'));
}

function radios(name, options, selected, onchange) {
  return h('div', { class: 'choices' }, options.map(([value, label]) =>
    h('label', null, h('input', { type: 'radio', name, value, checked: value === selected, onchange }), h('span', null, label))));
}

export function renderSetup(state, ctx) {
  const { lift, from } = ctx.route;
  const plan = state.progress[lift];
  const checked = (name) => Number(form.querySelector(`[name=${name}]:checked`).value);
  const back = () => ctx.go({ name: from });

  const oneRm = h('input', { id: 'one-rm', type: 'text', inputmode: 'decimal', autocomplete: 'off', oninput: calculate });
  const weight = h('input', { id: 'weight', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: plan?.weight });
  const error = h('p', { class: 'error', role: 'status' });

  function calculate() {
    const max = Number(oneRm.value);
    if (max > 0) weight.value = String(startWeight(max, checked('percent')));
  }
  function submit(event) {
    event.preventDefault();
    const value = Number(weight.value);
    if (!isValidWeight(value)) {
      error.textContent = '0.5kg 단위로 입력해 주세요.';
      return;
    }
    ctx.update((s) => setPlan(s, lift, { stage: checked('stage'), weight: value }), { name: from });
  }

  const form = h('form', { novalidate: true, onsubmit: submit },
    h('h2', null, '1RM으로 계산 (선택)'),
    h('label', { for: 'one-rm' }, '1RM (kg)'), oneRm,
    radios('percent', [[70, '70%'], [75, '75%'], [80, '80%']], 75, calculate),
    h('h2', null, '시작할 무게와 단계'),
    h('label', { for: 'weight' }, '시작 무게 (kg)'), weight, error,
    radios('stage', [[1, '1단계'], [2, '2단계']], plan?.stage ?? 1),
    h('p', { class: 'hint' }, '이미 증량 중이라면 현재 무게와 단계를 그대로 입력하세요.'),
    h('button', { class: 'primary', type: 'submit' }, '저장'));

  return h('main', { class: 'no-tabs' },
    h('header', null,
      h('button', { class: 'icon', 'aria-label': '뒤로', onclick: back }, '‹'),
      h('h1', null, LIFTS.find((l) => l.id === lift).name),
      h('span', { class: 'icon' })),
    form);
}
