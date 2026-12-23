export function startRest(now, seconds) {
  return { endsAt: now + seconds * 1000 };
}

export function remainingSeconds(rest, now) {
  return Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
}

export function adjustRest(rest, deltaSeconds, now) {
  return { endsAt: Math.max(now, rest.endsAt + deltaSeconds * 1000) };
}

export function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
