import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, used by the Docker image.
  output: "standalone",
  // Tesseract starts its own worker thread from files inside the package: don't bundle it.
  serverExternalPackages: ["tesseract.js"],
};

export default nextConfig;
