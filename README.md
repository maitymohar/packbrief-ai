# PackBrief AI

PackBrief AI takes a packaging artwork image and a product team's change-request email. It finds the explicit changes, the hidden downstream impacts (servings maths, nutrition table, honey/infant warnings, claim thresholds), the conflicts and the missing data. It asks you to clarify those, then writes an interactive, row-by-row **Artwork Revision Brief** for the design agency.

Built with Next.js (App Router), TypeScript, Tailwind CSS v4 and Lucide icons. AI runs on **Claude (`claude-opus-5-5`, via the official `@anthropic-ai/sdk`)** **Google Gemini (`gemini-3.1-pro-preview`)** **OpenAI (`gpt-5.5`)**, or a **free local model through Ollama** (e.g. `qwen2.5vl:7b`, no API key). You can pick any configured one in the UI.

## Run it

```bash
npm install
cp .env.example .env.local     # then paste ANTHROPIC_API_KEY, GEMINI_API_KEY and/or OPENAI_API_KEY (optional, see below)
npm run dev                    # http://localhost:3000
```

Production build: `npm run build && npm start`.

### Tests

```bash
npx playwright install chromium   # first time only
npm run test:all                  # unit/API tests + 15 browser tests, no API key needed
npm run test:live                 # optional: real Claude/Gemini/OpenAI calls using .env.local
npm run eval                      # optional: accuracy score on the 4 sample products (eval/results.md)
```

See [TESTING.md](TESTING.md) for what each test covers and a manual checklist for live mode.

### Demo mode (no API key needed)
Three more sample products (oat drink, baby purée, BBQ sauce) are under **More samples** in the header; they need an AI model. See [public/samples/README.md](public/samples/README.md) for their answer keys.

If none of `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` or `OPENAI_API_KEY` is set, both API routes return realistic sample results for the **Dancing Fish Granola** demo, so the full 3-step flow works offline. Click **Load Demo Data (Dancing Fish Granola)** → **Run Artwork Compliance Audit** → resolve the conflicts → **Generate Revision Brief**.

Suggested demo answers: choose 450g, keep "High in Fibre", enter any nutrition values (e.g. 1990 kJ, 476 kcal, 20.1, 4.3, 58.9, 18.2, 7.9, 11.4, 0.20), and tick "reserve" for the barcode. The brief recalculates servings per pack and the per 45g column from what you enter.

### Free local model (no API key)

```bash
# install Ollama from https://ollama.com, then
ollama pull qwen2.5vl:7b          # ~6 GB vision model
echo 'OLLAMA_MODEL=qwen2.5vl:7b' >> .env
npm run dev                        # pick "Local (Ollama)" in Step 1
```

A 7B model needs roughly 8 GB of free memory and can take a minute or more per step. It reads small print and places location boxes less reliably than the hosted models, so check its output.

### Live mode
Add one or more keys to `.env.local` and restart. Then upload any PNG/JPG/WEBP artwork.

