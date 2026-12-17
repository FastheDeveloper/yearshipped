// Reads git history on this machine and returns totals. Uses commit dates, authors and changed-line counts. Never writes to a repository. Only addGithub goes online, through github.js, when the person asks.
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { git } from "./git.js";
import { publicCommits } from "./github.js";
import { clean } from "./text.js";

const SKIP = new Set(["node_modules", "Library", "Applications", ".Trash", "Pods", "vendor", "dist", "build", ".next", ".cache", ".npm", "venv", ".venv", "target"]);
const NOISE = /(^|\/)(node_modules|dist|build|Pods|vendor|generated|__generated__)\/|lock|\.min\.|\.snap$|\.pbxproj$/i;
const LANG = new Map(Object.entries({ ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", py: "Python", rb: "Ruby", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", swift: "Swift", c: "C", h: "C", cpp: "C++", cc: "C++", hpp: "C++", cs: "C#", php: "PHP", dart: "Dart", scala: "Scala", ex: "Elixir", exs: "Elixir", sql: "SQL", sh: "Shell", lua: "Lua", r: "R", jl: "Julia", zig: "Zig", sol: "Solidity", vue: "Vue", svelte: "Svelte", m: "Objective-C", mm: "Objective-C", hs: "Haskell", clj: "Clojure", ml: "OCaml", tf: "Terraform" }));

const quiet = (p, fallback = "") => p.then((s) => s.trim(), () => fallback);
export const expand = (p) => path.resolve(p === "~" || p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p);
const keyOf = (date, subject) => `${Date.parse(date)}\0${subject}`;
const nameKey = (s) => s.toLowerCase().split(/\s+/).filter(Boolean).sort().join(" ");

