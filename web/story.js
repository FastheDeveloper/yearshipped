import { INK, paint, TEXT } from "./contours.js";
import { beatTime, isOn, isPlaying, setSound, startSound, stopSound } from "./sound.js";

const fmt = (n) => n.toLocaleString("en-US");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayName = (d) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const some = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
const el = (cls, text, ...kids) => { const e = document.createElement("div"); e.className = cls; if (text != null) e.textContent = text; e.append(...kids); return e; };
const line = (cls, text, at) => { const e = el(`${cls} in`, text); e.style.setProperty("--at", `${at}s`); return e; };
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 4;

export const milestones = (n) => {
  const words = [["Warming up", "#d2fff6"], ["Locked in", "#7cf5c0"], ["Go outside", "#a9b2ff"], ["Are you okay?", "#ffc06b"]];
  const steps = [10, 50, 100, 500, 1000, 1500, 2500, 5000, 10000, 25000].filter((s) => s < n * 0.9).slice(-4);
  return [...steps.map((v, i) => ({ v, word: words[i + 4 - steps.length][0], color: words[i + 4 - steps.length][1] })), { v: n, word: n < 100 ? "Quality over quantity" : "Okay, that’s the year", color: "#b9f277" }];
};

function scenes(s) {
  const git = s.src === "git", unit = git ? "commits" : "contributions", list = [];
  const add = (look, secs, build, tick) => list.push({ look, secs, build, tick });
  add({ ramp: "indigo", mode: "ripple" }, 4.6, (b) => b.append(line("big out", "Been quiet on here.", -1), el("stack", null, line("big", "I was building.", 2.3), line("small", "I kept the receipts.", 3))));
  add({ ramp: "coral", mode: "flow", seed: 2.2 }, 4.6, (b) => {
    const [h, m] = (s.f[1] || "0:0").split(":").map(Number), clock = line("huge num", "", 0.6);
    b.append(line("small", "Let’s start at the beginning", 0.3), line(s.f[1] ? "mid" : "big", dayName(s.f[0]), 0.45));
    if (s.f[1]) b.append(clock);
    b.append(line("small", `My first ${git ? "commit" : "contribution"} of ${s.y}.`, 2.1));
    if (s.f[0].endsWith("-01-01")) b.append(line("small", "Yes, on New Year’s Day.", 2.5));
    else if (s.f[0].endsWith("-01-02")) b.append(line("small", "I took New Year’s Day off.", 2.5));
    return (t) => { const n = Math.round(ease((t - 0.8) / 1.2) * (h * 60 + m)); clock.textContent = `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`; };
  });
  const steps = milestones(s.c), each = 0.9;
  add({ ramp: "green", mode: "flow", seed: 0.4 }, steps.length * each + 3, (b) => {
    const word = el("mid"), n = el(`count num d${fmt(s.c).length}`), u = el("mid2", s.c === 1 ? unit.slice(0, -1) : unit);
    b.append(word, n, u, line("small", `${git && s.r ? `Across ${some(s.r, "repository", "repositories")}, on` : "On"} ${s.d} of ${s.o} days.`, steps.length * each + 0.6));
    return (t) => {
      const x = Math.max(0, t - 0.5) / each, i = Math.min(steps.length - 1, Math.floor(x)), from = i ? steps[i - 1].v : 0;
      word.textContent = steps[i].word; n.textContent = fmt(Math.round(from + (steps[i].v - from) * ease((x - i) / 0.6)));
      for (const e of [word, n, u]) e.style.color = steps[i].color;
    };
  });
  if (s.nt) add({ ramp: "indigo", mode: "ripple", amount: 0.82 }, 5, (b) => b.append(line(`count num d${fmt(s.nt).length}`, fmt(s.nt), 0.4), line("mid", "landed between midnight and 5am", 1), line("small", "Sleep could not be reached for comment.", 2.4)));
  if (s.b[1] > 1) add({ ramp: "teal", mode: "flow", seed: 1.3 }, 5, (b) => b.append(line("small", "My busiest day", 0.3), line("big", dayName(s.b[0]), 0.5), line("mid", some(s.b[1], unit.slice(0, -1)), 1.2), line("small", s.s > 2 ? `Longest streak: ${s.s} days in a row.` : "One big push.", 2.3)));
  const quiz = { look: { ramp: "amber", mode: "ripple", amount: 0.78 }, secs: 9, quiz: true };
  quiz.build = (b, api) => {
    const said = el("stack hide", null, el("big", "Committed"), el("mid", `${fmt(s.c)} times`), el("small", s.m > 1 ? `Some days to ${s.m === 2 ? "two" : s.m === 3 ? "three" : s.m} projects at once.` : "And I’d do it again."));
    const q = el("stack", null, line("big2", "My relationship status?", 0.3));
    const pick = (btn) => { if (q.dataset.done) return; q.dataset.done = "1"; for (const x of q.querySelectorAll("button")) x.classList.toggle("on", x.textContent === "Committed"); if (btn && btn.textContent !== "Committed") btn.classList.add("no"); setTimeout(() => { q.classList.add("hide"); said.classList.remove("hide"); }, 650); api.restart(5); };
    ["Single", "It’s complicated", "Committed"].forEach((o, i) => { const x = document.createElement("button"); x.className = "opt in"; x.style.setProperty("--at", `${0.9 + i * 0.22}s`); x.textContent = o; x.onclick = (ev) => { ev.stopPropagation(); pick(x); }; q.append(x); });
    b.append(q, said);
    return (t) => { if (t > 4.2) pick(); };
  };
  list.push(quiz);
  const looks = [["coral", "rings", 3], ["amber", "rings", 4], ["indigo", "rings", 5], ["teal", "rings", 6], ["green", "rings", 3]];
  s.p.map((p, i) => [p, i]).reverse().forEach(([p, i]) => {
    const [ramp, mode, lobes] = looks[i];
    add({ ramp, mode, lobes, cy: 0.5, title: true, amount: i ? 1 : 1.25 }, i ? 4 : 5.5, (b) => {
      b.classList.add("top");
      const bar = line("bar", null, 0.4); bar.setAttribute("role", "img"); bar.setAttribute("aria-label", "Name withheld");
      b.append(line("mid", `#${i + 1}`, 0.2), p.n ? line(p.n.length > 16 ? "mid2" : "big", p.n, 0.4) : bar);
      const hint = p.k ? `${p.k[0].toUpperCase()}${p.k.slice(1)}.` : "";
      b.append(line("small", p.n ? `${some(p.c, "commit")} over ${some(p.d, "day")}. ${hint || (i ? "" : "The one I kept coming back to.")}` : `${some(p.c, "commit")}. ${hint} Can’t tell you yet.`, 0.9));
    });
  });
  if (!git) add({ ramp: "coral", mode: "flow", seed: 5.6 }, 7, (b, api) => {
    b.append(line("big2", "GitHub can’t see the best part", 0.3), line("small", "Your top projects and your 3am commits are on your computer.", 1.1));
    const x = document.createElement("button"); x.className = "pill in"; x.style.setProperty("--at", "1.9s"); x.textContent = "Make it stronger"; x.onclick = (e) => { e.stopPropagation(); api.close("stronger"); }; b.append(x);
  });
  list.push({ look: { ramp: "indigo", mode: "ripple", amount: 1.05 }, secs: Infinity, build: (b, api) => { b.classList.add("end"); b.append(card(s), el("note2", source(s)), api.actions()); } });
  return list;
}

