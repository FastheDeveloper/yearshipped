// Turns a scan into the small payload that goes in the link. Names are hidden unless you list them.
import { USER } from "./github.js";
import { clean } from "./text.js";

export function buildStory(scan, { show = [], rename = {}, describe = {}, name, github, top = 5 } = {}) {
  const low = (s) => String(s).toLowerCase();
  const all = show === "all"; // the bare word only: a list that has "all" in it means a project with that name
  const allowed = new Set(all ? [] : show.map(low));
  const pick = (map, key) => Object.entries(map).find(([k]) => low(k) === low(key))?.[1];
  const known = new Set(scan.projects.map((p) => low(p.name)));
  const unknown = [...allowed, ...Object.keys(rename).map(low), ...Object.keys(describe).map(low)].filter((k) => !known.has(k));
  if (unknown.length) throw new Error(`No project called ${[...new Set(unknown)].join(", ")}. Found: ${scan.projects.map((p) => p.name).join(", ")}`);
  for (const p of scan.projects) {
    const hint = all || allowed.has(low(p.name)) ? "" : pick(describe, p.name);
    if (hint && low(hint).includes(low(p.name))) throw new Error(`The hint for ${p.name} gives its name away. Use other words, or show the project.`);
  }
  return {
    v: 1, src: "git", ...(scan.github?.added ? { g: 1 } : {}), n: clean(name || scan.name, 40), h: USER.test(github || "") ? github : "",
    y: scan.year, c: scan.commits, r: scan.repos, d: scan.days, o: scan.daysSoFar, nt: scan.night, s: scan.streak, m: scan.mostAtOnce,
    f: [scan.first.date, scan.first.time], b: [scan.busiest.date, scan.busiest.count], l: scan.languages,
    p: scan.projects.slice(0, top).map((p) => {
      const visible = all || allowed.has(low(p.name));
      const about = pick(describe, p.name);
      return { n: visible ? clean(pick(rename, p.name) || p.name, 28) : "", c: p.commits, d: p.days, ...(about ? { k: clean(about, 60) } : {}) };
    }),
  };
}
export const encode = (story) => Buffer.from(JSON.stringify(story)).toString("base64url");
// After the #, so browsers never send it to the server that hosts the page.
export const link = (site, story) => `${site.replace(/\/+$/, "")}/#s=${encode(story)}`;