async function findRepos(root, depth) {
  const found = [];
  const walk = async (dir, left) => {
    let items;
    try { items = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    if (items.some((i) => i.name === ".git")) found.push(dir);
    if (!left) return;
    for (const i of items) if (i.isDirectory() && i.name !== ".git" && !SKIP.has(i.name)) await walk(path.join(dir, i.name), left - 1);
  };
  await walk(root, depth);
  return found;
}

// A project is the first folder under the folder you pointed at, so many repos can belong to one project.
const projectOf = (root, repo) => clean(path.relative(root, repo).split(path.sep)[0] || path.basename(root)) || "unnamed";

export async function collect({ folders = ["."], year = new Date().getFullYear(), emails = [], depth = 6, onProgress } = {}) {
  const roots = folders.map(expand);
  for (const r of roots) if (r === path.parse(r).root) throw new Error("That's the whole disk. Point it at the folder that holds your projects.");
  for (const r of roots) if (!(await fs.stat(r).catch(() => null))?.isDirectory()) throw new Error(`No such folder: ${r}`);
  const repos = new Map();
  for (const root of roots) {
    for (const dir of await findRepos(root, depth)) {
      const common = await quiet(git(dir, ["rev-parse", "--path-format=absolute", "--git-common-dir"]));
      if (common && !repos.has(common)) repos.set(common, { dir, project: projectOf(root, dir) });
    }
  }
  if (!repos.size) throw new Error("No git repositories found there. Point it at the folder that holds your projects.");

  const mine = new Set(emails.map((e) => e.toLowerCase()));
  const names = new Set();
  const add = async (cwd, scope) => {
    const mail = await quiet(git(cwd, ["config", ...scope, "user.email"]));
    const name = await quiet(git(cwd, ["config", ...scope, "user.name"]));
    if (mail && !emails.length) mine.add(mail.toLowerCase());
    if (name && !emails.length) names.add(nameKey(name));
    return name;
  };
  let display = emails.length ? "" : await add(roots[0], ["--global"]);
  if (!emails.length && !mine.size) for (const r of repos.values()) display ||= await add(r.dir, []);
  if (!mine.size) throw new Error("I don't know which commits are yours. Pass --email you@example.com (repeat it for more than one).");

  const seen = new Set();
  const shas = new Set(); // counted commits
  const others = new Map(); // commits in these folders by an identity we weren't given, in case GitHub says they're theirs
  const remotes = new Map(); // owner/name on GitHub, to the local repo
  const commits = [];
  const lines = new Map();
  // Records are split on a random marker plus NUL, which a commit message cannot contain, so a message can't forge a commit.
  const mark = randomBytes(16).toString("hex");
  const used = new Set();
  const counted = new Set(mine);
  const unread = []; // repositories git refused to read, so a low count is never silent
  let done = 0;
  for (const { dir, project } of repos.values()) {
    onProgress?.(++done, repos.size, project);
    const history = (extra) => git(dir, ["log", "--branches", "--remotes", "--tags", "HEAD", "--no-merges", `--since=${year - 1}-12-30`, ...extra, "--no-ext-diff", "--no-textconv", "--date=iso-strict", `--format=${mark}%x00%H%x00%ae%x00%an%x00%ad%x00%s%x00`]);
    // A partial clone has no file contents to compare, so count its commits without the language totals.
    const out = await history(["--numstat", "--no-renames"]).catch(() => history([])).catch(() => null);
    if (out === null) { unread.push(project); continue; }
    const own = (await quiet(git(dir, ["remote", "get-url", "origin"]))).replace(/\.git$/, "").toLowerCase() || dir;
    const slug = own.match(/(?:^|\/\/|@)github[^/:]*[:/]+(?:\d+\/)?([^/:]+\/[^/:]+)$/)?.[1];
    if (slug && !remotes.has(slug)) remotes.set(slug, { own, project });
    for (const block of out.split(`${mark}\0`)) {
      if (!block) continue;
      const [sha, mail, author, date, subject, stats = ""] = block.split("\0");
      if (!date?.startsWith(`${year}-`) || subject === undefined) continue;
      const email = mail.toLowerCase();
      if (!mine.has(email) && !names.has(nameKey(author))) { others.set(sha, { own, project }); continue; }
      shas.add(sha);
      const key = keyOf(date, subject); // the same work copied between branches or clones counts once
      if (seen.has(key)) continue;
      seen.add(key);
      counted.add(email);
      display ||= author;
      used.add(own);
      commits.push({ date, project });
      for (const l of stats.split("\n")) {
        const [a, , file] = l.split("\t");
        if (!file || a === "-" || NOISE.test(file)) continue;
        const lang = LANG.get(path.extname(file.replace(/"$/, "")).slice(1).toLowerCase());
        if (lang) lines.set(lang, (lines.get(lang) || 0) + (Number(a) || 0));
      }
    }
  }
  return { year, commits, seen, shas, others, remotes, used, lines, mine, counted, display, unread, projects: new Set([...repos.values()].map((r) => r.project)) };
}

// Adds public GitHub commits that weren't counted in these folders. If GitHub can't be reached, the local totals stand and the note says why.
export async function addGithub(found, user, fetcher) {
  const { commits, seen, shas, others, remotes, used } = found;
  let online;
  try { online = await publicCommits(user, found.year, fetcher); } catch (e) { return (found.github = { user: clean(user, 39), added: 0, note: e.message }); }
  const taken = new Set([...found.projects].map((p) => p.toLowerCase())), named = new Map();
  const place = (repo) => {
    const slug = repo.toLowerCase();
    if (!named.has(slug)) {
      const short = clean(repo.split("/").pop()) || "unnamed", project = taken.has(short.toLowerCase()) ? clean(repo) : short;
      taken.add(project.toLowerCase()); named.set(slug, { own: slug, project });
    }
    return named.get(slug);
  };
  let added = 0;
  for (const { sha, date, subject, repo } of online.commits) {
    const key = keyOf(date, subject); // also matches commits that were rebased, so their id changed
    if (shas.has(sha) || seen.has(key)) continue;
    shas.add(sha); seen.add(key);
    const { own, project } = others.get(sha) || remotes.get(repo.toLowerCase()) || place(repo);
    used.add(own); commits.push({ date, project }); added++;
  }
  return (found.github = { user, added, note: online.note });
}

export function total({ year, commits, used, lines, mine, counted, display, unread, github }) {
  if (!commits.length) throw new Error(`No commits by ${[...mine].join(", ")} in ${year}. Try --email with the address you commit with.${github?.note ? ` GitHub wasn't counted: ${github.note}` : ""}`);
  return { ...summarise(commits, year), repos: used.size, languages: [...lines].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l]) => l), name: clean(display), countedAs: [...counted].map((m) => clean(m)).sort(), unread, ...(github ? { github } : {}) };
}

export async function scan({ github, ...options } = {}) {
  const found = await collect(options);
  if (github) await addGithub(found, github);
  return total(found);
}

const DAY = 86400000;
export function summarise(commits, year, now = new Date()) {
  commits.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const days = new Map();
  const projects = new Map();
  let night = 0;
  for (const { date, project } of commits) {
    const day = date.slice(0, 10);
    const d = days.get(day) || { count: 0, projects: new Set() };
    d.count++; d.projects.add(project); days.set(day, d);
    const p = projects.get(project) || { count: 0, days: new Set() };
    p.count++; p.days.add(day); projects.set(project, p);
    if (Number(date.slice(11, 13)) < 5) night++;
  }
  const sorted = [...days.keys()].sort();
  let streak = 1, cur = 1;
  for (let i = 1; i < sorted.length; i++) { cur = Date.parse(sorted[i]) - Date.parse(sorted[i - 1]) === DAY ? cur + 1 : 1; streak = Math.max(streak, cur); }
  const [busyDay, busy] = [...days].sort((a, b) => b[1].count - a[1].count)[0];
  const end = Math.min(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), Date.UTC(year, 11, 31));
  return {
    year, commits: commits.length, days: days.size, daysSoFar: Math.round((end - Date.UTC(year, 0, 1)) / DAY) + 1, night, streak,
    first: { date: commits[0].date.slice(0, 10), time: commits[0].date.slice(11, 16) },
    busiest: { date: busyDay, count: busy.count },
    mostAtOnce: Math.max(...[...days.values()].map((d) => d.projects.size)),
    projects: [...projects].map(([name, p]) => ({ name, commits: p.count, days: p.days.size })).sort((a, b) => b.commits - a.commits),
  };
}
