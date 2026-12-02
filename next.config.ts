import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, used by the Docker image (which sets this);
  // left off otherwise so "next start" (npm start, npm run live) works without a warning.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Tesseract starts its own worker thread from files inside the package: don't bundle it.
  serverExternalPackages: ["tesseract.js"],
  // The tracer misses the files that worker loads (the WebAssembly engine and its helpers), so
  // hosts that deploy only traced files (Vercel, standalone output) would ship OCR without them.
  outputFileTracingIncludes: {
    "/api/ocr": [
      "./node_modules/{tesseract.js,tesseract.js-core,bmp-js,idb-keyval,is-url,node-fetch,whatwg-url,tr46,webidl-conversions,regenerator-runtime,wasm-feature-detect,zlibjs}/**/*",
    ],
  },
};

export default nextConfig;
