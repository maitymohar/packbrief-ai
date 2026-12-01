/**
 * Generates the sample Dancing Fish Granola carton artwork.
 *   node --experimental-strip-types scripts/render-demo-art.ts
 * Writes public/demo/dancing-fish-artwork.svg (PNG is rendered from it with Playwright,
 * see scripts/svg-to-png.mjs).
 */
import { writeFileSync } from "node:fs";
import { DEMO_W, DEMO_H, PANELS, EL } from "../lib/demo/layout.ts";

const C = {
  cream: "#FFF6E5",
  teal: "#0F766E",
  tealDark: "#134E4A",
  orange: "#F59E0B",
  coral: "#EA580C",
  ink: "#1F2937",
  grey: "#6B7280",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function lines(x: number, y: number, arr: string[], size: number, lh: number, opts: { weight?: number; fill?: string; anchor?: string; family?: string } = {}) {
  return arr
    .map(
      (t, i) =>
        `<text x="${x}" y="${y + i * lh}" font-size="${size}" font-weight="${opts.weight ?? 400}" fill="${opts.fill ?? C.ink}" text-anchor="${opts.anchor ?? "start"}" font-family="${opts.family ?? "Helvetica, Arial, sans-serif"}">${esc(t)}</text>`
    )
    .join("\n");
}

function fish(cx: number, cy: number, s: number, fill: string) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <path d="M-40,0 C-20,-28 25,-28 40,0 C25,28 -20,28 -40,0 Z" fill="${fill}"/>
    <path d="M-38,0 L-62,-20 L-56,0 L-62,20 Z" fill="${fill}"/>
    <circle cx="22" cy="-5" r="4" fill="#fff"/>
    <path d="M0,-18 C6,-6 6,6 0,18" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/>
  </g>`;
}

const panelLabels = Object.entries(PANELS)
  .map(([k, p]) => {
    const name = { leftSide: "LEFT SIDE PANEL", front: "FRONT PANEL", rightSide: "RIGHT SIDE PANEL", back: "BACK PANEL" }[k]!;
    return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${k === "front" ? C.cream : "#FFFBF3"}" stroke="#94A3B8" stroke-width="2" stroke-dasharray="10 6"/>
    <text x="${p.x + p.w / 2}" y="${p.y + 22}" font-size="12" fill="#94A3B8" text-anchor="middle" font-family="monospace" letter-spacing="2">${name}</text>`;
  })
  .join("\n");

