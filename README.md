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
| Local (Ollama) | none: set `OLLAMA_MODEL` | e.g. `qwen2.5vl:7b` (`OLLAMA_MODEL`) | Free, runs on your machine. Native `/api/chat`, `format: json`, `OLLAMA_NUM_CTX` (default 32768), reply capped by `OLLAMA_NUM_PREDICT` (default 6144). Less accurate and slower than the hosted models |

With more than one key set, an **AI model** dropdown appears under the inputs in Step 1. `AI_PROVIDER=claude|gemini|openai|ollama` sets the default, which is Claude. All providers use the same prompts (`lib/prompts.ts`) and JSON schema.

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
lib/prompts.ts            System prompts and JSON schemas
lib/demo/                 Demo email, artwork layout and mock responses
public/demo/              Sample carton artwork (front, back, both sides) as PNG + SVG
scripts/                  Regenerates the demo artwork (dev only)
```

Regenerate the demo artwork (optional): `node --experimental-strip-types scripts/render-demo-art.ts`, then `node scripts/svg-to-png.mjs` (needs Playwright).
