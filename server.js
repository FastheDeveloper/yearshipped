// Hosts the website, for example on Railway: npm start
import path from "node:path";
import { fileURLToPath } from "node:url";
import { staticServer } from "./src/static.js";

const port = Number(process.env.PORT) || 3000;
const server = await staticServer(path.join(path.dirname(fileURLToPath(import.meta.url)), "web"), process.env.PORT ? { "strict-transport-security": "max-age=31536000" } : {});
server.listen(port, process.env.PORT ? "0.0.0.0" : "127.0.0.1", () => console.log(process.env.PORT ? `Listening on port ${port}` : `Open http://localhost:${port}`));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
