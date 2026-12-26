// All sound is synthesised with WebAudio: a soft valley pad, chimes for pickups,
// a fanfare for finished chapters and a puttering engine while you drive.
let ctx = null, master = null, engine = null, engineGain = null, muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startPad();
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  engine.frequency.value = 55;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 320;
  engine.connect(filter); filter.connect(engineGain); engineGain.connect(master);
  engine.start();
}
function tone(freq, when, length, type = 'sine', volume = 0.16) {
  if (!ctx) return;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ctx.currentTime + when);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + length);
  osc.connect(gain); gain.connect(master);
  osc.start(ctx.currentTime + when); osc.stop(ctx.currentTime + when + length + 0.05);
}
function startPad() {
  const chords = [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]];
  let step = 0;
  const play = () => {
    if (!ctx) return;
    for (const f of chords[step % chords.length]) tone(f, 0, 4.6, 'triangle', 0.028);
    tone(chords[step % chords.length][0] * 2, 1.2, 2.4, 'sine', 0.018);
    step += 1;
    setTimeout(play, 4200);
  };
  play();
}
export function playPickup() { tone(880, 0, 0.25); tone(1318, 0.07, 0.35); }
export function playCoin() { tone(988, 0, 0.14, 'square', 0.05); tone(1318, 0.06, 0.3, 'square', 0.05); }
export function playFanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.7, 'triangle', 0.16)); }
export function playFlare() { tone(1568, 0, 0.4, 'sine', 0.12); tone(2093, 0.05, 0.5, 'sine', 0.08); }
export function playHurt() { tone(196, 0, 0.3, 'sawtooth', 0.1); }
export function playTalk() { tone(659, 0, 0.12, 'triangle', 0.08); tone(784, 0.08, 0.16, 'triangle', 0.08); }
export function playSplash() { tone(392, 0, 0.16, 'sine', 0.07); tone(294, 0.05, 0.22, 'sine', 0.05); }
export function playBite() { tone(1175, 0, 0.12, 'square', 0.06); tone(1568, 0.09, 0.18, 'square', 0.06); }
export function playCatch() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.09, 0.45, 'triangle', 0.13)); }
export function playCook() { tone(523, 0, 0.3, 'triangle', 0.1); tone(659, 0.14, 0.3, 'triangle', 0.1); tone(784, 0.28, 0.5, 'triangle', 0.11); }
function sweep(from, to, when, length, type = 'sine', volume = 0.12) {
  if (!ctx) return;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ctx.currentTime + when);
  osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + when + length);
  gain.gain.setValueAtTime(0, ctx.currentTime + when);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + when + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + length);
  osc.connect(gain); gain.connect(master);
  osc.start(ctx.currentTime + when); osc.stop(ctx.currentTime + when + length + 0.05);
}
// Miso's meow: a little rising-then-falling chirp, unmistakably a cat.
export function playMeow() {
  sweep(620, 980, 0, 0.16, 'triangle', 0.11);
  sweep(980, 560, 0.14, 0.24, 'triangle', 0.1);
}
// A spade in festival earth, then the lid creaking open.
export function playDig() {
  tone(147, 0, 0.14, 'triangle', 0.14); tone(110, 0.13, 0.16, 'triangle', 0.13);
  sweep(392, 784, 0.3, 0.22, 'sine', 0.1);
}
// Checkpoint chime, brighter as the trial nears its finish.
export function playCheckpoint(last = false) {
  tone(last ? 1046 : 880, 0, 0.16, 'square', 0.055);
  tone(last ? 1568 : 1175, 0.08, 0.3, 'square', 0.055);
}
// A firework: a rising whistle, then a soft crackle of falling sparks.
export function playFirework() {
  sweep(700, 1900, 0, 0.32, 'sine', 0.05);
  [1568, 1318, 1046, 880].forEach((f, i) => tone(f, 0.34 + i * 0.09, 0.3, 'triangle', 0.07));
  sweep(1200, 300, 0.36, 0.5, 'sawtooth', 0.025);
}
// Hammer on the workshop anvil, then the finished piece chiming.
export function playCraft() {
  tone(220, 0, 0.1, 'square', 0.07); tone(220, 0.16, 0.1, 'square', 0.07);
  tone(330, 0.32, 0.12, 'square', 0.06);
  [784, 1046, 1318].forEach((f, i) => tone(f, 0.46 + i * 0.09, 0.4, 'triangle', 0.11));
}
// A waystone waking: a deep stone hum rising into a bright lantern chime,
// then the soft whoosh of stepping through.
export function playWaystone(lit = false) {
  sweep(196, 392, 0, 0.5, 'triangle', 0.12);
  [784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.18 + i * 0.1, 0.55, 'sine', 0.1));
  if (!lit) sweep(1400, 420, 0.55, 0.45, 'sine', 0.06);
}
export function setEngine(speedRatio, riding) {
  if (!ctx || !engine) return;
  engine.frequency.value = 52 + Math.abs(speedRatio) * 95;
  engineGain.gain.value = riding ? 0.035 + Math.abs(speedRatio) * 0.05 : 0;
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }
