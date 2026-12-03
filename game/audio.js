// audio.js — tiny WebAudio bleeps, all synthesized, no files. One short
// oscillator note per event; the player can mute it from the top bar.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function note(freq, dur, type = 'sine', gain = 0.08) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur);
}

export const sfx = {
  chop() { note(180, 0.07, 'triangle', 0.05); },
  pickup() { note(520, 0.09, 'sine', 0.06); },
  build() { note(330, 0.12, 'square', 0.04); note(495, 0.14, 'sine', 0.05); },
  done() { note(523, 0.15, 'sine', 0.07); note(659, 0.2, 'sine', 0.07); },
  warn() { note(220, 0.25, 'sawtooth', 0.05); },
  arrive() { note(392, 0.12, 'sine', 0.06); note(587, 0.18, 'sine', 0.06); },
  click() { note(700, 0.04, 'sine', 0.04); },
};
