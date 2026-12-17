// npm run site -- https://your-site.example  : points the command, MCP server and link preview at your website.
import fs from "node:fs";
const url = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https:\/\/[^\s"'<>]+$/.test(url)) { console.error("Give the full address, like: npm run site -- https://your-site.example"); process.exit(1); }
const edit = (f, fn) => fs.writeFileSync(f, fn(fs.readFileSync(f, "utf8")));
edit("src/config.js", (s) => s.replace(/YEARSHIPPED_SITE \|\| ".*"/, () => `YEARSHIPPED_SITE || ${JSON.stringify(url)}`));
edit("web/index.html", (s) => s.replace(/\n<meta property="og:(image|url)".*>/g, "").replace('<meta name="twitter:card"', () => `<meta property="og:url" content="${url}/">\n<meta property="og:image" content="${url}/og.png">\n<meta name="twitter:card"`));
console.log(`Links will open ${url}. Now run: npm run build`);
