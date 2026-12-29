# Latexic for the browser:       docker compose up
# Linux and Mac desktop files:   docker build --target packages --output release .
FROM node:22-bookworm-slim AS build
# The compiler is for the terminal of the desktop app.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates fontconfig zip python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1 LATEXIC_JOBS=2
COPY package.json package-lock.json ./
COPY engine/package.json ./engine/
COPY templates/package.json ./templates/
RUN npm ci --no-audit --no-fund
# The engine and the TeX packages change rarely, so each has its own layer.
COPY scripts/setup/fetch-engine.mjs ./scripts/setup/
COPY engine/setup/fetch.mjs ./engine/setup/
RUN node scripts/setup/fetch-engine.mjs
COPY scripts/setup/fetch-fonts.mjs ./scripts/setup/
RUN node scripts/setup/fetch-fonts.mjs
COPY scripts/setup/warm-cache.mjs ./scripts/setup/
RUN node scripts/setup/warm-cache.mjs
COPY scripts/templates/template-thumbs.mjs ./scripts/templates/
COPY engine ./engine
COPY templates ./templates
# The app must be able to read the cache when it runs as someone else.
RUN node scripts/templates/template-thumbs.mjs --cache-only && chmod -R a+rX vendor
COPY index.html vite.config.mjs ./
COPY scripts ./scripts
COPY public ./public
COPY src ./src
COPY server ./server
COPY extensions ./extensions
RUN npm run build

# Packages the desktop app. Mac apps are signed without an identity, which needs no certificate.
FROM build AS pack
ADD --checksum=sha256:dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002 https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/0.29.0/apple-codesign-0.29.0-x86_64-unknown-linux-musl.tar.gz /tmp/sign.tar.gz
RUN tar -xzf /tmp/sign.tar.gz -C /usr/local/bin --strip-components=1 --wildcards '*/rcodesign'
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY electron ./electron
COPY cli ./cli
RUN node scripts/packaging/pack.mjs linux-x64
RUN node scripts/packaging/pack.mjs darwin-arm64
RUN node scripts/packaging/pack.mjs darwin-x64

FROM scratch AS packages
COPY --from=pack /app/release/*.run /app/release/*.zip /

FROM build AS production
RUN npm prune --omit=dev --omit=optional

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates fontconfig fonts-dejavu-core fonts-liberation && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production LATEXIC_HOST=0.0.0.0 LATEXIC_DATA=/data
COPY --from=production /app/package.json ./
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY --from=production /app/node_modules ./node_modules
COPY --from=production /app/engine ./engine
COPY --from=production /app/templates ./templates
COPY --from=production /app/vendor ./vendor
COPY --from=production /app/dist ./dist
COPY --from=production /app/server ./server
COPY --from=production /app/extensions ./extensions
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 4680
HEALTHCHECK --interval=30s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:4680/api/features').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/web.mjs"]
