# Build stage: sources and build tools live here and never ship. The
# committed SQL migrations are copied through too: the runtime applies
# them at application start, which the course contract requires.
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build
RUN npm prune --omit=dev

# Runtime stage: only production dependencies, the built SPA, the
# compiled server and the migration files.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/drizzle ./drizzle

EXPOSE 8080
CMD ["node", "dist-server/server.js"]
