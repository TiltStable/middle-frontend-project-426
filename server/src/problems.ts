import type { FastifyInstance } from 'fastify';

// Problem Details (RFC 9457): the single error envelope for the whole app.
// The dictionary is closed: a new case starts with a contract edit.
const PROBLEM_TYPES = {
  validationError: '/problems/validation-error',
  notFound: '/problems/not-found',
  internalError: '/problems/internal-error',
  emailTaken: '/problems/email-taken',
  invalidCredentials: '/problems/invalid-credentials',
  unauthorized: '/problems/unauthorized',
  addressRequired: '/problems/address-required',
  unavailableItems: '/problems/unavailable-items',
} as const;

export type ProblemType = (typeof PROBLEM_TYPES)[keyof typeof PROBLEM_TYPES];

export interface Problem {
  status: number;
  type: string;
  title: string;
  detail?: string;
  unavailableProductIds?: string[];
}

// A route-level error carrying its Problem Details payload. instanceof
// routing in the error handler keeps routes declarative: throw and go.
// extra is narrowed so status/type always come from the factory arguments:
// the body must never disagree with the HTTP status code.
export class HttpProblem extends Error {
  readonly statusCode: number;
  readonly problem: Problem;

  constructor(
    status: number,
    type: ProblemType,
    title: string,
    extra: { detail?: string; unavailableProductIds?: string[] } = {},
  ) {
    super(title);
    this.statusCode = status;
    this.problem = { status, type, title, ...extra };
  }
}

export const notFoundProblem = (): HttpProblem =>
  new HttpProblem(404, PROBLEM_TYPES.notFound, 'Resource not found');

export const emailTakenProblem = (): HttpProblem =>
  new HttpProblem(409, PROBLEM_TYPES.emailTaken, 'Email is already registered');

export const invalidCredentialsProblem = (): HttpProblem =>
  new HttpProblem(401, PROBLEM_TYPES.invalidCredentials, 'Invalid email or password');

export const unauthorizedProblem = (): HttpProblem =>
  new HttpProblem(401, PROBLEM_TYPES.unauthorized, 'Authentication required');

export const addressRequiredProblem = (): HttpProblem =>
  new HttpProblem(400, PROBLEM_TYPES.addressRequired, 'Delivery address is required');

export const unavailableItemsProblem = (unavailableProductIds: string[]): HttpProblem =>
  new HttpProblem(400, PROBLEM_TYPES.unavailableItems, 'Some products are unavailable', {
    unavailableProductIds,
  });

// Schema-validation failures with a specific reason (a merged cart quantity
// outside 1..99, for example) answer with the echoed detail instead of the
// generic title.
export const validationProblem = (detail: string): HttpProblem =>
  new HttpProblem(400, PROBLEM_TYPES.validationError, 'Validation failed', { detail });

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

    // Whitelist (the deferred decision from the skeleton phase, applied now
    // that auth exists): the raw message is echoed only for Fastify's own
    // framework errors — schema validation errors carry error.validation,
    // parser errors carry FST_ERR_* codes. Anything else 4xx keeps a fixed
    // title so implementation details can never leak to clients.
    const errorCode = (error as { code?: string }).code ?? '';
    const isFrameworkValidation =
      Array.isArray((error as { validation?: unknown }).validation) ||
      errorCode.startsWith('FST_ERR');
    const message = isFrameworkValidation && error instanceof Error ? error.message : '';
    const title = message || 'Validation failed';
    request.log.warn({ err: error }, 'client error');
    void reply.code(status).send({
      status,
      type: PROBLEM_TYPES.validationError,
      title,
    });
  });
};
