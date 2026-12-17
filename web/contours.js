// Contour field: one height per pixel, coloured by a ramp. Drawn small, stretched by the browser.
export const INK = "#19191b";
const RAMPS = {
  indigo: [INK, "#2a1fa8", "#4E5CFF", "#79cfff", "#d6ff9e"], coral: [INK, "#6b1220", "#FF5A4D", "#ffb04a", "#ffe9f2"],
  green: [INK, "#0c5518", "#20A900", "#b4f24a", "#d2fff6"], amber: [INK, "#6a2408", "#FF7A18", "#ffd84f", "#ffd9f4"], teal: [INK, "#0a3f6a", "#12a7c9", "#7cf5c0", "#f7ffd0"],
};
export const TEXT = { indigo: "#a9b2ff", coral: "#ff9a90", green: "#b9f277", amber: "#ffc06b", teal: "#8df0dc" };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luts = {};
const lut = (name) => {
  if (luts[name]) return luts[name];
  const stops = RAMPS[name].map(hex), at = [0, 0.3, 0.56, 0.8, 1], out = new Uint8ClampedArray(3072);
  for (let i = 0; i < 1024; i++) {
    const v = i / 1023;
    let k = 0;
    while (k < 3 && v > at[k + 1]) k++;
    const t = Math.min(1, (v - at[k]) / (at[k + 1] - at[k])), s = t * t * (3 - 2 * t);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * s;
  }
  return (luts[name] = out);
};

// look: { ramp, mode: "ripple" | "flow" | "rings", seed, amount, title }. t is in seconds.
export function paint(canvas, look, t, open = 1, heard = null) {
  const { width: w, height: h } = canvas, ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h), px = img.data, L = lut(look.ramp);
  const K = h / w / 1.25, seed = look.seed || 0, beat = Math.exp(-((heard ?? t % 0.6) / 0.2));
  const size = open * (look.amount || 1) * (0.94 + 0.1 * beat), mid = 0.71 - K;
  for (let y = 0; y < h; y++) {
    const e = (y / (h - 1)) * 2 - 1, v = e * K;
    for (let x = 0; x < w; x++) {
      const u = ((x / (w - 1)) * 2 - 1) * 0.8;
      let z;
      if (look.mode === "ripple") {
        const d = Math.hypot(u * 0.85, K + 0.42 - Math.abs(v)), env = Math.max(0, 1 - d / (1.12 * size));
        z = env ** 0.62 * (0.5 + 0.5 * Math.cos(d * 31 - t * 2.6 - beat * 0.6)) * 1.5;
      } else if (look.mode === "flow") {
        const a = u * 1.5 + v * 1.1 + seed, b = v * 1.7 - u * 1.25 + seed * 1.7;
        const q = Math.sin(a * 2.1 + t * 0.5) + Math.sin(b * 1.6 - t * 0.42 + Math.sin(a * 1.3 + t * 0.3) * 1.3);
        const edge = Math.max(0, (Math.abs(e + u * 0.32) - 0.5 + 0.1 * Math.sin(u * 3 + t * 0.8 + seed)) / 0.55) * size;
        z = Math.min(1, edge * 1.5) * (0.56 + 0.3 * Math.sin(q * 2.5 + t * 0.6)) * 1.25;
      } else {
        const cy = v - (look.cy ?? 0.42), d = Math.hypot(u, cy * 1.25), ang = Math.atan2(cy, u);
        z = Math.max(0, Math.min(1, (d - 0.1) * 5)) * Math.max(0, 1 - d / (0.98 * size)) ** 0.7 * (0.5 + 0.5 * Math.cos(d * 26 + Math.sin(ang * (look.lobes || 4) + t * 0.9) * 0.35 - t * 1.6)) * 1.3;
      }
      if (look.title) { const q = Math.hypot(u / 0.98, (v - mid) / 0.46), k = Math.max(0, Math.min(1, (q - 0.82) / 0.5)); z *= k * k * (3 - 2 * k); }
      const i = Math.max(0, Math.min(1023, (z * 1023) | 0)) * 3, p = (y * w + x) * 4;
      px[p] = L[i]; px[p + 1] = L[i + 1]; px[p + 2] = L[i + 2]; px[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
