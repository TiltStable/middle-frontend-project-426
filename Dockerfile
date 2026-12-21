# Build stage: sources and build tools live here and never ship.
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production dependencies stage: a fresh install without dev packages. A
# separate npm ci here avoids the empty husk directories npm prune leaves
# behind.
FROM node:24-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Runtime stage: only production dependencies, the built SPA, the
# compiled server and the migration files.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/drizzle ./drizzle

EXPOSE 8080
CMD ["node", "dist-server/server/src/server.js"]