| Provider | Key | Model (override) | Notes |
|---|---|---|---|
| Claude | `ANTHROPIC_API_KEY` ([console](https://console.anthropic.com/settings/keys)) | `claude-opus-5-5` (`CLAUDE_MODEL`) | Streaming, adaptive thinking at `high` effort, server-side refusal fallback enabled (`fallbacks: "default"`) |
| Gemini | `GEMINI_API_KEY` ([AI Studio](https://aistudio.google.com/apikey)) | `gemini-3.1-pro-preview` (`GEMINI_MODEL`) | `responseMimeType: application/json` |
| OpenAI | `OPENAI_API_KEY` ([platform](https://platform.openai.com/api-keys)) | `gpt-5.5` (`OPENAI_MODEL`) | Chat Completions, `response_format: json_object`, image `detail: high` |
| OpenRouter | `OPENROUTER_API_KEY` ([keys](https://openrouter.ai/keys), free account) | `google/gemma-4-31b-it:free` (`OPENROUTER_MODEL`) | **Free vision models** (ids ending `:free`) with a daily request limit. OpenAI-compatible Chat Completions, `response_format: json_object` |
| Local (Ollama) | none: set `OLLAMA_MODEL` | e.g. `qwen2.5vl:7b` (`OLLAMA_MODEL`) | Free, runs on your machine. Native `/api/chat`, `format: json`, `OLLAMA_NUM_CTX` (default 32768), reply capped by `OLLAMA_NUM_PREDICT` (default 6144). Less accurate and slower than the hosted models |

With more than one key set, an **AI model** dropdown appears under the inputs in Step 1. `AI_PROVIDER=claude|gemini|openai|openrouter|ollama` sets the default, which is Claude. All providers use the same prompts (`lib/prompts.ts`) and JSON schema.

## Put it live from your Mac (free, with the local model)

The simplest free way to give judges a working link: your Mac runs the app and Ollama, and [ngrok](https://ngrok.com) gives it a public HTTPS address (it uses port 443, so it works on networks that block other tunnels). No cloud account or card is needed.

One-time setup:

```bash
brew install ngrok
ollama pull qwen2.5vl:7b
# free account: https://dashboard.ngrok.com/signup, then copy your token from
# https://dashboard.ngrok.com/get-started/your-authtoken and run:
ngrok config add-authtoken <your token>
```

Then, with the Ollama app open:

```bash
npm run live                 # builds, starts the app, prints the public link
npm run live -- --no-build   # faster restart, reuses the last build
```

What it does: checks Ollama and the model, loads the model into memory so the first visitor doesn't wait, starts the production server with **only the local model offered** (paid keys in `.env` are ignored so visitors can't spend them; `LIVE_KEEP_KEYS=1` keeps them), and opens the ngrok link. The free ngrok plan gives one fixed `*.ngrok-free.app` address, about 1 GB of traffic a month, and shows visitors a one-time "You are about to visit" page. The Mac must stay awake and online; one audit runs at a time (about 35-80 s each) and others wait. Ctrl+C takes the site offline.

## Deploy with Docker (Google Cloud Run)

The `Dockerfile` builds a small production image (about 370 MB) with the OCR model already inside, so text recognition works with no download. API keys are given when the container starts and are never copied into the image.

### Try the image locally

```bash
docker build -t packbrief-ai .
docker run -p 8080:8080 packbrief-ai                                # demo mode, no key
docker run -p 8080:8080 -e ANTHROPIC_API_KEY=sk-ant-... packbrief-ai # live mode
```

Open http://localhost:8080. Any of `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `AI_PROVIDER` and the model overrides from `.env.example` can be passed with `-e`.

### Deploy to Cloud Run

You need a Google Cloud project with billing turned on (Cloud Run has a monthly free allowance, so a hackathon's traffic normally costs nothing) and the [gcloud CLI](https://cloud.google.com/sdk/docs/install).

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

Store each API key you use in Secret Manager (once), and let Cloud Run read it:

```bash
printf '%s' 'sk-ant-...' | gcloud secrets create anthropic-api-key --data-file=-
gcloud secrets add-iam-policy-binding anthropic-api-key \
  --member="serviceAccount:$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')-compute@developer.gserviceaccount.com" \
  --role=roles/secretmanager.secretAccessor
```

Build and deploy from this folder (Cloud Build uses the `Dockerfile`):

```bash
gcloud run deploy packbrief-ai --source . --region us-central1 \
  --allow-unauthenticated --memory 2Gi --cpu 1 --timeout 300 \
  --min-instances 0 --max-instances 2 \
  --set-secrets ANTHROPIC_API_KEY=anthropic-api-key:latest
```

It prints the public URL when it finishes. Leave out `--set-secrets` to deploy the free demo mode. For Gemini, OpenAI or OpenRouter, create `gemini-api-key` / `openai-api-key` / `openrouter-api-key` the same way and add e.g. `OPENROUTER_API_KEY=openrouter-api-key:latest` (comma-separated) to `--set-secrets`.

Why these flags: an audit or brief can take 30-80 s, so `--timeout 300` matches the routes' limit; 2 GiB leaves room for the OCR worker; `--min-instances 0` scales to zero when idle (the first visit after a quiet spell takes a few seconds), and `--max-instances 2` caps the bill. Running Ollama inside Cloud Run is not practical: with no GPU a 7B vision model takes several minutes per step. Use one of the free options below instead.

### Live AI with no paid credits

**1. Free OpenRouter models (always on).** Create a free account and key at [openrouter.ai/keys](https://openrouter.ai/keys), store it as the secret `openrouter-api-key` (as above) and deploy with `--set-secrets OPENROUTER_API_KEY=openrouter-api-key:latest --set-env-vars AI_PROVIDER=openrouter`. The default model is `google/gemma-4-31b-it:free`; set `OPENROUTER_MODEL` to another free vision model if it is busy. Free models have a daily request limit and are less accurate than the paid ones, but the rule checks and OCR still run in full.

**2. The Ollama model on your laptop, through a tunnel (backup).** The deployed app calls Ollama on your Mac, so it is as fast as running locally. With Ollama running:

```bash
brew install cloudflared            # once
node scripts/ollama-tunnel.mjs      # keep this window open during the demo
```

It starts a proxy that forwards only `POST /api/chat` (and a health check) to Ollama, and only with a secret token (made once and kept in `.cache/ollama-tunnel-token`, git-ignored), then opens a free Cloudflare quick tunnel to it and prints the public URL plus the `gcloud run services update ... OLLAMA_URL=... OLLAMA_API_KEY=...` command to point the service at it. The URL changes each time the tunnel starts, so run that command again after a restart. The laptop must stay awake and online.

cloudflared needs outbound port 7844. If it prints `dial tcp ...:7844: i/o timeout`, the network blocks it: try `TUNNEL_PROTOCOL=http2 node scripts/ollama-tunnel.mjs`, or another network such as a phone hotspot.

## Rule checks (AI + code)

The AI reads the artwork and the email. Then `lib/rules` re-checks the regulatory traps **in plain code**, so they are caught even when a small or local model misses them:

| Rule | What it checks | Based on |
|---|---|---|
| Honey for infants | Honey + "from N months" (N < 12) or a baby/toddler claim | FSA / NHS guidance (infant botulism) |
| No added sugar | Claim on pack while the email adds sugar, honey or syrup | Reg (EC) 1924/2006, Annex |
| Vegan | Vegan claim while honey, milk, egg etc. is in or added to the recipe | Reg (EU) 1169/2011, Art 7 |
| Reduced [nutrient] | The actual % cut vs 25% (salt) or 30% (others) | Reg (EC) 1924/2006, Annex |
| New allergen | An added ingredient from the 14 regulated allergens | Reg (EU) 1169/2011, Art 9, 21, Annex II |
| Gluten free | Gluten-free claims when the supply isn't certified | Reg (EU) 828/2014 |
| Servings maths | Recalculates "N servings of Xg" for every candidate pack size | Reg (EU) 1169/2011, Art 33, Annex XV |
| Per-portion column | Per pouch / per serving column after a size change | Reg (EU) 1169/2011, Art 33 |
| Source of / High in | %NRV vs threshold (7.5% per 100ml for drinks, 15% per 100g) and nutrient declared | Reg (EC) 1924/2006; FIC Annex XIII |
| Barcode | New net quantity → new GTIN | GS1 GTIN Management Standard |
| Recipe → nutrition | Recipe change → new nutrition values must be supplied, not estimated | Reg (EU) 1169/2011, Art 9, 30-31 |

An AI finding a rule agrees with is marked **Confirmed by rule check**; one only the rule found is added as **Found by rule check**. Each shows its citation. In the brief, the servings row is recalculated by code. Rules are simplified checks for testing, not legal advice.

### Exact locations (text recognition)

As soon as an artwork is uploaded, `POST /api/ocr` reads its text locally with Tesseract (`tesseract.js`, no API key; the English model is downloaded once to `.cache/tesseract`). Each brief row, locked element and audit finding is then matched to the recognised words by its current text (or the text it quotes), so its highlight box sits exactly on that text. Two rows with the same text (e.g. Front and Back net weight) get different places. Items that can't be found keep the AI's box. The viewer shows how many locations were pinned, and the marked-up export uses the pinned boxes. The recognised text is also passed to the rule checks, so they still work if the model skipped some text.

Limits: light text on dark or coloured backgrounds is sometimes not recognised; those items keep the AI's box.

### Accuracy score

Each product has an answer key (`public/demo/expected.json`, `public/samples/*/expected.json`). `npm run eval` sends every product to a real model (one call each) and writes `eval/results.md`: AI only vs AI + rule checks. `EVAL_PROVIDER=ollama npm run eval` picks the provider.

## How it works

| Step | What happens |
|---|---|
| 1. Upload & Email | Drag-and-drop artwork (downscaled client-side to ≤2400px) + email textarea |
| 2. Audit & Clarify | `POST /api/audit` → Claude or Gemini reads every panel verbatim and returns **Conflicts** (amber), **Hidden Downstream Impacts** (blue) and **Missing Information** (red) |
| 1b. Text recognition | `POST /api/ocr` finds every word and its position (see above) |
| 2b. Rule checks | `lib/rules` runs on the email + the text the AI read; results merged into the audit (see above) |
| 3. Review & Export | `POST /api/brief` with image, email and your answers → split-screen workbench: sticky artwork viewer (40%) with SVG `box_2d` highlight on row hover, brief table (60%) with Accept / Edit / Reject, + Add Manual Change, Locked "Do Not Change" elements, and an export bar (filter Accepted/All, Copy Markdown table, download .md / .json, **marked-up artwork PNG** with numbered boxes, printable agency brief) |

Prompt rules (see `lib/prompts.ts`): read every panel verbatim; one row per location (Front weight and Back weight are separate rows); never invent nutrition values or barcode digits (`[LEAVE BLANK - RESERVED FOR GS1 BARCODE]`); return `box_2d` as `[ymin, xmin, ymax, xmax]` on a 0-1000 scale for every element.

## Project layout

```
app/page.tsx              3-step flow and state
app/api/audit/route.ts    API call 1 (Claude/Gemini, or mock fallback)
app/api/brief/route.ts    API call 2 (Claude/Gemini, or mock fallback)
app/api/provider/route.ts Which providers have keys configured
components/               Header/stepper, StepInput, StepAudit, Workbench, ArtworkViewer
lib/ai.ts                 Provider routing
lib/claude.ts             Claude client (@anthropic-ai/sdk)
lib/gemini.ts             Gemini REST client
lib/openai.ts, openrouter.ts, ollama.ts  OpenAI, OpenRouter (free models) and local Ollama clients
lib/prompts.ts            System prompts and JSON schemas
lib/demo/                 Demo email, artwork layout and mock responses
public/demo/              Sample carton artwork (front, back, both sides) as PNG + SVG
scripts/                  Regenerates the demo artwork; fetch-ocr-model.mjs bakes the OCR model into the image;
                          ollama-tunnel.mjs shares the laptop's Ollama with a deployed copy;
                          live.mjs (npm run live) puts the app live from this Mac via ngrok
Dockerfile                Production image for Cloud Run / any Docker host
```

Regenerate the demo artwork (optional): `node --experimental-strip-types scripts/render-demo-art.ts`, then `node scripts/svg-to-png.mjs` (needs Playwright).
