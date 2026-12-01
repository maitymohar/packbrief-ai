import { NextResponse } from "next/server";
import { recognizeWords } from "@/lib/ocr";
import { readJSONBody } from "@/lib/normalize";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST { image } → recognised words with 0-1000 boxes, for pinning findings to exact text. */
export async function POST(req: Request) {
  const body = await readJSONBody<{ image?: string }>(req);
  if (!body || typeof body.image !== "string" || !body.image) return NextResponse.json({ error: "An image is required." }, { status: 400 });
  try {
    return NextResponse.json(await recognizeWords(body.image));
  } catch (e) {
    return NextResponse.json({ error: `Text recognition failed: ${(e as Error).message}` }, { status: 500 });
  }
}
