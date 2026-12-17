import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Windows looks in the current folder before PATH, so a project holding its own git.exe would be run. Use a full path there.
export function findGit(platform = process.platform, env = process.env) {
  if (platform !== "win32") return "git";
  const dirs = (env.PATH || env.Path || "").split(";");
  for (const dir of dirs) {
    if (!path.win32.isAbsolute(dir)) continue;
    const exe = path.win32.join(dir, "git.exe");
    try { accessSync(exe, constants.F_OK); return exe; } catch { /* next */ }
  }
  throw new Error("Git isn't installed, or isn't on your PATH.");
}

// Nothing from the caller's GIT_* settings is passed on, and git may not open any connection or run a helper.
export function gitEnv(env = process.env) {
  const kept = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(GIT_|SSH_ASKPASS$)/i.test(k)));
  if (env.GIT_CONFIG_GLOBAL) kept.GIT_CONFIG_GLOBAL = env.GIT_CONFIG_GLOBAL;
  return { ...kept, GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", GIT_PAGER: "cat" };
}
const SAFE = ["--no-pager", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "log.showSignature=false", "-c", "log.mailmap=false"];

let exe;
export async function git(cwd, args) {
  exe ||= findGit();
  const { stdout } = await run(exe, [...SAFE, "-C", cwd, ...args], { maxBuffer: 1 << 29, env: gitEnv(), windowsHide: true });
  return stdout;
}
