// Lets a deployed PackBrief AI (e.g. on Cloud Run) use the Ollama model running on this laptop.
//
//   node scripts/ollama-tunnel.mjs
//
// 1. Starts a small proxy on 127.0.0.1:11435 that forwards ONLY `POST /api/chat` (and
//    `GET /api/tags` as a health check) to Ollama on localhost:11434, and only for requests
//    carrying the secret token. Ollama itself has no password, so it is never exposed directly.
// 2. Starts a free Cloudflare quick tunnel (needs `cloudflared`: brew install cloudflared) to
//    that proxy and prints the public URL.
// 3. Prints the command that points the Cloud Run service at it.
//
// The token is created once and kept in .cache/ollama-tunnel-token (git-ignored), so only the
// URL changes between runs. Stop with Ctrl+C; the URL stops working at once.
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const OLLAMA = process.env.OLLAMA_LOCAL_URL || "http://127.0.0.1:11434";
const PORT = Number(process.env.TUNNEL_PROXY_PORT) || 11435;
// cloudflared connects out on port 7844 over QUIC (UDP) by default; some networks only allow TCP.
const PROTOCOL = process.env.TUNNEL_PROTOCOL || "auto"; // auto | quic | http2
const MAX_BODY = 40 * 1024 * 1024; // a 4 MB image is ~5.5 MB as base64; leave room for prompts

const tokenFile = path.join(process.cwd(), ".cache", "ollama-tunnel-token");
mkdirSync(path.dirname(tokenFile), { recursive: true });
if (!existsSync(tokenFile)) writeFileSync(tokenFile, randomBytes(24).toString("base64url"), { mode: 0o600 });
const TOKEN = readFileSync(tokenFile, "utf8").trim();

function authorized(req) {
  const given = Buffer.from(String(req.headers.authorization || ""));
  const want = Buffer.from(`Bearer ${TOKEN}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

const ALLOWED = new Set(["POST /api/chat", "GET /api/tags"]);

const server = http.createServer((req, res) => {
  const route = `${req.method} ${(req.url || "").split("?")[0]}`;
  if (!ALLOWED.has(route)) return res.writeHead(404).end("Not found");
  if (!authorized(req)) return res.writeHead(401).end("Unauthorized");
  if (Number(req.headers["content-length"] || 0) > MAX_BODY) return res.writeHead(413).end("Too large");

  const upstream = http.request(
    `${OLLAMA}${req.url}`,
    { method: req.method, headers: { "content-type": req.headers["content-type"] || "application/json" } },
    (up) => {
      res.writeHead(up.statusCode || 502, { "content-type": up.headers["content-type"] || "application/json" });
      up.pipe(res);
    }
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end("Ollama is not running on this laptop. Start the Ollama app.");
  });
  // Cancel the generation if the app gives up (e.g. the user cancels).
  res.on("close", () => upstream.destroy());
  let size = 0;
  req.on("data", (c) => {
    size += c.length;
    if (size > MAX_BODY) {
      req.destroy();
      upstream.destroy();
    }
  });
  req.pipe(upstream);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Token-protected Ollama proxy on http://127.0.0.1:${PORT} -> ${OLLAMA}`);
  const cf = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--protocol", PROTOCOL, "--url", `http://127.0.0.1:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });
  cf.on("error", () => {
    console.error("cloudflared is not installed. Run: brew install cloudflared");
    process.exit(1);
  });
  let shown = false;
  let errors = 0;
  const watch = (chunk) => {
    const text = String(chunk);
    if (/Registered tunnel connection/.test(text)) console.log("Tunnel connected to Cloudflare.");
    for (const line of text.split("\n")) {
      if (/ ERR /.test(line) && errors++ < 4) console.error("cloudflared:", line.replace(/^\S+ ERR /, "").slice(0, 200));
      if (errors === 4 && / ERR /.test(line)) {
        console.error("cloudflared can't connect. Your network may block outbound port 7844: try TUNNEL_PROTOCOL=http2, another network (e.g. a phone hotspot), or see README.");
      }
    }
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (!m || shown) return;
    shown = true;
    console.log(`
Public URL: ${m[0]}

Point the Cloud Run service at it (run in another terminal; the token goes in Secret Manager once):
  printf '%s' "$(cat .cache/ollama-tunnel-token)" | gcloud secrets create ollama-api-key --data-file=-   # first time only
  gcloud run services update packbrief-ai --region us-central1 \\
    --update-env-vars OLLAMA_URL=${m[0]},OLLAMA_MODEL=${process.env.OLLAMA_MODEL || "qwen2.5vl:7b"} \\
    --update-secrets OLLAMA_API_KEY=ollama-api-key:latest

Or for a local test: OLLAMA_URL=${m[0]} OLLAMA_API_KEY=<token in .cache/ollama-tunnel-token>

Keep this window open (and the laptop awake) while the demo runs. Ctrl+C stops the tunnel.`);
  };
  cf.stdout.on("data", watch);
  cf.stderr.on("data", watch);
  cf.on("exit", (code) => {
    console.error(`cloudflared stopped (code ${code}).`);
    process.exit(code || 1);
  });
  const stop = () => {
    cf.kill();
    server.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
});