// --- FRONT ---
const L = EL.frontLogo;
const front = `
  <rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="70" fill="${C.teal}"/>
  ${fish(L.x + 85, L.y + 72, 1.05, C.orange)}
  ${lines(L.x + 165, L.y + 68, ["Dancing Fish"], 44, 0, { weight: 800, fill: "#fff", family: "Georgia, serif" })}
  ${lines(L.x + 168, L.y + 104, ["GRANOLA CO. · EST. 2011"], 16, 0, { weight: 600, fill: "#CCFBF1" })}

  ${lines(EL.frontProductName.x + EL.frontProductName.w / 2, EL.frontProductName.y + 62, ["HONEY ALMOND", "CRUNCH GRANOLA"], 54, 66, { weight: 900, fill: C.tealDark, anchor: "middle" })}

  <g>
    <ellipse cx="${EL.frontIllustration.x + 190}" cy="${EL.frontIllustration.y + 170}" rx="180" ry="110" fill="#fff" stroke="${C.teal}" stroke-width="6"/>
    <path d="M${EL.frontIllustration.x + 10},${EL.frontIllustration.y + 170} Q${EL.frontIllustration.x + 190},${EL.frontIllustration.y + 360} ${EL.frontIllustration.x + 370},${EL.frontIllustration.y + 170} Z" fill="${C.teal}"/>
    ${Array.from({ length: 34 }, (_, i) => {
      const a = (i * 137.5 * Math.PI) / 180;
      const r = 20 + ((i * 47) % 140);
      const x = EL.frontIllustration.x + 190 + Math.cos(a) * r;
      const y = EL.frontIllustration.y + 150 + Math.sin(a) * r * 0.45;
      const col = i % 3 === 0 ? "#B45309" : i % 3 === 1 ? "#D97706" : "#FCD34D";
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${10 + (i % 4) * 3}" ry="${7 + (i % 3) * 2}" fill="${col}"/>`;
    }).join("")}
    <path d="M${EL.frontIllustration.x + 250},${EL.frontIllustration.y + 60} q30,-50 70,-40" stroke="${C.orange}" stroke-width="10" fill="none" stroke-linecap="round"/>
    <text x="${EL.frontIllustration.x + 190}" y="${EL.frontIllustration.y + 292}" font-size="14" fill="${C.grey}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Serving suggestion</text>
  </g>

  <circle cx="${EL.frontFibreRoundel.x + 75}" cy="${EL.frontFibreRoundel.y + 75}" r="72" fill="${C.coral}"/>
  <circle cx="${EL.frontFibreRoundel.x + 75}" cy="${EL.frontFibreRoundel.y + 75}" r="62" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/>
  ${lines(EL.frontFibreRoundel.x + 75, EL.frontFibreRoundel.y + 68, ["HIGH IN", "FIBRE"], 24, 28, { weight: 900, fill: "#fff", anchor: "middle" })}

  <rect x="${EL.frontAlmondCallout.x}" y="${EL.frontAlmondCallout.y}" width="${EL.frontAlmondCallout.w}" height="${EL.frontAlmondCallout.h}" rx="30" fill="${C.orange}"/>
  ${lines(EL.frontAlmondCallout.x + EL.frontAlmondCallout.w / 2, EL.frontAlmondCallout.y + 40, ["WITH 10% ALMONDS"], 26, 0, { weight: 800, fill: C.tealDark, anchor: "middle" })}

  ${lines(EL.frontFamilyClaimSpace.x + 4, EL.frontFamilyClaimSpace.y + 38, ["Baked slow, in small batches"], 22, 0, { weight: 400, fill: C.tealDark, family: "Georgia, serif" })}

  ${lines(EL.frontNetWeight.x + EL.frontNetWeight.w - 6, EL.frontNetWeight.y + 60, ["500g ℮"], 50, 0, { weight: 800, fill: C.tealDark, anchor: "end" })}
`;

// --- BACK ---
const nut = EL.backNutrition;
const nutRows: [string, string, string][] = [
  ["Energy", "1950kJ / 466kcal", "878kJ / 210kcal"],
  ["Fat", "18.0g", "8.1g"],
  ["  of which saturates", "4.2g", "1.9g"],
  ["Carbohydrate", "62.0g", "27.9g"],
  ["  of which sugars", "18.5g", "8.3g"],
  ["Fibre", "7.5g", "3.4g"],
  ["Protein", "10.5g", "4.7g"],
  ["Salt", "0.20g", "0.09g"],
];
const nutTable = `
  <rect x="${nut.x}" y="${nut.y}" width="${nut.w}" height="${nut.h}" fill="#fff" stroke="${C.ink}" stroke-width="2"/>
  <rect x="${nut.x}" y="${nut.y}" width="${nut.w}" height="44" fill="${C.ink}"/>
  ${lines(nut.x + 12, nut.y + 29, ["NUTRITION INFORMATION"], 18, 0, { weight: 800, fill: "#fff" })}
  ${lines(nut.x + 12, nut.y + 72, ["Typical values"], 14, 0, { weight: 700 })}
  ${lines(nut.x + 245, nut.y + 72, ["per 100g"], 14, 0, { weight: 700, anchor: "end" })}
  ${lines(nut.x + 380, nut.y + 72, ["per 45g serving"], 14, 0, { weight: 700, anchor: "end" })}
  <line x1="${nut.x}" y1="${nut.y + 84}" x2="${nut.x + nut.w}" y2="${nut.y + 84}" stroke="${C.ink}" stroke-width="1.5"/>
  ${nutRows
    .map(
      ([a, b, c], i) => `
    ${lines(nut.x + 12, nut.y + 116 + i * 32, [a.trim()], 15, 0, { weight: a.startsWith(" ") ? 400 : 600 }).replace(`x="${nut.x + 12}"`, `x="${nut.x + (a.startsWith(" ") ? 26 : 12)}"`)}
    ${lines(nut.x + 245, nut.y + 116 + i * 32, [b], 15, 0, { anchor: "end" })}
    ${lines(nut.x + 380, nut.y + 116 + i * 32, [c], 15, 0, { anchor: "end" })}
    <line x1="${nut.x}" y1="${nut.y + 126 + i * 32}" x2="${nut.x + nut.w}" y2="${nut.y + 126 + i * 32}" stroke="#D1D5DB"/>`
    )
    .join("")}
  ${lines(nut.x + 12, nut.y + nut.h - 10, ["Reference intake of an average adult (8400kJ / 2000kcal)"], 11, 0, { fill: C.grey })}
