# PackBrief AI: production image for Google Cloud Run (or any Docker host).
# Build:  docker build -t packbrief-ai .
# Run:    docker run -p 8080:8080 -e ANTHROPIC_API_KEY=... packbrief-ai
# API keys are passed at run time and are never copied into the image.

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM node:22-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_STANDALONE=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
# Bake the OCR language model into the image (about 10 MB).
RUN node scripts/fetch-ocr-model.mjs

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8080
# The standalone server, the static assets and the sample artwork
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# Tesseract loads its worker and WASM files at run time, which the build trace can miss:
# copy the package and everything it depends on in full.
COPY --from=builder --chown=node:node /app/node_modules/tesseract.js ./node_modules/tesseract.js
COPY --from=builder --chown=node:node /app/node_modules/tesseract.js-core ./node_modules/tesseract.js-core
COPY --from=builder --chown=node:node /app/node_modules/bmp-js ./node_modules/bmp-js
COPY --from=builder --chown=node:node /app/node_modules/idb-keyval ./node_modules/idb-keyval
COPY --from=builder --chown=node:node /app/node_modules/is-url ./node_modules/is-url
COPY --from=builder --chown=node:node /app/node_modules/node-fetch ./node_modules/node-fetch
COPY --from=builder --chown=node:node /app/node_modules/whatwg-url ./node_modules/whatwg-url
COPY --from=builder --chown=node:node /app/node_modules/tr46 ./node_modules/tr46
COPY --from=builder --chown=node:node /app/node_modules/webidl-conversions ./node_modules/webidl-conversions
COPY --from=builder --chown=node:node /app/node_modules/regenerator-runtime ./node_modules/regenerator-runtime
COPY --from=builder --chown=node:node /app/node_modules/wasm-feature-detect ./node_modules/wasm-feature-detect
COPY --from=builder --chown=node:node /app/node_modules/zlibjs ./node_modules/zlibjs
COPY --from=builder --chown=node:node /app/.cache ./.cache
USER node
EXPOSE 8080
CMD ["node", "server.js"]
