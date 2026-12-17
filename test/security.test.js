// Each test is an attack. The first two need ordinary git: they prove the trap works, then that the scanner doesn't set it off.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { checkSite } from "../src/config.js";
import { findGit, gitEnv } from "../src/git.js";
import { publicCommits } from "../src/github.js";
import { scan } from "../src/scan.js";
import { HEADERS, staticServer } from "../src/static.js";
import { buildStory } from "../src/story.js";
import { check, decode } from "../web/data.js";

const here = path.dirname(fileURLToPath(import.meta.url)), repoRoot = path.join(here, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ys-sec-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const git = (dir, args, env = {}) => execFileSync("git", ["-C", dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, ...env }, stdio: "pipe" });
const loose = (dir, args) => { try { git(dir, args); } catch { /* traps may make git fail */ } };
const repo = (name, files = { "a.ts": "1" }, msg = "one", email = "v@x.dev") => {
  const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true });
  git(d, ["init", "-q", "-b", "main"]); git(d, ["config", "user.name", "V"]); git(d, ["config", "user.email", email]);
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(d, f), t);
  git(d, ["add", "-A"]); git(d, ["commit", "-qm", msg], { GIT_AUTHOR_DATE: "2026-03-01T10:00:00Z" });
  return d;
};
const go = (name) => scan({ folders: [path.join(tmp, name)], year: 2026, emails: ["v@x.dev"] });
const posix = process.platform !== "win32";

