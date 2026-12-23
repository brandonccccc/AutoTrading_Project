import { h } from '../dom.js';
import { LIFTS } from '../progression.js';
import { toggleSet, setReps, changeRest, clearRest, nextSetIndex, cancelWorkout, completeWorkout } from '../state.js';
import { remainingSeconds, formatTime } from '../timer.js';
import { unlockSound } from '../device.js';

const liftName = (id) => LIFTS.find((l) => l.id === id).name;
const setName = (sets, i) => (i === sets.length - 1 ? '마지막' : `${i + 1}세트`);

function askReps(name, value) {
  return new Promise((resolve) => {
    let result = null;
    const input = h('input', { id: 'reps', type: 'text', inputmode: 'numeric', autocomplete: 'off', value });
    const error = h('p', { class: 'error', role: 'status' });
    const submit = (event) => {
      event.preventDefault();
      if (!/^\d{1,2}$/.test(input.value.trim())) {
        error.textContent = '0부터 99까지의 숫자를 입력해 주세요.';
        return;
      }
      result = Number(input.value);
      dialog.close();
    };
    const dialog = h('dialog', { 'aria-labelledby': 'reps-title' },
      h('form', { novalidate: true, onsubmit: submit },
        h('h2', { id: 'reps-title' }, name),
        h('label', { for: 'reps' }, '실제로 한 횟수'), input, error,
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

function setRow(set, i, active, ctx) {
  const name = setName(active.sets, i);
  const done = set.actualReps !== null;
  const missed = done && set.actualReps < set.targetReps;
  const classes = ['set', done && 'done', missed && 'missed', i === nextSetIndex(active) && 'next', i === active.sets.length - 1 && 'last'];
  const toggle = () => {
    unlockSound();
    ctx.update((s) => toggleSet(s, i, ctx.now().getTime()));
  };
  const edit = async () => {
    unlockSound();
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
    if (!finished) {
      const ok = await ctx.ask({ title: '여기까지만 할까요?', body: '체크하지 않은 세트가 있어 실패로 저장됩니다.', confirmLabel: '완료' });
      if (!ok) return;
    }
    ctx.update(completeWorkout, { name: 'result', id: active.id });
  };
  const cancel = async () => {
    const ok = await ctx.ask({ title: '운동을 취소할까요?', body: '이 운동은 저장되지 않습니다.', confirmLabel: '운동 취소' });
    if (ok) ctx.update(cancelWorkout, { name: 'home' });
  };
  const adjust = (delta) => () => ctx.update((s) => changeRest(s, delta, ctx.now().getTime()));

  let panel = null;
  if (active.rest) {
    panel = h('section', { class: 'panel' },
      h('p', null, '휴식'),
      h('div', { class: 'time', role: 'timer' }, formatTime(remainingSeconds(active.rest, ctx.now().getTime()))),
      h('div', { class: 'buttons' },
        h('button', { onclick: adjust(-30) }, '-30초'),
        h('button', { onclick: adjust(30) }, '+30초'),
        h('button', { onclick: () => ctx.update(clearRest) }, '건너뛰기')));
  } else if (finished) {
    panel = h('section', { class: 'panel finish' }, h('button', { onclick: finish }, '운동 완료'));
  }

  return h('main', { class: 'workout' },
    h('header', null,
      h('button', { class: 'icon', 'aria-label': '뒤로', onclick: () => ctx.go({ name: 'home' }) }, '‹'),
      h('h1', null, `${liftName(active.lift)} ${active.plan.stage}단계`),
      h('button', { class: 'cancel', onclick: cancel }, '취소')),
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