const rows = (title, items) => { const o = document.createElement("ol"); for (const it of items) { const li = document.createElement("li"); if (it) li.textContent = it; else { const x = el("bar"); x.setAttribute("role", "img"); x.setAttribute("aria-label", "Name withheld"); li.append(x); } o.append(li); } return el("list", null, el("cap", title), o); };
const stat = (title, v) => el("list", null, el("cap", title), el("stat num", v));
const source = (s) => s.src !== "git" ? "From a public GitHub profile" : s.g ? "Self-reported from local git and GitHub" : "Self-reported from local git history";
const facts = (s) => s.src === "git" ? [["Commits", fmt(s.c)], ["Days coding", String(s.d)]] : [["Contributions", fmt(s.c)], ["Days active", String(s.d)]];
export const photo = (s) => (s.h ? `https://avatars.githubusercontent.com/${s.h}?size=320` : "");
function card(s) {
  const art = document.createElement("canvas"); art.width = 172; art.height = 90; paint(art, { ramp: "coral", mode: "flow", seed: 2.2, amount: 1.1 }, 5);
  const face = el("face", (s.n || s.h || "Me").split(/\s+/).map((w) => [...w][0]).slice(0, 2).join("").toUpperCase());
  if (s.h && !window.PREVIEW) { const i = new Image(); i.alt = ""; i.onload = () => face.replaceChildren(i); i.src = photo(s); }
  const cols = [];
  if (s.p.length) cols.push(rows("Top projects", s.p.map((p) => p.n)));
  if (s.l.length) cols.push(rows("Top languages", s.l));
  if (cols.length < 2) cols.push(el("list", null, el("cap", "Longest streak"), el("stat num", `${s.s} days`)));
  return el("card in", null, el("art", null, art, face), el("cols", null, ...cols), el("cols", null, ...facts(s).map(([a, b]) => stat(a, b))), el("foot", null, el("who", `${s.n || s.h || "My year"}, ${s.y}`), el("", s.h ? `github.com/${s.h}` : "")));
}

