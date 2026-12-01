import { NextResponse } from "next/server";
import { availableProviders, modelFor, resolveProvider } from "@/lib/ai";

export const dynamic = "force-dynamic";

export function GET() {
  const available = availableProviders();
  return NextResponse.json({
    available: available.map((p) => ({ id: p, model: modelFor(p) })),
    default: resolveProvider(),
  });
}
