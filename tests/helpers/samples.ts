/** Test fixtures: the four sample products with their true artwork text (from the SVG sources). */
import fs from "node:fs";
import path from "node:path";
import { MOCK_AUDIT } from "@/lib/demo/mock";
import { DEMO_EMAIL } from "@/lib/demo/email";
import { artworkText } from "@/lib/rules";

const root = process.cwd();

/** Text of every <text> element, grouped by the dashed panel it sits in (by x position). */
export function svgPanelsText(svg: string) {
  const panels: { name: string; x0: number; x1: number; texts: string[] }[] = [];
  const panelRe = /<rect x="([\d.]+)" y="0" width="([\d.]+)"[^>]*stroke-dasharray[^>]*\/>\s*<text[^>]*>([^<]+)<\/text>/g;
  for (const m of svg.matchAll(panelRe)) panels.push({ name: m[3], x0: +m[1], x1: +m[1] + +m[2], texts: [] });
  const textRe = /<text x="([\d.]+)"[^>]*>([^<]*)<\/text>/g;
  for (const m of svg.matchAll(textRe)) {
    const x = +m[1];
    const t = m[2].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
    const p = panels.find((pn) => x >= pn.x0 && x <= pn.x1);
    if (p && t && t !== p.name) p.texts.push(t);
  }
  return panels.map((p) => ({ panel: p.name.replace(/ PANEL| LABEL| OF POUCH/, "").replace(/^\w/, (c) => c) , verbatim_text: p.texts.join(" | ") }));
}

export interface SampleCase {
  id: string;
  dir: string | null;
  email: string;
  panels: { panel: string; verbatim_text: string }[];
  artwork: string;
  imagePath: string;
}

export function loadSamples(): SampleCase[] {
  const out: SampleCase[] = [
    {
      id: "dancing-fish",
      dir: null,
      email: DEMO_EMAIL,
      panels: MOCK_AUDIT.panels_read,
      artwork: artworkText(MOCK_AUDIT.panels_read),
      imagePath: path.join(root, "public/demo/dancing-fish-artwork.png"),
    },
  ];
  const base = path.join(root, "public/samples");
  for (const id of fs.readdirSync(base).filter((d) => fs.statSync(path.join(base, d)).isDirectory()).sort()) {
    const dir = path.join(base, id);
    const panels = svgPanelsText(fs.readFileSync(path.join(dir, "artwork.svg"), "utf8"));
    out.push({ id, dir, email: fs.readFileSync(path.join(dir, "email.txt"), "utf8"), panels, artwork: artworkText(panels), imagePath: path.join(dir, "artwork.png") });
  }
  return out;
}