`;

const bc = EL.backBarcode;
let bars = "";
{
  let x = bc.x + 22;
  const pattern = "3121132112311213221131121231132131211231211321113121";
  for (let i = 0; i < pattern.length && x < bc.x + bc.w - 22; i++) {
    const w = Number(pattern[i]) * 1.8;
    if (i % 2 === 0) bars += `<rect x="${x.toFixed(1)}" y="${bc.y + 18}" width="${w.toFixed(1)}" height="${bc.h - 70}" fill="#000"/>`;
    x += w + 1.2;
  }
}

const rc = EL.backRecycling;
const back = `
  ${lines(EL.backIngredients.x, EL.backIngredients.y + 22, ["INGREDIENTS"], 18, 0, { weight: 800, fill: C.tealDark })}
  ${lines(EL.backIngredients.x, EL.backIngredients.y + 52, [
    "Wholegrain OATS (55%), Honey (12%), ALMONDS (10%), Sunflower Oil,",
    "Desiccated Coconut, Brown Rice Flour, Sea Salt, Natural Vanilla",
    "Flavouring, Antioxidant: Rosemary Extract.",
    "For allergens, including cereals containing gluten, see ingredients in BOLD.",
  ], 17, 26)}

  <rect x="${EL.backAllergens.x}" y="${EL.backAllergens.y}" width="${EL.backAllergens.w}" height="${EL.backAllergens.h}" fill="#FEF3C7" stroke="${C.orange}" stroke-width="2"/>
  ${lines(EL.backAllergens.x + 14, EL.backAllergens.y + 32, [
    "ALLERGY ADVICE: Contains OATS (gluten) and ALMONDS (tree nuts).",
    "May also contain PEANUTS and SESAME due to the manufacturing process.",
  ], 16, 26, { weight: 600 })}

  ${nutTable}
  ${lines(EL.backServings.x + 2, EL.backServings.y + 25, ["This pack contains approx. 11 servings of 45g"], 16, 0, { weight: 600 })}

  ${lines(EL.backStorage.x, EL.backStorage.y + 20, ["STORAGE"], 15, 0, { weight: 800, fill: C.tealDark })}
  ${lines(EL.backStorage.x, EL.backStorage.y + 44, ["Store in a cool, dry place.", "Once opened, keep in an", "airtight container."], 15, 21)}

  <rect x="${EL.backBestBefore.x}" y="${EL.backBestBefore.y}" width="${EL.backBestBefore.w}" height="${EL.backBestBefore.h}" fill="none" stroke="${C.grey}" stroke-dasharray="5 4"/>
  ${lines(EL.backBestBefore.x + 10, EL.backBestBefore.y + 33, ["Best before: see top of pack"], 15, 0, { fill: C.grey })}

  ${lines(rc.x, rc.y + 20, ["RECYCLING"], 15, 0, { weight: 800, fill: C.tealDark })}
  <g transform="translate(${rc.x + 6},${rc.y + 40})">
    <path d="M24,0 L34,16 L28,16 L28,30 L20,30 L20,16 L14,16 Z" fill="${C.teal}"/>
    <rect x="0" y="34" width="48" height="6" fill="${C.teal}"/>
  </g>
  ${lines(rc.x + 64, rc.y + 62, ["BOX", "Recycle"], 15, 20, { weight: 700 })}
  <g transform="translate(${rc.x + 6},${rc.y + 110})">
    <path d="M24,0 L34,16 L28,16 L28,30 L20,30 L20,16 L14,16 Z" fill="${C.grey}"/>
    <rect x="0" y="34" width="48" height="6" fill="${C.grey}"/>
  </g>
  ${lines(rc.x + 64, rc.y + 130, ["BAG", "Recycle with bags", "at large supermarkets"], 14, 18, { weight: 600 })}

  ${lines(EL.backNetWeight.x + 2, EL.backNetWeight.y + 34, ["Net weight: 500g ℮"], 26, 0, { weight: 800, fill: C.tealDark })}

  ${lines(EL.backAddress.x, EL.backAddress.y + 22, ["Made in the UK by:"], 15, 0, { weight: 700 })}
  ${lines(EL.backAddress.x, EL.backAddress.y + 46, [
    "Dancing Fish Foods Ltd,",
    "12 Harbour Lane, Bristol BS1 4XY, UK.",
    "Careline: 0800 123 4567",
    "www.dancingfishfoods.co.uk",
  ], 15, 24)}

  <rect x="${bc.x}" y="${bc.y}" width="${bc.w}" height="${bc.h}" fill="#fff" stroke="#E5E7EB"/>
  ${bars}
  ${lines(bc.x + bc.w / 2, bc.y + bc.h - 22, ["5 012345 678900"], 20, 0, { anchor: "middle", family: "monospace", weight: 600 })}
