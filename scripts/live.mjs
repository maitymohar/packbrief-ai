// Puts PackBrief AI live from this Mac: production server + local Ollama model + a public ngrok link.
//
//   npm run live              build, start, open the public link
//   npm run live -- --no-build   reuse the last build (faster restarts)
//
// Needs: Ollama running with the model pulled (ollama pull qwen2.5vl:7b), and ngrok with your
// free account's token saved once (ngrok config add-authtoken <token>). Keep this window open and
// the Mac awake while people use the link; Ctrl+C takes the site offline.
//
// Only the local model is offered on the live site: paid API keys in .env are ignored here, so
// visitors can't spend them. Set LIVE_KEEP_KEYS=1 to keep them.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";

let PORT = Number(process.env.PORT) || 3000;
const OLLAMA = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
const env = readEnvFile(".env");
const MODEL = process.env.OLLAMA_MODEL || env.OLLAMA_MODEL || "qwen2.5vl:7b";
const children = [];

function readEnvFile(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  stop(1);
}

function stop(code = 0) {
  for (const c of children) c.kill("SIGTERM");
  process.exit(code);
}
process.on("SIGINT", () => {
  console.log("\nTaking the site offline…");
  stop(0);
});
process.on("SIGTERM", () => stop(0));

/** True if nothing is listening on the port (checks IPv4 and IPv6, as Next.js listens on both). */
function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, "::", () => srv.close(() => resolve(true)));
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function checkOllama() {
  let tags;
  try {
    tags = await (await fetch(`${OLLAMA}/api/tags`)).json();
  } catch {
    fail(`Ollama isn't running at ${OLLAMA}. Open the Ollama app (or run "ollama serve") and try again.`);
  }
  const names = (tags.models || []).map((m) => m.name);
  if (!names.includes(MODEL)) fail(`The model "${MODEL}" isn't installed. Run: ollama pull ${MODEL}`);
  console.log(`✓ Ollama is running with ${MODEL}`);
  // Load the model into memory now and keep it there, so the first visitor doesn't wait for it.
  fetch(`${OLLAMA}/api/generate`, { method: "POST", body: JSON.stringify({ model: MODEL, keep_alive: "2h" }) }).catch(() => {});
}

function checkNgrok() {
  if (spawnSync("ngrok", ["version"]).error) fail("ngrok isn't installed. Run: brew install ngrok");
}

async function startServer() {
  if (!process.argv.includes("--no-build") || !existsSync(".next/BUILD_ID")) {
    console.log("Building the production app (about a minute)…");
    const b = spawnSync("npx", ["next", "build"], { stdio: "inherit" });
    if (b.status !== 0) fail("The build failed (see above).");
  }
  const wanted = PORT;
  while (!(await portFree(PORT))) PORT++;
  if (PORT !== wanted) console.log(`Port ${wanted} is busy (another server is running there), using ${PORT}.`);
  const serverEnv = { ...process.env, PORT: String(PORT), AI_PROVIDER: "ollama", OLLAMA_MODEL: MODEL, OLLAMA_URL: OLLAMA };
  if (process.env.LIVE_KEEP_KEYS !== "1") {
    // Empty values win over .env, which Next.js only reads for variables that aren't set.
    for (const k of ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "OPENROUTER_API_KEY"]) serverEnv[k] = "";
  }
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { env: serverEnv, stdio: ["ignore", "pipe", "pipe"] });
  children.push(server);
  server.stderr.on("data", (d) => {
    const s = String(d);
    if (!/boxClipToRectangle|pixScanForForeground/.test(s)) process.stderr.write(s);
  });
  let exited = false;
  server.on("exit", (code) => {
    exited = true;
    fail(`The app server stopped (code ${code}).`);
  });
  for (let i = 0; i < 60 && !exited; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/provider`);
      if (r.ok) {
        const p = await r.json();
        console.log(`✓ App running on http://localhost:${PORT} (AI: ${p.available.map((a) => a.model).join(", ") || "demo mode"})`);
        return;
      }
    } catch {
      /* not up yet */
    }
    await wait(1000);
  }
  fail(`The app didn't start on port ${PORT}. Is something else using it? Try PORT=3001 npm run live`);
}

async function startNgrok() {
  const args = ["http", String(PORT), "--log", "stdout", "--log-format", "json"];
  if (process.env.NGROK_URL) args.push("--url", process.env.NGROK_URL);
  const ng = spawn("ngrok", args, { stdio: ["ignore", "pipe", "pipe"] });
  children.push(ng);
  let shown = false;
  let buf = "";
  ng.stdout.on("data", (d) => {
    buf += d;
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      let j;
      try {
        j = JSON.parse(line);
      } catch {
        continue;
      }
      if (j.url && /^https:/.test(j.url) && !shown) {
        shown = true;
        console.log(`
✓ PackBrief AI is live:  ${j.url}

  • Share that link. Visitors see ngrok's one-time "You are about to visit" page first: click Visit Site.
  • The AI runs on this Mac (${MODEL}); one request is processed at a time, others wait their turn.
  • Keep this window open and the Mac awake and online. Ctrl+C takes the site offline.
  • The free ngrok plan allows about 1 GB of traffic a month (a few hundred audits).
`);
      }
      if (j.lvl === "eror" || j.err && j.err !== "<nil>") {
        const msg = String(j.err || j.msg);
        const code = (msg.match(/ERR_NGROK_\d+/) || [""])[0];
        console.error(`ngrok said: ${msg.replace(/[A-Za-z0-9_]{30,}/g, "[hidden]").split("\n")[0].slice(0, 300)}`);
        if (/ERR_NGROK_80\d\d|CRL|TLS connection|context deadline|i\/o timeout/i.test(msg)) {
          fail("ngrok can't reach its servers: this network is blocking the secure connection to ngrok (common on college, office and some ISP networks, or with a VPN / antivirus web filter). Try a phone hotspot or another Wi-Fi, or turn off the VPN / web filter, then run npm run live again. Check with: ngrok diagnose");
        }
        if (/ERR_NGROK_(4018|105|107|108)|invalid authtoken|authtoken.*(invalid|required)/i.test(msg)) {
          fail(`ngrok didn't accept the saved token${code ? ` (${code})` : ""}. Copy the CURRENT token from https://dashboard.ngrok.com/get-started/your-authtoken (if you reset it, the old one stops working), then run: ngrok config add-authtoken <your token>`);
        }
        if (!shown) console.error(`ngrok: ${msg.slice(0, 300)}`);
      }
    }
  });
  ng.stderr.on("data", (d) => process.stderr.write(`ngrok: ${d}`));
  ng.on("exit", (code) => fail(`ngrok stopped (code ${code}).${shown ? "" : " Check your ngrok token and network."}`));
}

checkNgrok();
await checkOllama();
await startServer();
await startNgrok();
