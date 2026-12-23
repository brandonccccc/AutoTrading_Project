let audio = null;
let lock = null;
let requesting = false;
let wanted = false;

// iOS는 사용자가 화면을 누른 순간에만 소리를 허용하므로, 운동 중에 화면을 누를 때 미리 준비한다.
export function unlockSound() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  audio.resume().catch(() => {});
}

export function beep() {
  if (!audio) return;
  audio.resume().catch(() => {});
  for (const delay of [0, 0.35, 0.7]) {
    const at = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.4, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.25);
  }
}

export async function keepAwake(on) {
  wanted = on;
  if (!navigator.wakeLock || requesting) return;
  if (on && (!lock || lock.released)) {
    requesting = true;
    try {
      lock = await navigator.wakeLock.request('screen');
    } catch {
      lock = null; // 저전력 모드 등에서는 거부될 수 있다.
    }
    requesting = false;
  }
  if (!wanted && lock) {
    const held = lock;
    lock = null;
    await held.release().catch(() => {});
  }
}

export async function shareFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
