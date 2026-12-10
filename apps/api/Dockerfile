# syntax=docker/dockerfile:1
# Build from the repo root:  docker build -f apps/api/Dockerfile .

# ---- build stage ----
FROM node:20-alpine AS build
WORKDIR /app

# Install dependencies using only manifests first (better layer caching).
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN npm ci

# Copy sources and build shared → api.
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @rockfort/shared && npm run build -w @rockfort/api

# ---- runtime stage ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Non-root user for safety.
RUN addgroup -S app && adduser -S app -G app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/shared/package.json packages/shared/package.json
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/package.json apps/api/package.json
# Some runtime deps (e.g. mongoose and its nested packages) are installed under
# the api workspace rather than hoisted to the root node_modules, so copy the
# workspace's own node_modules too — otherwise they are missing at runtime.
COPY --from=build /app/apps/api/node_modules apps/api/node_modules

RUN mkdir -p /app/uploads && chown -R app:app /app/uploads
USER app

EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
