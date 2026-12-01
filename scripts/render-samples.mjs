/**
 * Generates the extra sample artworks in public/samples/ (all brands, people and addresses are fictional).
 *   node scripts/render-samples.mjs
 * Each product is a flat dieline: panels left to right, blocks flowing top to bottom.
 * Writes public/samples/<slug>/artwork.svg and artwork.png (PNG rendered with Playwright).
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = "Helvetica, Arial, sans-serif";

/** Greedy word wrap using an average glyph width estimate. */
function wrap(text, width, size, factor = 0.53) {
  const max = Math.max(4, Math.floor(width / (size * factor)));
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (next.length > max && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

function textLines(x, y, lines, size, { weight = 400, fill = "#1F2937", anchor = "start", family = FONT, lh = 1.25 } = {}) {
  return lines
    .map((t, i) => `<text x="${x}" y="${y + size + i * size * lh}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" font-family="${family}">${esc(t)}</text>`)
    .join("\n");
}

/** Render one block at (x, y) within width w. Returns { svg, h }. */
function block(b, x, y, w, theme) {
  const ink = theme.ink;
  switch (b.type) {
    case "logo": {
      const h = b.h ?? 110;
      const size = b.size ?? 38;
      // textLines takes the top of the text box; with a subtitle, sit the name above centre.
      const nameTop = b.sub ? y + h / 2 - size * 1.05 : y + h / 2 - size * 0.7;
      return {
        h,
        svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${theme.primary}"/>
${textLines(x + w / 2, nameTop, [b.text], size, { weight: 800, fill: "#fff", anchor: "middle", family: "Georgia, serif" })}
${b.sub ? textLines(x + w / 2, y + h / 2 + 8, [b.sub], 14, { weight: 600, fill: "#fff", anchor: "middle" }) : ""}`,
      };
    }
    case "title": {
      const size = b.size ?? 44;
      const lines = b.lines ?? wrap(b.text, w, size, 0.6);
      return { h: lines.length * size * 1.2 + 8, svg: textLines(x + w / 2, y, lines, size, { weight: 900, fill: b.fill ?? theme.dark, anchor: "middle" }) };
    }
    case "picture": {
      const h = b.h ?? 220;
      const cx = x + w / 2;
      const cy = y + h / 2 - 10;
      return {
        h,
        svg: `<ellipse cx="${cx}" cy="${cy}" rx="${w * 0.4}" ry="${h * 0.38}" fill="${theme.soft}" stroke="${theme.primary}" stroke-width="5"/>
<circle cx="${cx - w * 0.12}" cy="${cy}" r="${h * 0.2}" fill="${theme.accent}"/>
<circle cx="${cx + w * 0.12}" cy="${cy + 8}" r="${h * 0.16}" fill="${theme.primary}" opacity=".75"/>
${textLines(cx, y + h - 26, [b.caption ?? "Serving suggestion"], 13, { fill: "#6B7280", anchor: "middle" })}`,
      };
    }
    case "roundel": {
      const r = b.r ?? 66;
      const cx = b.align === "left" ? x + r + 4 : b.align === "center" ? x + w / 2 : x + w - r - 4;
      const lines = b.text.split("\n");
      const size = b.size ?? 20;
      return {
        h: r * 2 + 10,
        svg: `<circle cx="${cx}" cy="${y + r}" r="${r}" fill="${b.fill ?? theme.accent}"/>
<circle cx="${cx}" cy="${y + r}" r="${r - 9}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/>
${textLines(cx, y + r - (lines.length * size * 1.15) / 2 - 4, lines, size, { weight: 900, fill: "#fff", anchor: "middle", lh: 1.15 })}`,
      };
    }
    case "badge": {
      const size = b.size ?? 22;
      const h = size + 26;
      const bw = Math.min(w, b.w ?? w);
      return {
        h: h + 4,
        svg: `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="${h / 2}" fill="${b.fill ?? theme.accent}"/>
${textLines(x + bw / 2, y + 10, [b.text], size, { weight: 800, fill: b.color ?? theme.dark, anchor: "middle" })}`,
      };
    }
    case "text": {
      const size = b.size ?? 15;
      const lines = wrap(b.text, w, size);
      return { h: lines.length * size * 1.3 + 6, svg: textLines(b.align === "right" ? x + w : x, y, lines, size, { weight: b.weight ?? 400, fill: b.fill ?? ink, anchor: b.align === "right" ? "end" : "start", family: b.serif ? "Georgia, serif" : FONT }) };
    }
    case "boxed": {
      const size = b.size ?? 14;
      const lines = wrap(b.text, w - 24, size);
      const h = lines.length * size * 1.3 + 22 + (b.heading ? size + 8 : 0);
      return {
        h: h + 6,
        svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${b.bg ?? "#fff"}" stroke="${b.border ?? ink}" stroke-width="2"/>
${b.heading ? textLines(x + 12, y + 8, [b.heading], size + 1, { weight: 800 }) : ""}
${textLines(x + 12, y + 8 + (b.heading ? size + 8 : 0), lines, size)}`,
      };
    }
    case "table": {
      const size = b.size ?? 14;
      const rowH = size + 11;
      const cols = b.cols; // column x offsets as fractions of w
      let svg = `<rect x="${x}" y="${y}" width="${w}" height="${rowH * (b.rows.length + 1) + 8}" fill="#fff" stroke="${ink}" stroke-width="2"/>`;
      svg += textLines(x + 10, y + 4, [b.heading], size + 1, { weight: 800 });
      b.rows.forEach((row, i) => {
        const ry = y + rowH * (i + 1) + 2;
        svg += `<line x1="${x}" y1="${ry}" x2="${x + w}" y2="${ry}" stroke="#CBD5E1"/>`;
        row.forEach((cell, c) => {
          const cx = c === 0 ? x + 10 : x + w * cols[c] ;
          svg += textLines(cx, ry + 2, [cell], size, { weight: i === 0 ? 700 : 400, anchor: c === 0 ? "start" : "end" });
        });
      });
      return { h: rowH * (b.rows.length + 1) + 14, svg };
    }
    case "barcode": {
      const h = b.h ?? 120;
      const bw = Math.min(w, 220);
      let bars = "";
      let bx = x + 10;
      const digits = b.digits.replace(/\D/g, "");
      for (let i = 0; bx < x + bw - 10; i++) {
        const d = Number(digits[i % digits.length]);
        const lw = 1 + (d % 3);
        bars += `<rect x="${bx}" y="${y + 8}" width="${lw}" height="${h - 40}" fill="#111"/>`;
        bx += lw + 1 + ((d * 7) % 3);
      }
      return {
        h: h + 4,
        svg: `<rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="#fff" stroke="#CBD5E1"/>${bars}
${textLines(x + bw / 2, y + h - 30, [b.digits], 15, { anchor: "middle", family: "monospace" })}`,
      };
    }
    case "icons": {
      const size = 54;
      let svg = "";
      b.items.forEach((label, i) => {
        const ix = x + i * (size + 18);
        svg += `<rect x="${ix}" y="${y}" width="${size}" height="${size}" rx="10" fill="none" stroke="${ink}" stroke-width="2"/>
<path d="M${ix + 14},${y + 34} l12,-16 l12,16 z" fill="none" stroke="${ink}" stroke-width="2"/>
${textLines(ix + size / 2, y + size + 2, [label], 11, { anchor: "middle" })}`;
      });
      return { h: size + 22, svg };
    }
    case "spacer":
      return { h: b.h ?? 20, svg: "" };
    default:
      throw new Error(`unknown block ${b.type}`);
  }
}

function renderProduct(p) {
  const H = p.height ?? 1000;
  const W = p.panels.reduce((s, pn) => s + pn.w, 0);
  let x = 0;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>`;
  for (const pn of p.panels) {
    svg += `<rect x="${x}" y="0" width="${pn.w}" height="${H}" fill="${pn.front ? p.theme.bg : p.theme.bg2}" stroke="#94A3B8" stroke-width="2" stroke-dasharray="10 6"/>
<text x="${x + pn.w / 2}" y="22" font-size="12" fill="#94A3B8" text-anchor="middle" font-family="monospace" letter-spacing="2">${esc(pn.name)}</text>`;
    const pad = pn.pad ?? 28;
    let y = 44;
    for (const b of pn.blocks) {
      if (b.at) y = b.at; // pin a block to a fixed y
      const r = block(b, x + pad, y, pn.w - pad * 2, p.theme);
      svg += r.svg + "\n";
      y += r.h + (b.gap ?? 14);
    }
    if (y > H + 4) console.warn(`  ! ${p.slug} / ${pn.name} overflows by ${Math.round(y - H)}px`);
    x += pn.w;
  }
  return { svg: svg + "</svg>", W, H };
}

// ------------------------------------------------------------------ products

const products = [
  {
    slug: "1-moonbeam-oat-drink",
    theme: { primary: "#4338CA", dark: "#312E81", accent: "#F59E0B", soft: "#EEF2FF", bg: "#F5F7FF", bg2: "#FBFCFF", ink: "#1F2937" },
    panels: [
      {
        name: "LEFT SIDE PANEL", w: 260,
        blocks: [
          { type: "text", text: "Our story", size: 20, weight: 800 },
          { type: "text", text: "Moonbeam started in a tiny kitchen in Leeds with one idea: oat drinks that taste like a slow Sunday morning. We still mill our oats the same way today.", size: 15, serif: true },
          { type: "spacer", h: 40 },
          { type: "text", text: "SERVE CHILLED", size: 16, weight: 800 },
          { type: "text", text: "Perfect on cereal, in coffee or straight from the glass.", size: 15 },
          { type: "text", text: "moonbeamoats.example", size: 15, weight: 700, at: 920 },
        ],
      },
      {
        name: "FRONT PANEL", w: 560, front: true,
        blocks: [
          { type: "logo", text: "Moonbeam", sub: "OAT DRINKS · EST. 2016", size: 40 },
          { type: "title", lines: ["ORIGINAL", "OAT DRINK"], size: 52 },
          { type: "picture", h: 240, caption: "Serving suggestion" },
          { type: "roundel", text: "NO ADDED\nSUGAR", align: "right", fill: "#DB2777", size: 17 },
          { type: "badge", text: "GLUTEN FREE OATS", w: 300 },
          { type: "text", text: "Creamy, smooth & naturally delicious", size: 20, serif: true, fill: "#312E81" },
          { type: "text", text: "1L ℮", size: 40, weight: 900, align: "right", at: 900 },
        ],
      },
      {
        name: "RIGHT SIDE PANEL", w: 260,
        blocks: [
          { type: "text", text: "SHAKE WELL BEFORE USE", size: 16, weight: 800 },
          { type: "text", text: "Once opened, keep refrigerated and use within 5 days.", size: 15 },
          { type: "spacer", h: 20 },
          { type: "badge", text: "VEGAN", w: 140, fill: "#16A34A", color: "#fff" },
          { type: "icons", items: ["CARTON", "CAP"] },
          { type: "text", text: "Carton – Recycle. Cap – Recycle.", size: 14 },
          { type: "logo", text: "Moonbeam", size: 26, h: 80, at: 860 },
        ],
      },
      {
        name: "BACK PANEL", w: 660,
        blocks: [
          { type: "boxed", heading: "INGREDIENTS", text: "Water, OATS (10%), Rapeseed Oil, Acidity Regulator (Dipotassium Phosphate), Sea Salt, Vitamins (D2, B12). Made with gluten-free OATS." },
          { type: "boxed", heading: "ALLERGY ADVICE", text: "For allergens, see ingredients in BOLD.", bg: "#FFF7ED" },
          {
            type: "table", heading: "NUTRITION INFORMATION", cols: [0, 0.68, 0.95],
            rows: [
              ["Typical values", "per 100ml", "per 250ml"],
              ["Energy", "195kJ / 46kcal", "488kJ / 115kcal"],
              ["Fat", "1.5g", "3.8g"],
              ["  of which saturates", "0.2g", "0.5g"],
              ["Carbohydrate", "6.7g", "16.8g"],
              ["  of which sugars", "4.0g", "10.0g"],
              ["Fibre", "0.8g", "2.0g"],
              ["Protein", "1.0g", "2.5g"],
              ["Salt", "0.10g", "0.25g"],
              ["Vitamin D", "1.1µg (22%*)", "2.8µg (55%*)"],
              ["Vitamin B12", "0.38µg (15%*)", "0.95µg (38%*)"],
            ],
          },
          { type: "text", text: "*Reference intake. This pack contains 4 servings of 250ml.", size: 14 },
          { type: "text", text: "Best before: see top of pack.", size: 14 },
          { type: "text", text: "Moonbeam Oat Co., 4 Mill Yard, Leeds LS1 0AA, UK", size: 14 },
          { type: "barcode", digits: "5 060000 111222", h: 110 },
        ],
      },
    ],
  },
  {
    slug: "2-little-sprout-baby-puree",
    height: 900,
    theme: { primary: "#15803D", dark: "#14532D", accent: "#F97316", soft: "#F0FDF4", bg: "#F7FEF9", bg2: "#FCFFFD", ink: "#1F2937" },
    panels: [
      {
        name: "FRONT OF POUCH", w: 700, front: true,
        blocks: [
          { type: "logo", text: "Little Sprout", sub: "ORGANIC BABY FOOD", size: 40 },
          { type: "badge", text: "FROM 6 MONTHS", w: 280, fill: "#FDE68A" },
          { type: "title", lines: ["APPLE & MANGO", "SMOOTH PURÉE"], size: 50 },
          { type: "picture", h: 230, caption: "Illustration only" },
          { type: "roundel", text: "NO ADDED\nSUGAR\nOR SALT", align: "left", size: 15, r: 74 },
          { type: "badge", text: "ORGANIC", w: 180, fill: "#15803D", color: "#fff" },
          { type: "text", text: "90g ℮", size: 36, weight: 900, align: "right", at: 820 },
        ],
      },
      {
        name: "BACK OF POUCH", w: 700,
        blocks: [
          { type: "boxed", heading: "INGREDIENTS", text: "Organic Apple (70%), Organic Mango (30%). Contains naturally occurring sugars." },
          {
            type: "table", heading: "NUTRITION INFORMATION", cols: [0, 0.6, 0.95],
            rows: [
              ["Typical values", "per 100g", "per pouch (90g)"],
              ["Energy", "250kJ / 59kcal", "225kJ / 53kcal"],
              ["Fat", "0.2g", "0.2g"],
              ["  of which saturates", "<0.1g", "<0.1g"],
              ["Carbohydrate", "13.1g", "11.8g"],
              ["  of which sugars", "11.9g", "10.7g"],
              ["Fibre", "1.6g", "1.4g"],
              ["Protein", "0.4g", "0.4g"],
              ["Salt", "<0.01g", "<0.01g"],
            ],
          },
          { type: "boxed", heading: "FEEDING GUIDE", text: "From 6 months. Serve at room temperature or warm gently. Always check the temperature before feeding. Once opened, refrigerate and use within 24 hours. Do not feed directly from the pouch.", bg: "#FFFBEB" },
          { type: "boxed", heading: "IMPORTANT", text: "Never leave your baby unattended while feeding. Discard the cap: choking hazard.", bg: "#FEF2F2", border: "#DC2626" },
          { type: "text", text: "Best before: see top of pouch.   Store in a cool, dry place.", size: 14 },
          { type: "text", text: "Little Sprout Foods Ltd, 22 Orchard Row, Bath BA1 0ZZ, UK", size: 14 },
          { type: "barcode", digits: "5 060000 333444", h: 100 },
        ],
      },
    ],
  },
  {
    slug: "3-ember-oak-bbq-sauce",
    height: 700,
    theme: { primary: "#7C2D12", dark: "#431407", accent: "#EA580C", soft: "#FFF7ED", bg: "#FFFAF5", bg2: "#FFFCFA", ink: "#1C1917" },
    panels: [
      {
        name: "FRONT LABEL", w: 640, front: true,
        blocks: [
          { type: "logo", text: "Ember & Oak", sub: "SMOKEHOUSE KITCHEN", size: 40 },
          { type: "title", lines: ["SMOKY CHIPOTLE", "BBQ SAUCE"], size: 46 },
          { type: "roundel", text: "VEGAN", align: "left", fill: "#16A34A", r: 54, size: 20 },
          { type: "badge", text: "SLOW SMOKED OVER OAK", w: 360, fill: "#FDBA74" },
          { type: "text", text: "Heat level: ●●○○○ (Medium)", size: 18, weight: 700 },
          { type: "text", text: "500ml ℮", size: 34, weight: 900, align: "right", at: 625 },
        ],
      },
      {
        name: "BACK LABEL", w: 760,
        blocks: [
          { type: "boxed", heading: "INGREDIENTS", text: "Tomato Paste (38%), Cider Vinegar, Brown Sugar, Water, Molasses, Chipotle Chilli (3%), Smoked Paprika, Garlic, Onion Powder, Salt, Natural Smoke Flavouring." },
          { type: "boxed", heading: "ALLERGY ADVICE", text: "No allergens. Made in a factory that also handles CELERY.", bg: "#FFF7ED" },
          {
            type: "table", heading: "NUTRITION INFORMATION", cols: [0, 0.62, 0.95],
            rows: [
              ["Typical values", "per 100g", "per 15g serving"],
              ["Energy", "520kJ / 123kcal", "78kJ / 18kcal"],
              ["Fat", "0.3g", "<0.1g"],
              ["  of which saturates", "0.1g", "<0.1g"],
              ["Carbohydrate", "28.0g", "4.2g"],
              ["  of which sugars", "24.5g", "3.7g"],
              ["Protein", "1.4g", "0.2g"],
              ["Salt", "2.1g", "0.32g"],
            ],
          },
          { type: "text", text: "Approx. 38 servings per bottle. Once opened, keep refrigerated and use within 8 weeks.", size: 14 },
          { type: "text", text: "Ember & Oak Ltd, Unit 7 Forge Lane, Sheffield S1 0QQ, UK", size: 14 },
          { type: "barcode", digits: "5 060000 555666", h: 96 },
        ],
      },
    ],
  },
];

const browser = await chromium.launch();
for (const p of products) {
  const { svg, W, H } = renderProduct(p);
  const dir = new URL(`../public/samples/${p.slug}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("artwork.svg", dir), svg);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await page.screenshot({ path: new URL("artwork.png", dir).pathname, clip: { x: 0, y: 0, width: W, height: H } });
  await page.close();
  console.log(`wrote public/samples/${p.slug}/artwork.png (${W}x${H})`);
}
await browser.close();
