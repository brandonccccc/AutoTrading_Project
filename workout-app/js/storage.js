import { LIFTS, MIN_WEIGHT, WEIGHT_STEP, isValidIncrement } from './progression.js';
import { REST_MIN, REST_MAX, createState, defaultIncrements } from './state.js';
import { localDate } from './dates.js';

export const KEY = 'workout-app';
export const CORRUPT_KEY = 'workout-app:corrupt';

const LIFT_IDS = LIFTS.map((l) => l.id);
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && v !== '';
const isReps = (v) => Number.isInteger(v) && v >= 0 && v <= 99;
// 입력 화면과 달리 상한이 없다. 규칙에 따라 500kg을 넘게 증량한 기록도 읽어야 한다.
const isWeight = (v) => Number.isFinite(v) && v >= MIN_WEIGHT && Number.isInteger(v / WEIGHT_STEP);
const isPlan = (v) => isObject(v) && (v.stage === 1 || v.stage === 2) && isWeight(v.weight);
const isProgress = (v) => isPlan(v) && (v.sessionId === null || isId(v.sessionId));

function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  return localDate(new Date(y, m - 1, d)) === v;
}

const isSet = (v) =>
  isObject(v) && isWeight(v.weight) && isReps(v.targetReps) && (v.actualReps === null || isReps(v.actualReps));

const isWorkout = (v) =>
  isObject(v) && isId(v.id) && LIFT_IDS.includes(v.lift) && isDate(v.date) && Number.isFinite(v.startedAt) &&
  isPlan(v.plan) && Array.isArray(v.sets) && v.sets.length > 0 && v.sets.every(isSet) && isProgress(v.before);

const isSession = (v) => isWorkout(v) && typeof v.success === 'boolean';
const isActive = (v) => isWorkout(v) && (v.rest === null || (isObject(v.rest) && Number.isFinite(v.rest.endsAt)));

function isState(v) {
  if (!isObject(v) || v.version !== 1) return false;
  if (!Number.isInteger(v.restSeconds) || v.restSeconds < REST_MIN || v.restSeconds > REST_MAX) return false;
  if (!isObject(v.increments) || !LIFT_IDS.every((id) => isValidIncrement(v.increments[id]))) return false;
  if (!isObject(v.progress) || !LIFT_IDS.every((id) => v.progress[id] === null || isProgress(v.progress[id]))) return false;
  if (!Array.isArray(v.history) || !v.history.every(isSession)) return false;
  if (v.active !== null && !isActive(v.active)) return false;
  const ids = [...v.history, ...(v.active ? [v.active] : [])].map((s) => s.id);
  return new Set(ids).size === ids.length;
}

export function parseBackup(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  // 증량 무게 설정이 없던 이전 버전의 기록에는 기본값을 채운다.
  if (isObject(value) && !('increments' in value)) value.increments = defaultIncrements();
  if (!isState(value)) throw new Error('올바른 백업 파일이 아닙니다.');
  return value;
}

export function exportBackup(state) {
  return JSON.stringify(state, null, 2);
}

export function load(storage) {
  const text = storage.getItem(KEY);
  if (text === null) return { state: createState(), corrupt: false };
  try {
    return { state: parseBackup(text), corrupt: false };
  } catch {
    try {
      storage.setItem(CORRUPT_KEY, text);
    } catch {
      // 공간이 없어 보관하지 못하면 이후 저장도 실패하므로 원본은 KEY에 남는다.
    }
    return { state: createState(), corrupt: true };
  }
}

export function save(storage, state) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
