// Serves the web folder, and only the web folder. Used by the command on your computer and by server.js when hosted.
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".png": "image/png", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8" };
export const HEADERS = {
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; media-src 'self'; img-src 'self' data: blob: https://avatars.githubusercontent.com; connect-src https://api.github.com https://github-contributions-api.jogruber.de; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer", "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

export async function staticServer(root, extra = {}) {
  // Every file is read once at the start, so a request can only ever name something on this list.
  const files = new Map();
  for (const name of await fs.readdir(root)) if (TYPES[path.extname(name)]) files.set(`/${name}`, { body: await fs.readFile(path.join(root, name)), type: TYPES[path.extname(name)] });
  files.set("/", files.get("/index.html"));
  const server = http.createServer((req, res) => {
    const send = (code, headers, body) => res.writeHead(code, { ...HEADERS, ...extra, ...headers }).end(body);
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, { allow: "GET, HEAD" });
    const file = files.get((req.url || "/").split("?")[0]);
    if (!file) return send(404, { "content-type": "text/plain" }, req.method === "HEAD" ? undefined : "Not found");
    send(200, { "content-type": file.type, "content-length": file.body.length, "cache-control": file.type.startsWith("font") ? "public, max-age=31536000" : "no-cache" }, req.method === "HEAD" ? undefined : file.body);
  });
  server.headersTimeout = 10000; server.requestTimeout = 15000;
  return server;
}
