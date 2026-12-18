import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  pgPool: Pool | undefined;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL environment variable");
  }
  const isServerless = Boolean(process.env.VERCEL);
  const pool = new Pool({
    connectionString,
    max: isServerless ? 2 : 10,
    idleTimeoutMillis: isServerless ? 3000 : 30000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: isServerless,
  });

  // Prevent unhandled 'error' events from idle clients (e.g. Supabase pooler reset)
  // from crashing the Node.js serverless worker.
  pool.on("error", (err) => {
    console.error("PostgreSQL pool idle client error:", err);
  });

  return pool;
}

export const pool = globalForDb.pgPool ?? createPool();
globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema });
