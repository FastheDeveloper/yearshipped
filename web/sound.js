// The backing beat, made in the browser: an original 100 BPM loop in A minor. No audio file and nothing to download.
const BEAT = 0.6, BEATS = 16, LENGTH = BEAT * BEATS;
const RATE = 32000;
let ctx, gain, source, loop, startedAt = 0, wanted = true, live = false;
try { wanted = localStorage.getItem("sound") !== "off"; } catch { /* private window */ }

export function render(rate) {
  const n = Math.round(LENGTH * rate), L = new Float32Array(n), R = new Float32Array(n), TAU = Math.PI * 2;
  let seed = 7;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  // Tails wrap round to the start, so the loop has no seam.
  const put = (secs, at, vol, pan, fn) => {
    const from = Math.round(at * rate), len = Math.round(secs * rate), l = vol * (1 - Math.max(0, pan)), r = vol * (1 + Math.min(0, pan));
    for (let i = 0; i < len; i++) { const v = fn(i / rate, i), k = (from + i) % n; L[k] += v * l; R[k] += v * r; }
  };
  const env = (t, attack, decay) => Math.min(1, t / attack) * Math.exp(-t / decay), midi = (k) => 440 * 2 ** ((k - 69) / 12);
  const kick = (at) => { let p = 0; put(0.5, at, 0.62, 0, (t) => { p += (TAU * (48 + 95 * Math.exp(-t / 0.028))) / rate; return Math.sin(p) * env(t, 0.002, 0.11); }); };
  const drum = (at, f, vol) => { let p = 0; put(0.8, at, vol, 0, (t) => { p += (TAU * f * (1 + 0.45 * Math.exp(-t / 0.02))) / rate; return Math.tanh(1.8 * Math.sin(p) + 0.35 * Math.sin(2 * p) * Math.exp(-t / 0.05)) * env(t, 0.004, 0.143); }); };
  const pluck = (at, f, pan) => put(1.1, at, 0.085, pan, (t) => { let v = 0; for (let k = 1; k < 5; k++) v += (Math.sin(TAU * f * k * t) * Math.exp(-t * (2.6 + 2.4 * k))) / k ** 1.5; return v * env(t, 0.006, 0.6); });
  const pad = (at, notes) => { const d = 4 * BEAT; put(d, at, 0.028, 0, (t) => { let v = 0; for (const f of notes) v += Math.sin(TAU * f * 0.9975 * t) + Math.sin(TAU * f * 1.0025 * t); return v * Math.min(1, t / 0.35) * Math.min(1, (d - t) / 0.4); }); };
  const noise = (at, secs, lo, hi, decay, vol, pan) => {
    const a = 1 - Math.exp((-TAU * lo) / rate), b = 1 - Math.exp((-TAU * Math.min(hi, rate * 0.45)) / rate); let x = 0, y = 0;
    put(secs, at, vol, pan, (t) => { const w = rnd(); y += b * (w - y); x += a * (y - x); return (y - x) * env(t, 0.002, decay); });
  };
  const chords = [[57, 57, 64, 67, 72], [53, 53, 60, 64, 69], [48, 55, 60, 64, 67], [55, 55, 59, 62, 69]];
  chords.forEach(([root, ...notes], bar) => {
    const T = bar * 4 * BEAT;
    pad(T, notes.map(midi));
    [[0, 0, -0.35], [1.5, 2, 0.3], [2.5, 1, -0.2], [3.25, 3, 0.35]].forEach(([s, k, pan]) => pluck(T + s * BEAT, midi(notes[k] + 12), pan));
    for (let s = 0; s < 4; s++) kick(T + s * BEAT);
    for (const s of [1, 3]) noise(T + s * BEAT, 0.2, 1400, 6500, 0.045, 0.42, 0.1);
    [[0.75, 0, 0.5], [1.5, 0, 0.42], [2.25, 7, 0.4], [2.75, 0, 0.5], [3.5, 12, 0.34]].forEach(([s, up, vol]) => drum(T + s * BEAT, midi(root - 12 + up), vol));
    for (let s = 0; s < 16; s++) noise(T + ((s + (s % 2 ? 0.12 : 0)) * BEAT) / 4, 0.07, 6500, 14000, 0.014, s % 4 === 2 ? 0.115 : 0.062, s % 2 ? -0.25 : 0.25);
  });
  let peak = 0;
  for (const c of [L, R]) for (let i = 0; i < n; i++) { c[i] = Math.tanh(c[i] * 1.15); peak = Math.max(peak, Math.abs(c[i])); }
  for (const c of [L, R]) for (let i = 0; i < n; i++) c[i] *= 0.8 / peak;
  return [L, R];
}

// Making the loop takes a moment, so do it while the page is idle instead of at the first tap.
const make = () => (loop ||= render(RATE));
export const warmUp = () => { if (wanted) (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(make); };

export const isOn = () => wanted;
export const isPlaying = () => !!source && ctx.state === "running";
// Seconds into the beat, so the picture can pulse with what you hear. Null when silent.
export const beatTime = () => (isPlaying() && wanted ? (ctx.currentTime - startedAt) % BEAT : null);

// On an iPhone, the silent switch mutes page audio unless the page says it's playing media, as a video does.
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* older browser */ } };

// Browsers only allow sound after a click or key press, so this is called from those.
export async function startSound() {
  if (!wanted) return;
  live = true;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    session("playback");
    if (!ctx) { ctx = new Audio(); gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination); }
    if (ctx.state !== "running") await ctx.resume();
    if (!live) return; // closed while the browser was still waking the speaker
    if (!source) {
      const buffer = ctx.createBuffer(2, Math.round(LENGTH * RATE), RATE);
      make().forEach((c, i) => buffer.copyToChannel(c, i));
      source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true; source.connect(gain);
      startedAt = ctx.currentTime + 0.02; source.start(startedAt);
    }
    gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0.75, ctx.currentTime, 0.12);
  } catch { /* no sound device, or the browser said no: the story still plays */ }
}
export function stopSound() {
  live = false;
  if (!source) return;
  const old = source; source = null;
  gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  old.onended = () => { if (!source) session("auto"); };
  old.stop(ctx.currentTime + 0.5);
}
export function setSound(on) {
  wanted = on;
  try { localStorage.setItem("sound", on ? "on" : "off"); } catch { /* private window */ }
  if (on) startSound(); else stopSound();
}
// Quiet when the tab is in the background.
document.addEventListener("visibilitychange", () => { if (ctx && source) document.hidden ? ctx.suspend() : ctx.resume(); });
