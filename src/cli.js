import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { SITE } from "./config.js";
import { USER } from "./github.js";
import { addGithub, collect, total } from "./scan.js";
import { staticServer } from "./static.js";
import { buildStory, encode, link } from "./story.js";
import { clean } from "./text.js";

const HELP = `yearshipped: your year in commits, as a story

  npx yearshipped [folders...]     point it at the folders that hold your projects
  npx yearshipped mcp              run as an MCP server for Claude, Cursor, Codex and others

  --year 2026           which year (default: this one)
  --email you@x.com     count this commit email; repeat for more
  --name "Your Name"    name on the card
  --github username     adds your photo and profile link
  --add-github          also count your public GitHub commits that aren't in these folders
  --show "A,B"          project names that may be public; "all" shows every one
  --describe "B=a fintech"   safe words for a project; repeat for more
  --rename "a-app=A"    display name for a folder; repeat for more
  --local               play it from this computer, even if a website is set
  --json                print the totals and stop
  --no-open             print the link, don't open it

Your git history is read on this computer and never uploaded.
It only goes online if you say yes to adding GitHub commits. That sends GitHub your username and the year.`;

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const pairs = (list = []) => Object.fromEntries(list.map((s) => { const i = s.indexOf("="); if (i < 1) throw new Error(`Use name=words, got: ${s}`); return [s.slice(0, i).trim(), s.slice(i + 1).trim()]; }));
const open = (url) => {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? [`${process.env.SystemRoot || "C:\\Windows"}\\System32\\rundll32.exe`, ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
};
async function serve() {
  const server = await staticServer(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web"));
  await new Promise((ok, no) => server.once("error", no).listen(0, "127.0.0.1", ok));
  return `http://127.0.0.1:${server.address().port}`;
}

async function askGithub(v) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    while (!v.github) {
      const user = (await rl.question("GitHub username, for your photo and profile link (Enter to skip): ")).trim().replace(/^@/, "");
      if (!user) return;
      if (USER.test(user)) v.github = user; else console.error("That isn't a GitHub username.");
    }
    if (!v["add-github"]) v["add-github"] = /^y(es)?$/i.test((await rl.question(`Also count ${v.github}'s public GitHub commits that aren't in these folders? This sends the username to GitHub. (y/N): `)).trim());
  } finally { rl.close(); }
}

async function ask(s, opts) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const top = s.projects.slice(0, 5);
  try {
    console.error("\nYour top projects:");
    top.forEach((p, i) => console.error(`  ${i + 1}  ${p.name}  (${plural(p.commits, "commit")}, ${plural(p.days, "day")})`));
    console.error("\nNames are blacked out unless you say otherwise.");
    const pick = (await rl.question('Which numbers can be public? For example 1,3 or "all". Enter for none: ')).trim().toLowerCase();
    if (pick === "all") opts.show = "all";
    else if (pick) opts.show = [...new Set(pick.split(/[\s,]+/).filter(Boolean))].map((n) => { const p = top[Number(n) - 1]; if (!p) throw new Error(`There is no project ${n}.`); return p.name; });
    for (const p of top) {
      if (opts.show === "all" || opts.show.includes(p.name)) { const n = (await rl.question(`  Show "${p.name}" as (Enter keeps it): `)).trim(); if (n) opts.rename[p.name] = n; }
      else { const d = (await rl.question(`  A hint for "${p.name}", like "a fintech" (Enter for none): `)).trim(); if (d) opts.describe[p.name] = d; }
    }
    if (!opts.name) { const n = (await rl.question(`Name on the card (Enter for ${s.name}): `)).trim(); if (n) opts.name = n; }
  } finally { rl.close(); }
}

async function main() {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: {
    year: { type: "string" }, email: { type: "string", multiple: true }, name: { type: "string" }, github: { type: "string" }, "add-github": { type: "boolean" }, show: { type: "string" },
    describe: { type: "string", multiple: true }, rename: { type: "string", multiple: true }, local: { type: "boolean" }, json: { type: "boolean" }, "no-open": { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  if (v.help) return console.log(HELP);
  if (positionals[0] === "mcp") return (await import("./mcp.js")).startMcp();
  const year = v.year ? Number(v.year) : undefined;
  if (year !== undefined && !(year >= 1990 && year <= 2100)) throw new Error("--year needs a year, like 2026.");
  const tty = process.stdin.isTTY && process.stderr.isTTY;
  const found = await collect({ folders: positionals.length ? positionals : ["."], year, emails: v.email, onProgress: tty ? (i, n, p) => process.stderr.write(`\r\x1b[KReading ${i} of ${n}: ${p}`) : undefined });
  if (tty) process.stderr.write("\r\x1b[K");
  const asking = tty && !v.json && v.show === undefined;
  if (asking) await askGithub(v);
  if (v["add-github"]) {
    if (!v.github) throw new Error("--add-github needs your username too, like: --github ada --add-github");
    await addGithub(found, v.github);
  }
  const s = total(found);
  if (v.json) return console.log(JSON.stringify(s, null, 2));
  console.error(`${plural(s.commits, "commit")} in ${s.year}, across ${plural(s.repos, "repository", "repositories")} on ${plural(s.days, "day")}.\nCounted as: ${s.countedAs.join(", ")}`);
  if (s.github) console.error(`From GitHub: ${s.github.added ? `${plural(s.github.added, "commit")} that ${s.github.added === 1 ? "wasn't" : "weren't"} in these folders` : "nothing added"}.${s.github.note ? ` ${s.github.note}` : ""}`);
  if (positionals.length < 2) console.error("Only that folder was counted. If you have work in others, add them: npx yearshipped ~/Projects ~/Work");
  if (s.unread.length) console.error(`Not counted, because git couldn’t read them: ${s.unread.join(", ")}`);
  const opts = { name: v.name, github: v.github, show: v.show === "all" ? "all" : (v.show || "").split(",").map((x) => x.trim()).filter(Boolean), describe: pairs(v.describe), rename: pairs(v.rename) };
  if (asking) await ask(s, opts);
  const story = buildStory(s, opts);
  if (SITE && !v.local) {
    const url = link(SITE, story);
    console.log(url);
    if (!v["no-open"]) open(url);
    return console.error("\nThe totals are inside the link, so anyone you send it to can see them. Check the names before you post.");
  }
  const at = `${await serve()}/#s=${encode(story)}`;
  console.log(at);
  if (!v["no-open"]) open(at);
  console.error("\nPlaying from this computer. Press Ctrl+C when you're done.");
}
main().catch((e) => { console.error(`\n${clean(e.message, 2000)}`); process.exit(1); });
