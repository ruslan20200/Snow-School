import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { startApi } from "../backend/src/server.js";

const apiPort = Number(process.env.SNOW_API_PORT || 4320);
const webPort = Number(process.env.SNOW_WEB_PORT || 5174);
const api = startApi({ port: apiPort, dataDir: process.env.SNOW_DATA });
await once(api, "listening");

const root = fileURLToPath(new URL("../frontend/", import.meta.url));
const web = await createServer({
  root,
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    fs: {
      allow: [
        root,
        fileURLToPath(new URL("../node_modules/", import.meta.url)),
      ],
    },
    proxy: {
      "/api": "http://127.0.0.1:" + apiPort,
    },
  },
});

await web.listen();
console.log(`\n❄️  SNOW SCHOOL Ready:`);
console.log(`   Публичный сайт:    http://127.0.0.1:${webPort}/`);
console.log(`   Пульт школы:       http://127.0.0.1:${webPort}/dispatch\n`);
