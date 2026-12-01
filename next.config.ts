import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tesseract starts its own worker thread from files inside the package: don't bundle it.
  serverExternalPackages: ["tesseract.js"],
};

export default nextConfig;
