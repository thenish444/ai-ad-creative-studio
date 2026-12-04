FROM node:22-bookworm-slim AS build
# Build tools for native modules (better-sqlite3 compiles from source).
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
RUN useradd -r -u 1001 app && mkdir -p /data && chown app /data
COPY --from=build --chown=app /app/package.json ./
COPY --from=build --chown=app /app/node_modules ./node_modules
COPY --from=build --chown=app /app/.next ./.next
COPY --from=build --chown=app /app/public ./public
COPY --from=build --chown=app /app/next.config.ts ./
USER app
VOLUME /data
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
