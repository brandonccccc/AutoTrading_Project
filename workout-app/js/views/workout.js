import { h } from '../dom.js';
import { LIFTS, WEIGHT_STEP, isValidWeight } from '../progression.js';
import { toggleSet, setReps, setWeight, changeRest, clearRest, nextSetIndex, cancelWorkout, completeWorkout } from '../state.js';
import { remainingSeconds, formatTime } from '../timer.js';

const liftName = (id) => LIFTS.find((l) => l.id === id).name;
const setName = (sets, i) => (i === sets.length - 1 ? '마지막' : `${i + 1}세트`);

const REPS_MESSAGE = '0부터 99까지의 숫자를 입력해 주세요.';

function askNumber({ title, label, value, inputmode, isValid, message, step }) {
  return new Promise((resolve) => {
    let result = null;
    const input = h('input', { id: 'number', type: 'text', inputmode, autocomplete: 'off', value });
    const error = h('p', { class: 'error', role: 'status' });
    const submit = (event) => {
      event.preventDefault();
      if (!isValid(input.value.trim())) {
        error.textContent = message;
        return;
      }
      result = Number(input.value);
      dialog.close();
    };
    const change = (delta) => () => {
      const next = Number(input.value) + delta;
      if (isValid(String(next))) input.value = String(next);
    };
    const dialog = h('dialog', { 'aria-labelledby': 'number-title' },
      h('form', { novalidate: true, onsubmit: submit },
        h('h2', { id: 'number-title' }, title),
        h('label', { for: 'number' }, label), input,
        step && h('div', { class: 'buttons steps' },
          h('button', { class: 'plain', type: 'button', onclick: change(-step) }, `-${step}kg`),
          h('button', { class: 'plain', type: 'button', onclick: change(step) }, `+${step}kg`)),
        error,
        h('div', { class: 'buttons' },
          h('button', { class: 'plain', type: 'button', onclick: () => dialog.close() }, '돌아가기'),
          h('button', { class: 'primary', type: 'submit' }, '확인'))));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();
    input.select();
  });
}

const askReps = (title, value) => askNumber({
  title, value, label: '실제로 한 횟수', inputmode: 'numeric',
  isValid: (text) => isReps(text),
  message: REPS_MESSAGE,
});

const askWeight = (value) => askNumber({
  title: '중량 수정', value, label: '운동 중량 (kg)', inputmode: 'decimal', step: WEIGHT_STEP,
  isValid: (text) => isValidWeight(Number(text)),
  message: '0.5kg 단위로 500kg까지 입력해 주세요.',
});

const isReps = (text) => /^\d{1,2}$/.test(text);

