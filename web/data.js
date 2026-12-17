// Story data comes from a link anyone can write, so every field is checked here and only ever shown as text.
const text = (s, n) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").trim().slice(0, n) : "");
const num = (v, max = 1e7) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : 0);
const date = (s) => (typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : "");
export const USER = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

export function check(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== 1) return null;
  const s = {
    src: raw.src === "github" ? "github" : "git", g: raw.g === 1 ? 1 : 0, n: text(raw.n, 40), h: typeof raw.h === "string" && USER.test(raw.h) ? raw.h : "", y: num(raw.y, 2100), c: num(raw.c, 999999), r: num(raw.r, 1e5), d: num(raw.d, 366), o: num(raw.o, 366),
    nt: num(raw.nt, 999999), s: num(raw.s, 366), m: num(raw.m, 1000), f: [date(raw.f?.[0]), typeof raw.f?.[1] === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.f[1]) ? raw.f[1] : ""], b: [date(raw.b?.[0]), num(raw.b?.[1], 999999)],
    l: (Array.isArray(raw.l) ? raw.l : []).map((x) => text(x, 18)).filter(Boolean).slice(0, 5),
    p: (Array.isArray(raw.p) ? raw.p : []).slice(0, 5).map((p) => ({ n: text(p?.n, 28), c: num(p?.c), d: num(p?.d, 366), k: text(p?.k, 60) })).filter((p) => p.c),
  };
  return s.c && s.y >= 1990 && s.f[0] ? s : null;
}
export const decode = (b64) => {
  if (b64.length > 6000) return null;
  try { return check(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))))); } catch { return null; }
};
export const encode = (story) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ v: 1, ...story })))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const getJson = async (url, missing) => {
  let r;
  try { r = await fetch(url, { headers: { accept: "application/json" } }); } catch { throw new Error("GitHub's numbers didn't load. Check your connection and try again."); }
  if (r.status === 404) throw new Error(missing);
  if (r.status === 403 || r.status === 429) throw new Error("GitHub is limiting lookups from your network. Try again in an hour, or use the command.");
  if (!r.ok) throw new Error("GitHub's numbers aren't available right now. Try again in a minute.");
  return r.json();
};
export async function fromGitHub(user, year) {
  const none = `There's no public GitHub profile called ${user}.`;
  const [cal, who, repos] = await Promise.all([
    getJson(`https://github-contributions-api.jogruber.de/v4/${user}?y=${year}`, none),
    getJson(`https://api.github.com/users/${user}`, none),
    getJson(`https://api.github.com/users/${user}/repos?per_page=100&sort=pushed`, none).catch(() => []),
  ]);
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const days = (Array.isArray(cal.contributions) ? cal.contributions : []).filter((d) => date(d?.date) && Number.isFinite(d.count) && d.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const on = days.filter((d) => d.count > 0);
  if (!on.length) throw new Error(`No public contributions for ${user} in ${year}. If your work is private, use the command below.`);
  let streak = 0, cur = 0;
  for (const d of days) { cur = d.count ? cur + 1 : 0; streak = Math.max(streak, cur); }
  const busy = on.reduce((a, b) => (b.count > a.count ? b : a));
  const mine = (Array.isArray(repos) ? repos : []).filter((r) => r && !r.fork && String(r.pushed_at).startsWith(String(year))), langs = new Map();
  for (const r of mine) if (r.language) langs.set(r.language, (langs.get(r.language) || 0) + 1);
  return check({ v: 1, src: "github", n: who.name || who.login, h: who.login, y: year, c: on.reduce((n, d) => n + d.count, 0), r: mine.length, d: on.length, o: days.length, s: streak, f: [on[0].date, ""], b: [busy.date, busy.count], l: [...langs].sort((a, b) => b[1] - a[1]).map(([l]) => l) });
}
