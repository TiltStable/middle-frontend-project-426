import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';

import type { AppDb } from './db/types.js';
import { DEFAULT_SESSION_TTL_MS } from './auth/sessions.js';
import { notFoundProblem, registerErrorHandler } from './problems.js';
import { contractSchemas } from './schemas.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerOrdersRoutes } from './routes/orders.js';

// The app is assembled by a factory, not at module level: tests can build it
// on PGlite with a stub public directory, the production server passes the
// node-postgres handle, and importing the module never starts a server.
export interface AppOptions {
  db: AppDb;
  sessionTtlMs?: number;
  publicDir?: string;
  logger?: boolean;
}

export function createApp(options: AppOptions) {
  const {
    db,
    sessionTtlMs = DEFAULT_SESSION_TTL_MS,
    publicDir: publicDirOption,
    ...fastifyOptions
  } = options;

  // Fail fast on the deploy artifact first (before any database work, so
  // this guard is never shadowed): @fastify/static only warns about a
  // missing root, and without the built frontend every page would silently
  // degrade.
  const publicDir = publicDirOption ?? resolve(process.cwd(), 'dist');
  if (!existsSync(publicDir) || !statSync(publicDir).isDirectory()) {
    throw new Error(
      `publicDir does not exist or is not a directory: ${publicDir}. Run "npm run build" first.`,
    );
  }

  // trustProxy makes request.protocol follow X-Forwarded-Proto: the cookie
  // plugin needs the real scheme to decide the Secure flag (production sits
  // behind Render's TLS proxy, local runs have none).
  const app = Fastify({ logger: true, trustProxy: true, ...fastifyOptions });

  // Cookies stay unsigned: the session token is opaque and cannot be forged.
  app.register(cookie);

  app.register(fastifyStatic, { root: publicDir });

  // The generated contract schemas answer route validation by $ref: routes
  // never restate the shapes the specification already owns.
  for (const contractSchema of contractSchemas) {
    app.addSchema(contractSchema);
  }

  app.get('/api/health', async () => ({ status: 'ok' }));

  registerErrorHandler(app);
  registerAuthRoutes(app, db, sessionTtlMs);
  registerCatalogRoutes(app, db);
  registerOrdersRoutes(app, db, sessionTtlMs);

  // Runs after neither the route tree nor the static plugin matched: a
  // non-API path is a deep link into the SPA, an API path is a contract
  // miss and must answer JSON, not index.html.
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      reply.code(404).send(notFoundProblem().problem);

      return;
    }

    reply.sendFile('index.html');
  });

  return app;
}
