import type { FastifyInstance } from 'fastify';

// Problem Details (RFC 9457): the single error envelope for the whole app.
// The dictionary is closed: a new case starts with a contract edit.
const PROBLEM_TYPES = {
  validationError: '/problems/validation-error',
  notFound: '/problems/not-found',
  internalError: '/problems/internal-error',
} as const;

export type ProblemType = (typeof PROBLEM_TYPES)[keyof typeof PROBLEM_TYPES];

export interface Problem {
  status: number;
  type: string;
  title: string;
  detail?: string;
}

// A route-level error carrying its Problem Details payload. instanceof
// routing in the error handler keeps routes declarative: throw and go.
// extra is narrowed to detail so status/type always come from the factory
// arguments: the body must never disagree with the HTTP status code.
export class HttpProblem extends Error {
  readonly statusCode: number;
  readonly problem: Problem;

  constructor(status: number, type: ProblemType, title: string, extra: { detail?: string } = {}) {
    super(title);
    this.statusCode = status;
    this.problem = { status, type, title, ...extra };
  }
}

export const notFoundProblem = (): HttpProblem =>
  new HttpProblem(404, PROBLEM_TYPES.notFound, 'Resource not found');

// Framework-raised 4xx responses (malformed JSON, wrong content type) have no
// dictionary type of their own: the contract assigns them validation-error.
// 5xx stays for genuinely unexpected failures and never leaks details.
export const registerErrorHandler = (app: FastifyInstance): void => {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpProblem) {
      // Deliberate 5xx problems must stay visible in the logs too.
      if (error.statusCode >= 500) {
        request.log.error(error);
      }
      void reply.code(error.statusCode).send(error.problem);
      return;
    }

    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) {
      request.log.error(error);
      void reply.code(500).send({
        status: 500,
        type: PROBLEM_TYPES.internalError,
        title: 'Internal Server Error',
      });
      return;
    }

    const message = error instanceof Error ? error.message : 'Validation failed';
    // Deferred decision (see project MEMORY.md): the echo of error.message is
    // trusted only while every 4xx source is Fastify itself. Once auth/database
    // land, switch to a whitelist: full message for framework validation
    // errors, fixed title for anything else.
    request.log.warn({ err: error }, 'client error');
    void reply.code(status).send({
      status,
      type: PROBLEM_TYPES.validationError,
      title: message || 'Validation failed',
    });
  });
};
