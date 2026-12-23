export const LIFTS = [
  { id: 'squat', name: '스쿼트', defaultIncrement: 5 },
  { id: 'bench', name: '벤치프레스', defaultIncrement: 2.5 },
  { id: 'deadlift', name: '데드리프트', defaultIncrement: 5 },
  { id: 'ohp', name: '오버헤드프레스', defaultIncrement: 2.5 },
];

export const WEIGHT_STEP = 2.5; // 원판으로 맞출 수 있는 가장 작은 단위
export const MAX_INCREMENT = 20;
const MAX_WEIGHT = 500;

export function buildSets({ stage, weight }, increment) {
  const [count, reps, last] =
    stage === 1
      ? [7, 3, { weight, targetReps: 5 }]
      : [5, 5, { weight: weight + increment, targetReps: 3 }];
  const main = Array.from({ length: count }, () => ({ weight, targetReps: reps, actualReps: null }));
  return [...main, { ...last, actualReps: null }];
}

export function isSuccess(sets) {
  return sets.every((s) => s.actualReps !== null && s.actualReps >= s.targetReps);
}

export function nextPlan({ stage, weight }, success, increment) {
  if (!success) return { stage, weight };
  return stage === 1 ? { stage: 2, weight } : { stage: 1, weight: weight + increment };
}

export function startWeight(oneRm, percent) {
  const rounded = Math.round((oneRm * percent) / 100 / WEIGHT_STEP) * WEIGHT_STEP;
  return Math.max(WEIGHT_STEP, rounded);
}

export function isValidWeight(n) {
  return Number.isFinite(n) && n >= WEIGHT_STEP && n <= MAX_WEIGHT && Number.isInteger(n / WEIGHT_STEP);
}

export function isValidIncrement(n) {
  return isValidWeight(n) && n <= MAX_INCREMENT;
}
