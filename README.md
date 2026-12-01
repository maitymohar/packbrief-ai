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
```

See [TESTING.md](TESTING.md) for what each test covers and a manual checklist for live mode.

### Demo mode (no API key needed)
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
| Local (Ollama) | none: set `OLLAMA_MODEL` | e.g. `qwen2.5vl:7b` (`OLLAMA_MODEL`) | Free, runs on your machine. Native `/api/chat`, `format: json`, `OLLAMA_NUM_CTX` (default 32768). Less accurate and slower than the hosted models |

With more than one key set, an **AI model** dropdown appears under the inputs in Step 1. `AI_PROVIDER=claude|gemini|openai|ollama` sets the default, which is Claude. All providers use the same prompts (`lib/prompts.ts`) and JSON schema.

## How it works

| Step | What happens |
|---|---|
| 1. Upload & Email | Drag-and-drop artwork (downscaled client-side to ≤2400px) + email textarea |
| 2. Audit & Clarify | `POST /api/audit` → Claude or Gemini reads every panel verbatim and returns **Conflicts** (amber), **Hidden Downstream Impacts** (blue) and **Missing Information** (red) |
| 3. Review & Export | `POST /api/brief` with image, email and your answers → split-screen workbench: sticky artwork viewer (40%) with SVG `box_2d` highlight on row hover, brief table (60%) with Accept / Edit / Reject, + Add Manual Change, Locked "Do Not Change" elements, and an export bar (filter Accepted/All, Copy Markdown table, download .md / .json, printable agency brief) |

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
lib/prompts.ts            System prompts and JSON schemas
lib/demo/                 Demo email, artwork layout and mock responses
public/demo/              Sample carton artwork (front, back, both sides) as PNG + SVG
scripts/                  Regenerates the demo artwork (dev only)
```

Regenerate the demo artwork (optional): `node --experimental-strip-types scripts/render-demo-art.ts`, then `node scripts/svg-to-png.mjs` (needs Playwright).
