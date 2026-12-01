/**
 * Pixel layout of the sample "Dancing Fish Granola" flat artwork (carton dieline).
 * The same numbers drive both the generated artwork (scripts/render-demo-art.ts)
 * and the mock AI responses, so mock bounding boxes line up exactly.
 */
export const DEMO_W = 1800;
export const DEMO_H = 1000;

export interface Rect { x: number; y: number; w: number; h: number }

export const PANELS: Record<string, Rect> = {
  leftSide: { x: 0, y: 0, w: 250, h: 1000 },
  front: { x: 250, y: 0, w: 600, h: 1000 },
  rightSide: { x: 850, y: 0, w: 250, h: 1000 },
  back: { x: 1100, y: 0, w: 700, h: 1000 },
};

export const EL = {
  // FRONT
  frontLogo: { x: 330, y: 50, w: 440, h: 140 },
  frontProductName: { x: 290, y: 215, w: 520, h: 150 },
  frontIllustration: { x: 300, y: 400, w: 380, h: 300 },
  frontFibreRoundel: { x: 680, y: 400, w: 150, h: 150 },
  frontAlmondCallout: { x: 290, y: 725, w: 300, h: 60 },
  frontFamilyClaimSpace: { x: 290, y: 800, w: 330, h: 60 },
  frontNetWeight: { x: 640, y: 875, w: 190, h: 85 },
  // BACK
  backIngredients: { x: 1130, y: 50, w: 640, h: 150 },
  backAllergens: { x: 1130, y: 215, w: 640, h: 80 },
  backNutrition: { x: 1130, y: 315, w: 390, h: 370 },
  backServings: { x: 1130, y: 692, w: 390, h: 38 },
  backStorage: { x: 1540, y: 315, w: 230, h: 105 },
  backBestBefore: { x: 1540, y: 435, w: 230, h: 55 },
  backRecycling: { x: 1540, y: 505, w: 230, h: 180 },
  backNetWeight: { x: 1130, y: 745, w: 290, h: 50 },
  backAddress: { x: 1130, y: 815, w: 390, h: 150 },
  backBarcode: { x: 1540, y: 745, w: 230, h: 200 },
  // LEFT SIDE
  leftStory: { x: 20, y: 60, w: 210, h: 470 },
  leftWebsite: { x: 20, y: 860, w: 210, h: 100 },
  // RIGHT SIDE
  rightServing: { x: 870, y: 60, w: 210, h: 260 },
  rightVeg: { x: 870, y: 360, w: 210, h: 150 },
  rightLogo: { x: 870, y: 830, w: 210, h: 130 },
} satisfies Record<string, Rect>;

export type DemoElementId = keyof typeof EL;

/** Convert a pixel rect into Gemini-style [ymin, xmin, ymax, xmax] on a 0-1000 scale. */
export function toBox(r: Rect): [number, number, number, number] {
  const pad = 6;
  return [
    Math.max(0, Math.round(((r.y - pad) / DEMO_H) * 1000)),
    Math.max(0, Math.round(((r.x - pad) / DEMO_W) * 1000)),
    Math.min(1000, Math.round(((r.y + r.h + pad) / DEMO_H) * 1000)),
    Math.min(1000, Math.round(((r.x + r.w + pad) / DEMO_W) * 1000)),
  ];
}

export const box = (id: DemoElementId) => toBox(EL[id]);
