import fs from "node:fs";
import path from "node:path";
import { loadLocalEnv } from "./env";

async function main() {
  loadLocalEnv();
  const { pool } = await import("./index");
  const schemaPath = path.resolve(process.cwd(), "sql", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");

  await pool.query(sql);
  console.log("Database schema initialized successfully.");
  await pool.end();
}

main().catch((err) => {
  console.error("Failed to initialize schema:", err);
  process.exit(1);
});
