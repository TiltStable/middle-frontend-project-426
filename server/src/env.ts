import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Loads .env from the working directory when it exists (repo root via npm
// start, /app in the image). In the image the variables come from the
// platform instead, so a missing file is fine. Real environment variables
// keep precedence: loadEnvFile does not override keys that are already set
// in process.env. Note: Node's parser silently skips malformed lines (e.g.
// a colon-style "KEY: value"), so a typo in .env means the variable is
// simply absent downstream.
export function loadEnv(): void {
  const envPath = join(process.cwd(), '.env');
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

export function readPort(defaultPort: number): number {
  const raw = process.env.PORT;

  if (raw === undefined || raw === '') {
    return defaultPort;
  }

  // parseInt silently coerces "8080abc" and "8080.5" into 8080: validate the
  // raw string first so garbage fails loudly instead of picking a nearby port.
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`PORT must be an integer between 1 and 65535, got: ${raw}`);
  }

  const port = Number.parseInt(raw, 10);

  if (port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got: ${raw}`);
  }

  return port;
}

// Fail loud: a missing or malformed DATABASE_URL must stop the startup
// instead of degrading into confusing runtime errors later.
export function readDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;

  if (value === undefined || value === '') {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }

  if (!value.startsWith('postgres://') && !value.startsWith('postgresql://')) {
    throw new Error('DATABASE_URL must be a postgres:// or postgresql:// connection string');
  }

  return value;
}

// Session lifetime in days; the deployment tunes it through the environment.
// Malformed values fail loudly instead of silently shortening or extending
// every session.
export function readSessionTtlDays(defaultDays = 7): number {
  const raw = process.env.SESSION_TTL_DAYS;

  if (raw === undefined || raw === '') {
    return defaultDays;
  }

  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`SESSION_TTL_DAYS must be a positive integer, got: ${raw}`);
  }

  const days = Number.parseInt(raw, 10);

  if (days < 1 || days > 365) {
    throw new Error(`SESSION_TTL_DAYS must be between 1 and 365, got: ${raw}`);
  }

  return days;
}
