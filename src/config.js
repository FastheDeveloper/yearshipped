// The public address of your deployed website, for example "https://your-site.example".
// Leave it empty until you own the address: links would otherwise point at someone else's page.
export const SITE = checkSite(process.env.YEARSHIPPED_SITE || "https://yearshipped.netlify.app");

export function checkSite(site) {
  if (!site) return "";
  let url;
  try { url = new URL(site); } catch { throw new Error("The website address isn't valid. Use one like https://your-site.example"); }
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.search || url.hash) throw new Error("The website address must be a plain https:// address.");
  return url.href.replace(/\/+$/, "");
}