// 체크하지 않은 세트의 실제 횟수를 받아 [세트 번호, 횟수] 목록을 돌려준다. 돌아가기를 누르면 null이다.
function askMissedReps(sets) {
  return new Promise((resolve) => {
    let result = null;
    const inputs = sets.flatMap((s, i) => (s.actualReps === null
      ? [{ i, set: s, input: h('input', { id: `missed-${i}`, type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '안 함' }) }]
      : []));
    const error = h('p', { class: 'error', role: 'status' });
    const submit = (event) => {
      event.preventDefault();
      const entered = inputs.map(({ i, input }) => [i, input.value.trim()]).filter(([, text]) => text !== '');
      if (!entered.every(([, text]) => isReps(text))) {
        error.textContent = REPS_MESSAGE;
        return;
      }
      result = entered.map(([i, text]) => [i, Number(text)]);
      dialog.close();
    };
    const dialog = h('dialog', { 'aria-labelledby': 'missed-title' },
      h('form', { novalidate: true, onsubmit: submit },
        h('h2', { id: 'missed-title' }, '몇 회까지 했나요?'),
        h('p', null, h('span', null, '체크하지 않은 세트에서 실제로 몇 회까지 했는지 적어 주세요.'),
          ' 하지 않은 세트는 비워 두세요. 목표를 채우지 못한 세트가 있으면 실패로 저장됩니다.'),
        inputs.map(({ i, set, input }) => h('div', { class: 'missed-row' },
          h('label', { for: input.id }, `${setName(sets, i)} ${set.weight}kg (목표 ${set.targetReps}회)`), input)),
        error,
        h('div', { class: 'buttons' },
          h('button', { class: 'plain', type: 'button', onclick: () => dialog.close() }, '돌아가기'),
          h('button', { class: 'primary', type: 'submit' }, '완료'))));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function setRow(set, i, active, ctx) {
  const name = setName(active.sets, i);
  const done = set.actualReps !== null;
  const missed = done && set.actualReps < set.targetReps;
  const classes = ['set', done && 'done', missed && 'missed', i === nextSetIndex(active) && 'next', i === active.sets.length - 1 && 'last'];
  const toggle = () => ctx.update((s) => toggleSet(s, i, ctx.now().getTime()));
  const edit = async () => {
    const reps = await askReps(`${name} ${set.weight}kg`, set.actualReps ?? set.targetReps);
    if (reps !== null) ctx.update((s) => setReps(s, i, reps, ctx.now().getTime()));
  };
  return h('li', { class: classes.filter(Boolean).join(' ') },
    h('button', { class: 'toggle', 'aria-label': `${name} 체크`, 'aria-pressed': String(done), onclick: toggle }),
    h('span', { class: 'set-name' }, name),
    h('span', { class: 'set-weight' }, String(set.weight), h('i', null, 'kg')),
    h('button', { class: 'reps', 'aria-label': `${name} 횟수`, onclick: edit }, h('span', null, `${set.actualReps ?? set.targetReps}회`)),
    h('span', { class: 'check', 'aria-hidden': 'true' }, done && (missed ? '!' : '✓')));
}

export function render(state, ctx) {
  const { active } = state;
  const finished = nextSetIndex(active) === -1;
  const finish = async () => {
    const missed = finished ? [] : await askMissedReps(active.sets);
    if (missed === null) return;
    const record = (s) => missed.reduce((next, [i, reps]) => setReps(next, i, reps, ctx.now().getTime()), s);
    ctx.update((s) => completeWorkout(record(s)), { name: 'result', id: active.id });
  };
  const cancel = async () => {
    const ok = await ctx.ask({ title: '운동을 취소할까요?', body: '이 운동은 저장되지 않습니다.', confirmLabel: '운동 취소' });
    if (ok) ctx.update(cancelWorkout, { name: 'home' });
  };
  const editWeight = async () => {
    const weight = await askWeight(active.plan.weight);
    if (weight !== null) ctx.update((s) => setWeight(s, weight));
  };
  const adjust = (delta) => () => ctx.update((s) => changeRest(s, delta, ctx.now().getTime()));

  let panel = null;
  if (active.rest) {
    panel = h('section', { class: 'panel' },
      h('p', null, '휴식'),
      h('div', { class: 'time', role: 'timer' }, formatTime(remainingSeconds(active.rest, ctx.now().getTime()))),
      h('div', { class: 'buttons' },
        h('button', { onclick: adjust(-10) }, '-10초'),
        h('button', { onclick: adjust(10) }, '+10초'),
        h('button', { onclick: () => ctx.update(clearRest) }, '건너뛰기')));
  } else if (finished) {
    panel = h('section', { class: 'panel finish' }, h('button', { onclick: finish }, '운동 완료'));
  }

  return h('main', { class: 'workout' },
    h('header', null,
      h('button', { class: 'icon', 'aria-label': '뒤로', onclick: () => ctx.go({ name: 'home' }) }, '‹'),
      h('h1', null, `${liftName(active.lift)} ${active.plan.stage}단계`),
      h('button', { class: 'cancel', onclick: cancel }, '취소')),
    !finished && h('div', { class: 'base-weight' },
      h('span', null, '운동 중량 ', h('b', null, `${active.plan.weight}kg`)),
      h('button', { onclick: editWeight }, '중량 수정')),
    h('ol', null, active.sets.map((s, i) => setRow(s, i, active, ctx))),
    !finished && h('button', { class: 'plain', onclick: finish }, '여기까지만 하고 완료'),
    panel);
}

export function restOver(state, ctx) {
  const { active } = state;
  const i = nextSetIndex(active);
  const set = active.sets[i];
  return h('section', { class: 'rest-over', role: 'alertdialog', 'aria-label': '휴식 끝' },
    h('p', null, '휴식 끝'),
    h('strong', null, setName(active.sets, i)),
    h('p', null, `${set.weight}kg × ${set.targetReps}회`),
    h('button', { class: 'primary', onclick: () => ctx.update(clearRest, { name: 'workout' }) }, '세트 시작'));
}

export function renderResult(state, ctx) {
  const { lift, success } = state.history.find((s) => s.id === ctx.route.id);
  const next = state.progress[lift];
  return h('main', { class: 'result' },
    h('h1', { class: success ? 'ok' : 'no' }, success ? '성공' : '실패'),
    h('p', null, `다음 ${liftName(lift)}`),
    h('strong', null, `${next.stage}단계 ${next.weight}kg`),
    h('p', null, success ? '다음 단계로 넘어갑니다.' : '같은 단계를 한 번 더 합니다.'),
    h('button', { class: 'primary', onclick: () => ctx.go({ name: 'home' }) }, '확인'));
}