test("a repo's own settings can't run programs", { skip: !posix }, async (t) => {
  const d = repo("cfg/r", { ".gitattributes": "*.txt diff=e filter=e\n", "a.txt": "a\n" }), pwn = path.join(tmp, "pwn1"); fs.mkdirSync(pwn);
  const trap = (k) => { const f = path.join(tmp, `trap-${k}`); fs.writeFileSync(f, `#!/bin/sh\ntouch "${pwn}/${k}"\ncat "$1" 2>/dev/null\n`, { mode: 0o755 }); return f; };
  for (const [key, k] of [["diff.external", "external"], ["diff.e.textconv", "textconv"], ["gpg.program", "gpg"], ["core.fsmonitor", "fsmonitor"], ["core.pager", "pager"], ["filter.e.clean", "filter"]]) git(d, ["config", key, trap(k)]);
  git(d, ["config", "log.showSignature", "true"]);
  loose(d, ["log", "-p", "--ext-diff"]); loose(d, ["log", "-p", "--textconv"]); loose(d, ["status"]);
  const fired = fs.readdirSync(pwn); for (const f of fired) fs.rmSync(path.join(pwn, f));
  assert.equal((await go("cfg")).commits, 1); assert.deepEqual(fs.readdirSync(pwn), []);
  if (!fired.length) t.skip("this machine's git disarms the trap itself, so this proves nothing here"); else t.diagnostic(`trap proven: ${fired.join(", ")}`);
});
test("a partial clone can't make git run a command, and still gets counted", { skip: !posix }, async (t) => {
  const d = repo("lazy/r"), pwn = path.join(tmp, "pwn2"), id = git(d, ["rev-parse", "HEAD:a.ts"]).toString().trim();
  fs.rmSync(path.join(d, ".git/objects", id.slice(0, 2), id.slice(2)), { force: true });
  for (const [k, v] of [["core.repositoryformatversion", "1"], ["extensions.partialClone", "origin"], ["remote.origin.promisor", "true"], ["remote.origin.url", `ext::sh -c touch% ${pwn}`], ["protocol.ext.allow", "always"]]) git(d, ["config", k, v]);
  loose(d, ["log", "--numstat"]); const fired = fs.existsSync(pwn); fs.rmSync(pwn, { force: true });
  assert.equal((await go("lazy")).commits, 1); assert.ok(!fs.existsSync(pwn));
  if (!fired) t.skip("this machine's git disarms the trap itself, so this proves nothing here"); else t.diagnostic("trap proven");
});
test("git gets no outside settings and may not open connections", () => {
  const e = gitEnv({ PATH: "/bin", GIT_DIR: "/x", GIT_EXTERNAL_DIFF: "/x", GIT_SSH_COMMAND: "/x", git_proxy_command: "/x", SSH_ASKPASS: "/x" });
  for (const k of ["GIT_DIR", "GIT_EXTERNAL_DIFF", "GIT_SSH_COMMAND", "git_proxy_command", "SSH_ASKPASS"]) assert.equal(e[k], undefined);
  assert.equal(e.GIT_ALLOW_PROTOCOL, "none"); assert.equal(e.PATH, "/bin");
});
test("on Windows, git is never taken from the current folder", () => {
  assert.throws(() => findGit("win32", { PATH: ".;;bin" }), /isn't installed/); assert.equal(findGit("linux"), "git");
});
test("a commit message can't forge commits", async () => {
  repo("forge/r", { "a.ts": "1" }, "hi\x1ev@x.dev\x1fV\x1f2026-05-05T03:00:00+01:00\x1fx", "other@x.dev");
  await assert.rejects(go("forge"), /No commits by/);
});
test("odd file names don't become languages", async () => {
  repo("proto/r", { "a.constructor": "1", "b.__proto__": "1", "c.toString": "1", "d.ts": "1" });
  assert.deepEqual((await go("proto")).languages, ["TypeScript"]); assert.equal({}.polluted, undefined);
});
test("a folder called all doesn't reveal the rest, and hints can't name a hidden project", async () => {
  repo("all/all"); repo("all/secret-client", { "a.ts": "1" }, "two");
  const s = await go("all"); assert.ok(!JSON.stringify(buildStory(s, { show: ["all"] })).includes("secret-client"));
  assert.throws(() => buildStory(s, { describe: { "secret-client": "the Secret-Client app" } }), /gives its name away/);
});
test("names can't carry terminal codes or reversed text", { skip: !posix }, async () => {
  repo("esc/x\x1b]0;hi\x07\u202e\u009b2Jy"); assert.equal((await go("esc")).projects[0].name, "x]0;hi2Jy");
});
test("unreadable repos are reported, not dropped", async () => {
  repo("bad/ok"); const d = repo("bad/broken"); fs.writeFileSync(path.join(d, ".git/refs/heads/main"), "0000000000000000000000000000000000000001\n");
  const s = await go("bad"); assert.equal(s.commits, 1); assert.deepEqual(s.unread, ["broken"]);
});
test("the whole disk is refused", async () => { await assert.rejects(scan({ folders: [path.parse(tmp).root] }), /whole disk/); });
test("website addresses must be plain https", () => {
  for (const x of ["javascript:alert(1)", "http://evil.example", "https://a:b@x.example", "file:///etc", "https://x.example/?q", "nope"]) assert.throws(() => checkSite(x));
  assert.equal(checkSite("https://x.example/"), "https://x.example"); assert.equal(checkSite("http://localhost:3000"), "http://localhost:3000"); assert.equal(checkSite(""), "");
});
test("the web server only serves the site, with its headers, and survives bad requests", async () => {
  const server = await staticServer(path.join(repoRoot, "web")); await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); const { port } = server.address();
  const raw = (line) => new Promise((ok) => { let d = ""; const s = net.connect(port, "127.0.0.1", () => s.write(`${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); s.on("data", (b) => { d += b; }).on("close", () => ok(d.slice(9, 12))).on("error", () => ok("err")); });
  for (const p of ["//", "/../package.json", "/..%2fpackage.json", "/%2e%2e/server.js", "/.git/config", "/%00", "*", "/constructor", "/__proto__", "http://evil/"]) assert.match(await raw(`GET ${p}`), /^(404|400)$/, p);
  assert.equal(await raw("POST /"), "405"); assert.equal(await raw("GET /"), "200"); assert.equal(await raw("GET /?x=1"), "200");
  const res = await new Promise((ok) => http.get({ port, path: "/" }, (r) => { r.resume(); ok(r); })); for (const k of Object.keys(HEADERS)) assert.ok(res.headers[k], k);
  server.close();
});
test("the page and the server agree on the content policy", () => {
  const meta = fs.readFileSync(path.join(repoRoot, "web/index.html"), "utf8").match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(`${meta}; frame-ancestors 'none'`, HEADERS["content-security-policy"]); assert.ok(!/unsafe|\*/.test(meta));
});
test("random hostile links never throw and never get past the limits", () => {
  const bad = ["<img src=x onerror=alert(1)>", "\u202e", null, undefined, {}, [], [["2026-01-02"]], -1, 1e999, NaN, "__proto__", { toString: 1 }, "x".repeat(5000), true];
  let seed = 7; const r = (n) => (seed = (seed * 48271) % 2147483647) % n, v = () => bad[r(bad.length)];
  for (let i = 0; i < 20000; i++) {
    const raw = JSON.parse(JSON.stringify({ v: 1, src: v(), n: v(), h: v(), y: r(2) ? 2026 : v(), c: r(2) ? 5 : v(), r: v(), d: v(), o: v(), nt: v(), s: v(), m: v(), f: r(2) ? ["2026-01-02", v()] : v(), b: r(2) ? [v(), v()] : v(), l: r(2) ? [v(), v()] : v(), p: r(2) ? [{ n: v(), c: r(2) ? 2 : v(), d: v(), k: v() }, v()] : v() }));
    const s = check(raw); if (!s) continue;
    assert.equal(typeof s.f[0], "string"); assert.equal(typeof s.h, "string"); assert.ok(s.n.length <= 40 && s.l.length <= 5 && s.p.length <= 5); for (const k of ["y", "c", "r", "d", "o", "nt", "s", "m"]) assert.ok(Number.isInteger(s[k]) && s[k] <= 1e7);
    for (const p of s.p) assert.ok(typeof p.n === "string" && p.n.length <= 28 && p.k.length <= 60);
  }
  assert.equal(decode("A".repeat(7000)), null);
});
test("the MCP server has two read-only tools, validates input and has no wildcard", { skip: !fs.existsSync(path.join(repoRoot, "dist/cli.js")) && "run npm run build first" }, async () => {
  repo("mcp/all"); repo("mcp/secret-client", { "a.ts": "1" }, "two");
  const c = new Client({ name: "test", version: "1" });
  await c.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(repoRoot, "dist/cli.js"), "mcp"], env: { ...process.env, YEARSHIPPED_SITE: "https://site.example" }, stderr: "ignore" }));
  const { tools } = await c.listTools(); assert.deepEqual(tools.map((t) => t.name), ["scan_year", "make_story"]); for (const t of tools) assert.equal(t.annotations.readOnlyHint, true);
  const base = { folders: [path.join(tmp, "mcp")], year: 2026, emails: ["v@x.dev"] }, call = (name, args) => c.callTool({ name, arguments: args }).catch((e) => ({ isError: true, content: [{ text: e.message }] }));
  const hidden = await call("make_story", { ...base, show: ["all"] }); assert.ok(!hidden.isError); assert.ok(!JSON.stringify(hidden).includes("secret-client")); assert.ok(!JSON.stringify(decode(hidden.structuredContent.url.split("#s=")[1])).includes("secret-client"));
  for (const args of [{ ...base, folders: ["/"] }, { ...base, folders: [] }, { ...base, folders: ["--upload-pack=touch /tmp/x"] }, { ...base, year: 1 }, { ...base, folders: Array(50).fill("x") }, { ...base, folders: [path.join(tmp, "mcp/all/a.ts")] }]) assert.equal((await call("scan_year", args)).isError, true, JSON.stringify(args).slice(0, 80));
  await c.close();
});
test("GitHub can't slip in other people's commits, private repos or odd data", async () => {
  const ok = { sha: "a", author: { login: "Ada" }, commit: { message: "x", author: { date: "2026-03-01T10:00:00.000+01:00" } }, repository: { full_name: "ada/x", private: false } };
  const answer = (items) => async () => ({ status: 200, ok: true, json: async () => ({ total_count: 3697942492, items }) });
  // GitHub really does this for a username it doesn't know: no error, just everyone's commits.
  await assert.rejects(publicCommits("no-such-user", 2026, answer([ok, { ...ok, author: null }])), /no public GitHub profile/);
  const odd = [{ ...ok, author: { login: "eve" } }, { ...ok, repository: { full_name: "ada/secret", private: true } }, { ...ok, repository: { full_name: "ada/unknown" } }, { ...ok, sha: {} }, { ...ok, commit: { message: "x", author: { date: "2026-99" } } }, { ...ok, commit: null }, null, {}];
  assert.deepEqual((await publicCommits("ada", 2026, answer([ok, ...odd]))).commits.map((c) => c.repo), ["ada/x"]);
  let asked = 0; for (const bad of ["ada repo:x/y", "ada&q=", "../x", "", "-a", "a".repeat(40)]) await assert.rejects(publicCommits(bad, 2026, async () => { asked++; }), /isn't a GitHub username/);
  assert.equal(asked, 0);
});
test("the command goes online only when asked, and only to GitHub with the username and year", { skip: !fs.existsSync(path.join(repoRoot, "dist/cli.js")) && "run npm run build first" }, () => {
  repo("online/secret-client"); const log = path.join(tmp, "fetches"), hook = path.join(tmp, "hook.mjs");
  fs.writeFileSync(hook, `import fs from "node:fs"; import net from "node:net"; const log = (x) => fs.appendFileSync(${JSON.stringify(log)}, x + "\\n");
net.Socket.prototype.connect = () => { log("socket"); throw new Error("blocked"); }; globalThis.fetch = async (url, o) => { log(JSON.stringify([String(url), o.headers, o.body ?? null])); throw new Error("blocked"); };`);
  const run = (...args) => { fs.writeFileSync(log, ""); const r = spawnSync(process.execPath, ["--import", new URL(`file://${hook}`).href, path.join(repoRoot, "dist/cli.js"), path.join(tmp, "online"), "--year", "2026", "--email", "v@x.dev", "--no-open", ...args], { encoding: "utf8", env: { ...process.env, YEARSHIPPED_SITE: "https://site.example" } }); return { ...r, asked: fs.readFileSync(log, "utf8").split("\n").filter(Boolean) }; };
  for (const args of [[], ["--github", "ada"], ["--json"]]) { const r = run(...args); assert.equal(r.status, 0, r.stderr); assert.deepEqual(r.asked, []); }
  const r = run("--github", "ada", "--add-github"); assert.equal(r.status, 0, r.stderr); assert.match(r.stderr, /GitHub didn't answer/); assert.match(r.stdout, /#s=/); assert.equal(r.asked.length, 1);
  const [url, headers, body] = JSON.parse(r.asked[0]), u = new URL(url); assert.equal(u.origin + u.pathname, "https://api.github.com/search/commits"); assert.equal(u.searchParams.get("q"), "author:ada author-date:2025-12-31..2027-01-01 merge:false is:public");
  assert.deepEqual(Object.keys(headers).sort(), ["accept", "user-agent"]); assert.equal(body, null); assert.ok(!r.asked[0].includes("secret-client") && !r.asked[0].includes("v@x.dev"));
  const none = run("--add-github"); assert.equal(none.status, 1); assert.match(none.stderr, /needs your username/); assert.deepEqual(none.asked, []);
});
test("versions agree, so the pinned MCP command runs this release", () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"))); const pin = `yearshipped@${version}`;
  for (const f of ["mcp.json", "README.md", "web/index.html"]) assert.ok(fs.readFileSync(path.join(repoRoot, f), "utf8").includes(pin), f);
  assert.equal(JSON.parse(fs.readFileSync(path.join(repoRoot, "plugin.json"))).version, version);
  assert.ok(fs.readFileSync(path.join(repoRoot, "src/mcp.js"), "utf8").includes(`version: "${version}"`));
});
