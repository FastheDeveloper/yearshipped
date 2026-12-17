// The only place the command goes online, and only when the person asks for it. Sends a username and a year to GitHub, nothing else.
export const USER = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;
const PAGES = 10; // GitHub shares at most 1,000 results, and allows ten searches a minute without a sign-in

export async function publicCommits(user, year, fetcher = fetch) {
  if (!USER.test(user || "")) throw new Error("That isn't a GitHub username.");
  const missing = `There's no public GitHub profile called ${user}, or it has no public commits in ${year}.`;
  const commits = [];
  let total = 0, partial = false;
  for (let page = 1; page <= PAGES; page++) {
    const query = new URLSearchParams({ q: `author:${user} author-date:${year - 1}-12-31..${year + 1}-01-01 merge:false is:public`, sort: "author-date", order: "desc", per_page: "100", page: String(page) });
    let r, body;
    try { r = await fetcher(`https://api.github.com/search/commits?${query}`, { headers: { accept: "application/vnd.github+json", "user-agent": "yearshipped" }, redirect: "error", signal: AbortSignal.timeout(20000) }); } catch { throw new Error("GitHub didn't answer. Check your connection and try again."); }
    if (r.status === 403 || r.status === 429) throw new Error("GitHub is limiting lookups from your network. Try again in a minute.");
    if (r.status === 422) throw new Error(missing);
    try { body = r.ok ? await r.json() : null; } catch { body = null; }
    if (!Array.isArray(body?.items)) throw new Error("GitHub's commits aren't available right now. Try again in a minute.");
    // For a username it doesn't know, GitHub drops the filter and returns everyone's commits. So check whose each one is.
    const own = body.items.filter((i) => String(i?.author?.login).toLowerCase() === user.toLowerCase());
    if (page === 1 && !own.length) throw new Error(missing);
    for (const i of own) {
      const date = i.commit?.author?.date, repo = i.repository?.full_name;
      if (i.repository?.private !== false || typeof repo !== "string" || typeof i.sha !== "string" || !DATE.test(date) || !date.startsWith(`${year}-`)) continue;
      commits.push({ sha: i.sha, date, subject: String(i.commit.message ?? "").trim().split(/\r?\n\s*\r?\n/)[0].split(/\r?\n/).join(" "), repo });
    }
    total = Number(body.total_count) || 0; partial ||= body.incomplete_results === true;
    if (body.items.length < 100 || page * 100 >= total) break;
  }
  return { commits, note: total > PAGES * 100 ? "GitHub only shares the newest 1,000 public commits, so older ones may be missing." : partial ? "GitHub's answer was incomplete, so some public commits may be missing." : "" };
}
