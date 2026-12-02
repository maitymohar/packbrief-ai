import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, used by the Docker image (which sets this);
  // left off otherwise so "next start" (npm start, npm run live) works without a warning.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Tesseract starts its own worker thread from files inside the package: don't bundle it.
  serverExternalPackages: ["tesseract.js"],
};

export default nextConfig;
