import { LIFTS, buildSets, isSuccess, isValidIncrement, isValidWeight, nextPlan } from './progression.js';
import { startRest, adjustRest } from './timer.js';
import { localDate } from './dates.js';

export const REST_MIN = 30;
export const REST_MAX = 600;

export const defaultIncrements = () => Object.fromEntries(LIFTS.map((l) => [l.id, l.defaultIncrement]));

export function createState() {
  return {
    version: 1,
    restSeconds: 180,
    increments: defaultIncrements(),
    progress: Object.fromEntries(LIFTS.map((l) => [l.id, null])),
    history: [],
    active: null,
  };
}

const withProgress = (state, lift, value) => ({ ...state, progress: { ...state.progress, [lift]: value } });

export function setPlan(state, lift, { stage, weight }) {
  if (state.active?.lift === lift) throw new Error('진행 중인 종목의 계획은 바꿀 수 없습니다.');
  // sessionId가 null이면 직접 정한 값이므로, 기록을 삭제해도 되돌리지 않는다.
  return withProgress(state, lift, { stage, weight, sessionId: null });
}

export function setRestSeconds(state, seconds) {
  if (!Number.isInteger(seconds) || seconds < REST_MIN || seconds > REST_MAX) throw new RangeError('휴식 시간 범위 오류');
  return { ...state, restSeconds: seconds };
}

export function setIncrement(state, lift, increment) {
  if (!isValidIncrement(increment)) throw new RangeError('증량 무게 범위 오류');
  if (state.active?.lift === lift) throw new Error('진행 중인 종목의 증량 무게는 바꿀 수 없습니다.');
  return { ...state, increments: { ...state.increments, [lift]: increment } };
}

export function startWorkout(state, lift, now, id) {
  if (state.active) return state;
  const before = state.progress[lift];
  const plan = { stage: before.stage, weight: before.weight };
  return {
    ...state,
    active: { id, lift, date: localDate(now), startedAt: now.getTime(), plan, sets: buildSets(plan, state.increments[lift]), before, rest: null },
  };
}

// 이미 완료한 세트는 실제로 든 무게이므로 그대로 두고, 남은 세트만 바꾼다.
export function setWeight(state, weight) {
  if (!isValidWeight(weight)) throw new RangeError('무게 범위 오류');
  const { active } = state;
  const plan = { ...active.plan, weight };
  const planned = buildSets(plan, state.increments[active.lift]);
  const sets = active.sets.map((s, i) => (s.actualReps === null ? planned[i] : s));
  return { ...state, active: { ...active, plan, sets } };
}

export function cancelWorkout(state) {
  return { ...state, active: null };
}

export function completeWorkout(state) {
  if (!state.active) return state;
  const { rest, ...session } = state.active;
  const success = isSuccess(session.sets);
  return {
    ...withProgress(state, session.lift, { ...nextPlan(session.plan, success, state.increments[session.lift]), sessionId: session.id }),
    history: [...state.history, { ...session, success }],
    active: null,
  };
}

export function nextSetIndex(active) {
  return active.sets.findIndex((s) => s.actualReps === null);
}

function recordSet(state, index, actualReps, nowMs) {
  const { active } = state;
  const wasDone = active.sets[index].actualReps !== null;
  const next = { ...active, sets: active.sets.map((s, i) => (i === index ? { ...s, actualReps } : s)) };
  if (actualReps === null) next.rest = null;
  else if (!wasDone) {
    const finished = index === active.sets.length - 1 || nextSetIndex(next) === -1;
    next.rest = finished ? null : startRest(nowMs, state.restSeconds);
  }
  return { ...state, active: next };
}

export function toggleSet(state, index, nowMs) {
  const set = state.active.sets[index];
  return recordSet(state, index, set.actualReps === null ? set.targetReps : null, nowMs);
}

export function setReps(state, index, reps, nowMs) {
  if (!Number.isInteger(reps) || reps < 0 || reps > 99) throw new RangeError('횟수 범위 오류');
  return recordSet(state, index, reps, nowMs);
}

export function changeRest(state, deltaSeconds, nowMs) {
  if (!state.active?.rest) return state;
  return { ...state, active: { ...state.active, rest: adjustRest(state.active.rest, deltaSeconds, nowMs) } };
}

export function clearRest(state) {
  if (!state.active) return state;
  return { ...state, active: { ...state.active, rest: null } };
}

export function deleteSession(state, id) {
  const session = state.history.find((s) => s.id === id);
  if (!session) return state;
  const isLatest = state.progress[session.lift]?.sessionId === id;
  if (isLatest && state.active?.lift === session.lift) throw new Error('진행 중인 운동을 먼저 끝내 주세요.');
  const next = { ...state, history: state.history.filter((s) => s.id !== id) };
  return isLatest ? withProgress(next, session.lift, session.before) : next;
}

export function sessionsOn(state, date) {
  return state.history.filter((s) => s.date === date);
}
