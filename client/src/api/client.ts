import type { ChangeEvent } from 'react';

// Thin typed wrapper over fetch: same-origin relative /api paths (the server
// serves both the SPA and the API on one origin) and one error shape derived
// from the contract's problem envelope.
export interface ProblemBody {
  status: number;
  type: string;
  title: string;
  detail?: string;
  unavailableProductIds?: string[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemBody;

  constructor(status: number, problem: ProblemBody) {
    super(problem.title);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  // JSON bodies must say so: without the header Fastify skips its JSON
  // parser, the route schema sees an unparsed body and rejects it.
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (init.body !== undefined && headers['Content-Type'] === undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch (error) {
    // A network-level failure (server down, offline) must not surface as a
    // raw TypeError in the UI; the cause chain stays available for debugging.
    throw new Error('Не удалось связаться с сервером. Проверьте соединение и попробуйте снова.', {
      cause: error,
    });
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ProblemBody | null;
    if (body !== null && typeof body.title === 'string') {
      throw new ApiError(response.status, body);
    }
    throw new Error(`Запрос завершился с кодом ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  // A proxy or CDN answering HTML on a success status would otherwise
  // surface as a raw SyntaxError from deep inside the app.
  try {
    return (await response.json()) as T;
  } catch (error) {
    throw new Error('Сервер вернул ответ в неожиданном формате.', { cause: error });
  }
}

// React event handlers null event.currentTarget after the handler returns:
// the value is captured synchronously on every keystroke.
export const inputValue = (event: ChangeEvent<HTMLInputElement>): string =>
  event.currentTarget.value;
