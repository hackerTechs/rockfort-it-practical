# syntax=docker/dockerfile:1
# Build from the repo root:  docker build -f apps/web/Dockerfile .

# ---- build stage ----
FROM node:20-alpine AS build
WORKDIR /app

# Install dependencies using only manifests first (better layer caching).
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN npm ci

# Copy sources and build shared → web.
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web

# VITE_* values are baked into the static bundle at build time. The client talks
# to the same origin (/api and /socket.io), which nginx proxies to the API, so
# these are only needed when the browser must reach the API on another origin.
ARG VITE_API_URL
ARG VITE_SOCKET_URL
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}

RUN npm run build -w @rockfort/shared && npm run build -w @rockfort/web

# ---- runtime stage ----
FROM nginx:1.27-alpine AS runtime

# SPA + reverse-proxy config (/api and /socket.io → api:4000).
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
