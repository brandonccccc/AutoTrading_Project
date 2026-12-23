export const LIFTS = [
  { id: 'squat', name: '스쿼트' },
  { id: 'bench', name: '벤치프레스' },
  { id: 'deadlift', name: '데드리프트' },
  { id: 'ohp', name: '오버헤드프레스' },
];

export const INCREMENT = 2.5;
const MAX_WEIGHT = 500;

export function buildSets({ stage, weight }) {
  const [count, reps, last] =
    stage === 1
      ? [7, 3, { weight, targetReps: 5 }]
      : [5, 5, { weight: weight + INCREMENT, targetReps: 3 }];
  const main = Array.from({ length: count }, () => ({ weight, targetReps: reps, actualReps: null }));
  return [...main, { ...last, actualReps: null }];
}

export function isSuccess(sets) {
  return sets.every((s) => s.actualReps !== null && s.actualReps >= s.targetReps);
}

export function nextPlan({ stage, weight }, success) {
  if (!success) return { stage, weight };
  return stage === 1 ? { stage: 2, weight } : { stage: 1, weight: weight + INCREMENT };
}

export function startWeight(oneRm, percent) {
  const rounded = Math.round((oneRm * percent) / 100 / INCREMENT) * INCREMENT;
  return Math.max(INCREMENT, rounded);
}

export function isValidWeight(n) {
  return Number.isFinite(n) && n >= INCREMENT && n <= MAX_WEIGHT && Number.isInteger(n / INCREMENT);
}
