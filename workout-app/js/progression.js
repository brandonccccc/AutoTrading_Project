export const LIFTS = [
  { id: 'squat', name: '스쿼트', defaultIncrement: 5 },
  { id: 'bench', name: '벤치프레스', defaultIncrement: 2.5 },
  { id: 'deadlift', name: '데드리프트', defaultIncrement: 5 },
  { id: 'ohp', name: '오버헤드프레스', defaultIncrement: 2.5 },
];

export const WEIGHT_STEP = 0.5; // 중량을 직접 정할 때의 단위
export const INCREMENT_STEP = 2.5; // 증량 무게와 1RM 계산의 단위
export const MIN_WEIGHT = 2.5;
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
  const rounded = Math.round((oneRm * percent) / 100 / INCREMENT_STEP) * INCREMENT_STEP;
  return Math.max(MIN_WEIGHT, rounded);
}

export function isValidWeight(n) {
  return Number.isFinite(n) && n >= MIN_WEIGHT && n <= MAX_WEIGHT && Number.isInteger(n / WEIGHT_STEP);
}

export function isValidIncrement(n) {
  return isValidWeight(n) && n <= MAX_INCREMENT && Number.isInteger(n / INCREMENT_STEP);
}
