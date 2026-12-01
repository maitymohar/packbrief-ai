# Testing PackBrief AI

## Quick start

```bash
npm install
npx playwright install chromium   # first time only, for the browser tests
npm run test:all                  # unit + API + end-to-end (no API key needed)
```

| Command | What it checks | Needs API key? | Time |
|---|---|---|---|
| `npm test` | 47 unit and API route tests (Vitest) | No | ~1 s |
| `npm run test:e2e` | 15 browser tests of the full 3-step demo flow (Playwright). Builds the app and serves it in demo mode on port 3100 | No | ~1 min incl. build |
| `npm run test:all` | Both of the above | No | ~1 min |
| `npm run test:live` | Sends the demo artwork to the real Claude and/or Gemini API and checks the answers | Yes (`.env.local`) | 1-5 min, makes 2 API calls per provider |

## What the automated tests cover

**Unit tests** (`tests/unit/`)
- Parsing model output: plain JSON, ```json fences, JSON wrapped in prose, garbage input.
- `box_2d` validation: valid boxes, 0-1 scale rescaled to 0-1000, clamping, and rejection of inverted, short, null or text boxes.
- Demo data: every artwork element has a valid box, panels line up, and the demo email contains both conflicts.
- Brief logic: Front and Back weight are separate rows, servings per pack are recalculated (450g gives 10, 400g gives approx. 9), per 45g nutrition is calculated from per 100g, missing nutrition stays a placeholder, the GS1 barcode placeholder is exact, the fibre roundel is locked or changed depending on the answer, the infant honey warning is added, and ids are unique.
- Exports: Markdown table escaping and row count, full Markdown brief, clean JSON.
- Provider routing: demo mode with no keys, Claude as default, `AI_PROVIDER` and the per-request choice, and falling back to whichever key exists.
- Prompts still contain the strict rules (verbatim reading, split rows, GS1 placeholder, 0-1000 boxes).

**API route tests** (`tests/api/`)
- `/api/audit` and `/api/brief` return 400 without an email, return demo results in mock mode, and turn bad JSON into a readable 502.
- `/api/brief` uses the clarification answers.
- `/api/provider` reports demo mode when no keys are set.

**End-to-end tests** (`e2e/`)
- Step 1: header and stepper, disabled button when empty, demo loader, PNG upload and remove, rejecting a .txt file.
- Step 2: all three cards, hover highlight on the artwork, verbatim panel text, Back button.
- Step 3: recalculated values, 400g and Source of Fibre path, row hover highlight, Accept / Reject / Restore / Edit / Add Manual Change, Accept all, Accepted filter, Copy as Markdown, .json and .md downloads, print view, and going back to step 2 with answers kept.
- No console errors during the full flow.

## Manual checklist for live mode (with your key)

Do this once before the demo. Put `ANTHROPIC_API_KEY` (and optionally `GEMINI_API_KEY` or `OPENAI_API_KEY`) in `.env.local`, then run `npm run dev`.

| # | Do this | Expect |
|---|---|---|
| 1 | Open http://localhost:3000 | The "AI model" dropdown under the inputs shows Claude (and Gemini if set), not "Demo mode" |
| 2 | Load Demo Data, then Run Artwork Compliance Audit | Takes 20-90 s. A teal "Generated live by Claude (claude-opus-5-5)" banner appears |
| 3 | Look at Conflicts | The 400g vs 450g weight conflict and the High in Fibre conflict both appear |
| 4 | Look at Hidden Impacts | Servings per pack, nutrition table and infant honey warning appear |
| 5 | Look at Missing Information | It asks for nutrition values and does not fill them in itself |
| 6 | Hover each impact | The highlight box lands on the right part of the artwork (roughly is fine) |
| 7 | Answer everything and Generate Revision Brief | The weight has 2 rows (Front and Back), servings shows 10, the barcode shows `[LEAVE BLANK - RESERVED FOR GS1 BARCODE]` |
| 8 | Hover several rows | The boxes are on the right element. If they are badly off, try the other provider |
| 9 | Export: copy Markdown, download .json and .md, open the print view | All work and contain the accepted rows |
| 10 | Upload your own artwork photo (JPG) and a short email | You get a sensible audit, not the Dancing Fish sample |
| 11 | Switch the dropdown to Gemini (if set) and repeat step 2 | The banner says Gemini |
| 12 | Temporarily set a wrong key and run an audit | A red error banner explains the failure, and the app doesn't crash |

Or run `npm run test:live` to check steps 2 to 8 automatically.