export function play(root, s, { onClose, actions }) {
  const list = scenes(s), bg = root.querySelector(".bg"), host = root.querySelector(".scene"), bars = root.querySelector(".bars");
  bars.replaceChildren(...list.map(() => el("seg", null, el("fill"))));
  let at = 0, t = 0, dur = 0, tick, last = 0, held = false, raf = 0, drawn = -1;
  const api = { restart: (secs) => { dur = t + secs; }, close: (to) => { stop(); onClose(to); }, actions: () => actions(s, () => go(0)) };
  function go(i) {
    if (i < 0) i = 0;
    if (i >= list.length) return;
    at = i; t = 0; dur = list[i].secs; drawn = -1;
    const box = el("body"); box.style.color = TEXT[list[i].look.ramp];
    tick = list[i].build(box, api) ?? null;
    if (typeof tick !== "function") tick = null;
    host.replaceChildren(box);
    tick?.(0);
    [...bars.children].forEach((b, k) => { b.firstChild.style.transform = `scaleX(${k < i ? 1 : 0})`; });
    root.querySelector(".live").textContent = `${i + 1} of ${list.length}`;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (!held) t += dt;
    label();
    tick?.(calm.matches && !list[at].quiz ? 99 : t);
    const still = calm.matches;
    if (!still || drawn < 0) if (now - drawn > 32 || drawn < 0) { paint(bg, list[at].look, still ? 2 : t + at * 3, still ? 1 : 0.35 + 0.65 * ease(t / 0.9), beatTime()); drawn = now; }
    if (dur !== Infinity) { bars.children[at].firstChild.style.transform = `scaleX(${Math.min(1, t / dur)})`; if (t >= dur && !still) go(at + 1); }
    else bars.children[at].firstChild.style.transform = "scaleX(1)";
  }
  const snd = root.querySelector(".snd");
  // Browsers stay silent until the first tap, so a story opened from a link says so.
  const label = () => { const on = isOn() && isPlaying(), text = on ? "Sound on" : isOn() ? "Tap for sound" : "Sound off"; if (snd.textContent !== text) { snd.textContent = text; snd.setAttribute("aria-pressed", String(on)); } };
  const toggle = () => { if (isOn() && !isPlaying()) startSound(); else setSound(!isOn()); label(); };
  const wake = () => { if (isOn() && !isPlaying()) startSound(); };
  const key = (e) => { wake(); if (e.key === " " && e.target.closest?.("button, a")) return; if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(at + 1); } else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === "Escape") api.close(); };
  let down = 0; // event times, not the clock: waking the speaker can hold the page up, and a tap must not look like a long press
  // A finger going down doesn't count as permission to play sound, only the click when it lifts. A mouse press does.
  const rouse = (e) => { if (!e.target.closest(".snd, .x")) wake(); };
  const press = (e) => { if (e.pointerType === "mouse") rouse(e); down = e.timeStamp; held = true; }, free = () => { held = false; };
  const tap = (e) => { if (e.target.closest("button, a") || at === list.length - 1) return; if (e.timeStamp - down > 350) return; const r = root.querySelector(".stage").getBoundingClientRect(); go(at + (e.clientX - r.left < r.width * 0.3 ? -1 : 1)); };
  const stage = root.querySelector(".stage"), x = root.querySelector(".x"), shut = () => api.close();
  stage.addEventListener("pointerdown", press); stage.addEventListener("click", rouse, true); addEventListener("pointerup", free); addEventListener("pointercancel", free); stage.addEventListener("click", tap); addEventListener("keydown", key); x.addEventListener("click", shut); snd.addEventListener("click", toggle);
  function stop() { cancelAnimationFrame(raf); stage.removeEventListener("pointerdown", press); stage.removeEventListener("click", rouse, true); removeEventListener("pointerup", free); removeEventListener("pointercancel", free); stage.removeEventListener("click", tap); removeEventListener("keydown", key); x.removeEventListener("click", shut); snd.removeEventListener("click", toggle); stopSound(); }
  label(); wake(); go(0); raf = requestAnimationFrame(frame);
  return { stop, go, count: list.length };
}

// The share card as a 1080 x 1350 PNG, drawn on this device.
export async function cardImage(s) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
  const g = c.getContext("2d"), small = document.createElement("canvas"); small.width = 216; small.height = 270;
  g.imageSmoothingQuality = "high";
  paint(small, { ramp: "indigo", mode: "ripple", amount: 1.05 }, 5); g.drawImage(small, 0, 0, 1080, 1350);
  const pink = "#ffb3ab", X = 110, Y = 160, box = new Path2D(); box.roundRect(X, Y, 860, 1030, 36);
  g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 120; g.shadowOffsetY = 50; g.fillStyle = INK; g.fill(box); g.restore();
  g.save(); g.clip(box); small.width = 172; small.height = 86; paint(small, { ramp: "coral", mode: "flow", seed: 2.2, amount: 1.1 }, 5); g.drawImage(small, X, Y, 860, 430); g.restore();
  const font = (w, px, wide) => { if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal"; g.font = `${w} ${px}px "Archivo Variable", sans-serif`; };
  const fit = (str, w) => { if (g.measureText(str).width <= w) return str; while (str && g.measureText(`${str}…`).width > w) str = str.slice(0, -1); return `${str}…`; };
  const frame = new Path2D(); frame.roundRect(380, 216, 320, 340, 10); g.fillStyle = "#2a2a2e"; g.fill(frame);
  let img = null;
  if (s.h && !window.PREVIEW) img = await new Promise((ok) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `${photo(s)}&c=1`; });
  g.fillStyle = pink;
  if (img) { g.save(); g.clip(frame); const k = Math.max(320 / img.width, 340 / img.height); g.drawImage(img, 540 - (img.width * k) / 2, 386 - (img.height * k) / 2, img.width * k, img.height * k); g.restore(); }
  else { font(800, 130, true); g.textAlign = "center"; g.fillText((s.n || s.h || "Me").split(/\s+/).map((w) => [...w][0]).slice(0, 2).join("").toUpperCase(), 540, 432); g.textAlign = "left"; }
  const col = (x, title, items) => { font(500, 30); g.fillText(title, x, 654); items.forEach((it, i) => { const y = 710 + i * 50; font(750, 38); g.fillText(String(i + 1), x, y); if (it) g.fillText(fit(it, 300), x + 38, y); else { const r = new Path2D(); r.roundRect(x + 38, y - 29, 190 - (i % 2) * 40, 30, 8); g.fill(r); } }); };
  const big = (x, y, title, v) => { font(500, 30); g.fillText(title, x, y); font(900, 80, true); g.fillText(v, x, y + 80); };
  const cols = []; if (s.p.length) cols.push(["Top projects", s.p.map((p) => p.n)]); if (s.l.length) cols.push(["Top languages", s.l]);
  cols.forEach(([a, b], i) => col(170 + i * 385, a, b)); if (cols.length < 2) big(555, 654, "Longest streak", `${s.s} days`);
  facts(s).forEach(([a, b], i) => big(170 + i * 385, 990, a, b));
  font(750, 30); g.fillText(fit(`${s.n || s.h || "My year"}, ${s.y}`, 380), 170, 1148);
  if (s.h) { font(500, 30); g.textAlign = "right"; g.fillText(fit(`github.com/${s.h}`, 400), 910, 1148); }
  font(500, 26); g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(source(s), 540, 1262);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
