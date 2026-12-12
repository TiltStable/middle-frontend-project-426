import pg from 'pg';

// Postgres SQLSTATE 3D000: invalid_catalog_name — the database does not
// exist. 42P04: duplicate_database — someone created it concurrently.
export const DATABASE_MISSING = '3D000';
export const DATABASE_DUPLICATE = '42P04';

// Same instance, standard "postgres" maintenance database: every Postgres
// cluster has it, and the instance user is allowed to connect there.
export function fallbackUrlOf(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.pathname = '/postgres';
  return url.toString();
}

// pg-connection-string decodes the database name with decodeURI (NOT
// decodeURIComponent); keep the same decoding so the database we create is
// exactly the one the application pool connects to.
function databaseNameOf(databaseUrl: string): string {
  return decodeURI(new URL(databaseUrl).pathname.replace(/^\//, ''));
}

// The application owns its database lifecycle at startup: when the target
// database is absent (a fresh managed instance), it is created from the
// same instance over the maintenance connection. This keeps the deploy
// self-sufficient on hosts where only the internal network reaches the
// instance. A missing-database error surfaces as SQLSTATE 3D000 on
// client.connect(); a concurrent creation (42P04) counts as success.
export async function ensureDatabase(databaseUrl: string): Promise<void> {
  const databaseName = databaseNameOf(databaseUrl);
  if (!databaseName) {
    throw new Error(`[db] DATABASE_URL has no database name in its path: ${databaseUrl}`);
  }
  // Loud guard instead of SQL-level escaping: CREATE DATABASE takes an
  // identifier, and the value comes from the operator-controlled
  // DATABASE_URL, so anything outside the plain charset is a config typo.
  if (!/^[A-Za-z0-9_$]+$/.test(databaseName)) {
    throw new Error(
      `[db] database name "${databaseName}" contains characters outside [A-Za-z0-9_$]; fix DATABASE_URL`,
    );
  }

  try {
    const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 15000 });
    await client.connect();
    await client.end();
    console.log(`[db] database ${databaseName} exists`);
    return;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== DATABASE_MISSING) {
      // Connection failures (ECONNREFUSED, timeouts, bad credentials) must
      // not trigger creation: retrying CREATE with the same credentials
      // could not succeed anyway.
      throw new Error(`[db] existence probe for "${databaseName}" failed`, { cause: error });
    }
  }

  console.log(`[db] database ${databaseName} is missing, creating it`);

  const creator = new pg.Client({
    connectionString: fallbackUrlOf(databaseUrl),
    connectionTimeoutMillis: 15000,
  });
  try {
    await creator.connect();
  } catch (error) {
    throw new Error('[db] maintenance connection to the instance failed', { cause: error });
  }
  try {
    await creator.query(`CREATE DATABASE "${databaseName}"`);
    console.log(`[db] database ${databaseName} created`);
  } catch (error) {
    if ((error as { code?: string }).code === DATABASE_DUPLICATE) {
      console.log(`[db] database ${databaseName} was created concurrently`);
    } else {
      throw new Error(`[db] CREATE DATABASE "${databaseName}" failed`, { cause: error });
    }
  } finally {
    // Client.end() waits for the socket 'end' event and has no timeout of
    // its own; accepted residual risk, documented here on purpose.
    await creator.end();
  }
}