`;

// --- LEFT SIDE ---
const left = `
  ${fish(125, EL.leftStory.y + 40, 0.8, C.teal)}
  ${lines(125, EL.leftStory.y + 110, ["OUR STORY"], 22, 0, { weight: 900, fill: C.tealDark, anchor: "middle" })}
  ${lines(EL.leftStory.x + 6, EL.leftStory.y + 150, [
    "It started in a tiny",
    "harbour kitchen in",
    "Bristol, where our",
    "founder baked oats",
    "with local honey and",
    "danced while the",
    "trays cooled.",
    "",
    "Fourteen years on,",
    "we still bake every",
    "batch slowly, by hand,",
    "with the same joy.",
  ], 16, 25, { family: "Georgia, serif" })}
  ${lines(125, EL.leftWebsite.y + 36, ["dancingfishfoods.co.uk"], 15, 0, { weight: 700, fill: C.teal, anchor: "middle" })}
  ${lines(125, EL.leftWebsite.y + 64, ["@dancingfishgranola"], 15, 0, { fill: C.grey, anchor: "middle" })}
`;

// --- RIGHT SIDE ---
const right = `
  ${lines(975, EL.rightServing.y + 30, ["HOW TO ENJOY"], 20, 0, { weight: 900, fill: C.tealDark, anchor: "middle" })}
  ${lines(EL.rightServing.x + 6, EL.rightServing.y + 70, [
    "Serve 45g with",
    "150ml of cold milk,",
    "sprinkle over yogurt,",
    "or enjoy by the",
    "handful.",
    "",
    "Serving suggestion",
    "pictured on front.",
  ], 17, 25)}
  <circle cx="975" cy="${EL.rightVeg.y + 60}" r="46" fill="none" stroke="#16A34A" stroke-width="5"/>
  ${lines(975, EL.rightVeg.y + 76, ["V"], 48, 0, { weight: 900, fill: "#16A34A", anchor: "middle" })}
  ${lines(975, EL.rightVeg.y + 136, ["Suitable for vegetarians"], 15, 0, { weight: 600, fill: "#16A34A", anchor: "middle" })}
  <rect x="${EL.rightLogo.x + 10}" y="${EL.rightLogo.y + 15}" width="${EL.rightLogo.w - 20}" height="100" rx="50" fill="${C.teal}"/>
  ${fish(EL.rightLogo.x + 60, EL.rightLogo.y + 65, 0.6, C.orange)}
  ${lines(EL.rightLogo.x + 140, EL.rightLogo.y + 73, ["Dancing", "Fish"], 20, 0, { weight: 800, fill: "#fff", anchor: "middle", family: "Georgia, serif" }).replace(/<text x="(\d+)" y="(\d+)"([^>]*)>Fish/, (_m, x, y, rest) => `<text x="${x}" y="${Number(y) + 22}"${rest}>Fish`)}
`;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${DEMO_W}" height="${DEMO_H}" viewBox="0 0 ${DEMO_W} ${DEMO_H}">
  <rect width="100%" height="100%" fill="#fff"/>
  ${panelLabels}
  ${front}
  ${back}
  ${left}
  ${right}
</svg>`;

writeFileSync(new URL("../public/demo/dancing-fish-artwork.svg", import.meta.url), svg);
console.log("wrote public/demo/dancing-fish-artwork.svg");
