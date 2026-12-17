import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { addGithub, collect, scan, summarise, total } from "../src/scan.js";
import { buildStory, encode, link } from "../src/story.js";
import { check, decode } from "../web/data.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "ys-"));
const ME = ["Ada Obi", "ada@x.dev"];
const git = (dir, args, env = {}) => execFileSync("git", ["-C", dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", ...env }, stdio: "pipe" });
const repo = (p) => { const d = path.join(root, p); fs.mkdirSync(d, { recursive: true }); git(d, ["init", "-q", "-b", "main"]); git(d, ["config", "user.name", ME[0]]); git(d, ["config", "user.email", ME[1]]); return d; };
let n = 0;
const commit = (dir, when, { who = ME, msg = `c${n}`, file = "a.ts" } = {}) => {
  fs.writeFileSync(path.join(dir, file), `${n++}\n`); git(dir, ["add", file]);
  git(dir, ["commit", "-qm", msg], { GIT_AUTHOR_NAME: who[0], GIT_AUTHOR_EMAIL: who[1], GIT_COMMITTER_NAME: who[0], GIT_COMMITTER_EMAIL: who[1], GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
};
before(() => {
  const a = repo("acme/api"); commit(a, "2026-01-02T14:34:00+01:00"); commit(a, "2026-03-01T02:10:00+01:00"); commit(a, "2026-03-02T09:00:00+01:00", { file: "b.py" });
  commit(a, "2026-03-03T09:00:00+01:00", { who: ["Someone Else", "else@x.dev"] }); commit(a, "2025-12-31T23:00:00+01:00");
  commit(repo("acme/api/src/deep/er/shared"), "2026-03-03T10:00:00+01:00"); // a repo inside a repo
  fs.cpSync(a, path.join(root, "acme/api-copy"), { recursive: true }); // a clone must not count twice
  commit(repo("shop"), "2026-03-03T11:00:00+01:00", { who: ["Obi Ada", "work@corp.example"] }); // same person, work email
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

test("counts nested repos once, skips clones, other people and other years", async () => {
  const s = await scan({ folders: [root], year: 2026, depth: 8, emails: ["ada@x.dev", "work@corp.example"] });
  assert.equal(s.commits, 5); assert.equal(s.days, 4); assert.equal(s.night, 1); assert.equal(s.streak, 3);
  assert.deepEqual(s.first, { date: "2026-01-02", time: "14:34" });
  assert.deepEqual(s.projects.map((p) => [p.name, p.commits]), [["acme", 4], ["shop", 1]]);
  assert.equal(s.mostAtOnce, 2); assert.equal(s.languages[0], "TypeScript");
});
test("says what to do when nothing matches", async () => {
  await assert.rejects(scan({ folders: [root], year: 2026, emails: ["nobody@x.dev"] }), /Try --email/);
  await assert.rejects(scan({ folders: [path.join(root, "nope")] }), /No such folder/);
});
const S = () => summariseSample();
const summariseSample = () => ({ ...summarise([{ date: "2026-01-02T14:34:00+01:00", project: "acme" }, { date: "2026-01-03T01:00:00+01:00", project: "secret-bank" }, { date: "2026-01-03T02:00:00+01:00", project: "secret-bank" }], 2026, new Date(2026, 11, 17)), repos: 2, languages: ["Go"], name: "Ada" });
test("names are hidden unless listed, and never leak into the link", () => {
  const all = buildStory(S()); assert.deepEqual(all.p.map((p) => p.n), ["", ""]);
  const one = buildStory(S(), { show: ["ACME"], describe: { "secret-bank": "a fintech" } });
  assert.deepEqual(one.p.map((p) => p.n), ["", "acme"]); assert.equal(one.p[0].k, "a fintech");
  assert.ok(!Buffer.from(encode(one), "base64url").toString().includes("secret-bank"));
  assert.throws(() => buildStory(S(), { show: ["acmee"] }), /No project called/);
});
test("the website reads back what the command writes", () => {
  const story = buildStory(S(), { show: "all", name: "Adébáyọ̀ 🚀", github: "ada-obi" });
  const url = link("https://site.example/", story); assert.ok(url.startsWith("https://site.example/#s="));
  const back = decode(url.split("#s=")[1]); assert.equal(back.n, "Adébáyọ̀ 🚀"); assert.equal(back.c, 3); assert.equal(back.o, 351); assert.equal(back.p[0].n, "secret-bank");
});
test("bad links are refused or cut down to size", () => {
  for (const x of ["", "%%%", "e30", Buffer.from("[]").toString("base64url"), Buffer.from('{"v":1,"c":1e999}').toString("base64url")]) assert.equal(decode(x), null);
  const s = check({ v: 1, n: "x".repeat(999), h: "a/../../evil", y: 2026, c: 5e99, d: -4, f: ["2026-01-02", "<img>"], b: ["zz", {}], l: [{}, "Go"], p: Array(50).fill({ n: "\u202Eabc", c: 1 }) });
  assert.equal(s.n.length, 40); assert.equal(s.h, ""); assert.equal(s.c, 999999); assert.equal(s.d, 0); assert.equal(s.f[1], ""); assert.equal(s.p.length, 5); assert.equal(s.p[0].n, "abc"); assert.deepEqual(s.l, ["Go"]);
});

const hub = (items, extra = {}) => async () => ({ status: 200, ok: true, json: async () => ({ total_count: items.length, incomplete_results: false, items, ...extra }) });
const item = (sha, date, message, repo = "ada/blog", login = "Ada") => ({ sha, author: { login }, commit: { message, author: { date } }, repository: { full_name: repo, private: false } });
test("GitHub commits are added once, under the right project", async () => {
  const d = repo("hub/client-x"); git(d, ["remote", "add", "origin", "git@github.com:ada/site.git"]);
  commit(d, "2026-05-01T10:00:00+01:00", { msg: "local" }); commit(d, "2026-05-02T10:00:00+01:00", { msg: "other email", who: ["Nobody", "old@x.dev"] });
  const [other, local] = git(d, ["log", "--format=%H"]).toString().trim().split("\n");
  const found = await collect({ folders: [path.join(root, "hub")], year: 2026, emails: ["ada@x.dev"] });
  const got = await addGithub(found, "ada", hub([
    item(local, "2026-05-01T10:00:00.000+01:00", "local", "ada/site"), // same commit
    item("b".repeat(40), "2026-05-01T09:00:00Z", "local\n\nmore", "ada/site"), // rebased: new id, same moment and message
    item(other, "2026-05-02T10:00:00.000+01:00", "other email", "ada/fork"), // here under an email we weren't given
    item("c".repeat(40), "2026-05-03T02:00:00.000+01:00", "pushed elsewhere", "Ada/Site"), // same repo, not pulled
    item("d".repeat(40), "2026-05-04T10:00:00.000+01:00", "new", "ada/blog"), item("e".repeat(40), "2026-05-04T11:00:00.000+01:00", "clash", "ada/client-x"),
    item("f".repeat(40), "2025-12-31T10:00:00.000+01:00", "last year"),
  ]));
  assert.deepEqual(got, { user: "ada", added: 4, note: "" });
  const s = total(found); assert.equal(s.commits, 5); assert.equal(s.night, 1); assert.equal(s.repos, 3); assert.equal(s.streak, 4);
  assert.deepEqual(s.projects.map((p) => [p.name, p.commits]), [["client-x", 3], ["blog", 1], ["ada/client-x", 1]]);
  const story = buildStory(s); assert.deepEqual(story.p.map((p) => p.n), ["", "", ""]); assert.equal(check(story).g, 1); assert.equal(check(buildStory(S())).g, 0);
});
test("if GitHub can't help, the local totals stand and it says why", async () => {
  const status = (n) => async () => ({ status: n, ok: false, json: async () => ({}) });
  for (const [fetcher, why] of [[status(403), /limiting/], [status(429), /limiting/], [status(422), /no public GitHub profile/], [status(500), /aren't available/], [async () => { throw new Error("offline"); }, /didn't answer/], [async () => ({ status: 200, ok: true, json: async () => { throw new Error("html"); } }), /aren't available/], [hub([]), /no public commits/]]) {
    const found = await collect({ folders: [root], year: 2026, depth: 8, emails: ["ada@x.dev", "work@corp.example"] }), before = total(found).commits;
    const got = await addGithub(found, "ada", fetcher); assert.equal(got.added, 0); assert.match(got.note, why); assert.equal(total(found).commits, before);
  }
});
test("a long GitHub history is read in pages, and the limit is mentioned", async () => {
  const urls = []; const found = await collect({ folders: [path.join(root, "shop")], year: 2026, emails: ["work@corp.example"] });
  const got = await addGithub(found, "ada", async (url) => { urls.push(url); const page = urls.length; return hub(Array.from({ length: 100 }, (_, i) => item(`${page}-${i}`, "2026-06-01T10:00:00Z", `${page}-${i}`)), { total_count: 1500 })(); });
  assert.equal(urls.length, 10); assert.equal(got.added, 1000); assert.match(got.note, /newest 1,000/);
});
