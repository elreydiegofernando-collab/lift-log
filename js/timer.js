// Rest-timer feedback (beep + vibrate) and keeping the screen awake during a workout.
let ctx = null;
let lock = null;
let wantLock = false;

// Must be called from a tap so phones allow sound later.
export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no audio */ }
}

export function beep() {
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + 0.01;
    [0, 0.24].forEach((off, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = i ? 1046 : 880;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.28, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + off);
      o.stop(t0 + off + 0.22);
    });
  } catch { /* ignore */ }
}

export function buzz() {
  try { navigator.vibrate?.([220, 90, 220]); } catch { /* not supported (iPhone) */ }
}

async function acquire() {
  try {
    if (wantLock && 'wakeLock' in navigator && document.visibilityState === 'visible' && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener?.('release', () => { lock = null; });
    }
  } catch { lock = null; }
}

export function keepAwake() { wantLock = true; acquire(); }
export function releaseAwake() {
  wantLock = false;
  try { lock?.release?.(); } catch { /* ignore */ }
  lock = null;
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') acquire(); });
