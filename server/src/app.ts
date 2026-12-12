import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';

import { notFoundProblem, registerErrorHandler } from './problems.js';

// The app is assembled by a factory, not at module level: tests can build it
// with a different public directory (a stub in tests, the built dist in
// production) and importing the module never starts a server.
export interface AppOptions {
  publicDir?: string;
  logger?: boolean;
}

export function createApp(options: AppOptions = {}) {
  const { publicDir: publicDirOption, ...fastifyOptions } = options;
  // Resolved from the working directory (repo root via npm start, /app in
  // the image): import.meta.dirname would point at the compiled dist-server
  // and break after the tsc build.
  const publicDir = publicDirOption ?? resolve(process.cwd(), 'dist');

  // Fail fast: @fastify/static only warns about a missing root, and without
  // the built frontend every page would silently degrade.
  if (!existsSync(publicDir) || !statSync(publicDir).isDirectory()) {
    throw new Error(
      `publicDir does not exist or is not a directory: ${publicDir}. Run "npm run build" first.`,
    );
  }

  const app = Fastify({ logger: true, ...fastifyOptions });

  app.register(fastifyStatic, { root: publicDir });

  app.get('/api/health', async () => ({ status: 'ok' }));

  registerErrorHandler(app);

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
