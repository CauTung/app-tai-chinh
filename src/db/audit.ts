import { Client } from "pg";
import { loadLocalEnv } from "./env";

interface CliOptions {
  useProd: boolean;
  json: boolean;
  limit: number;
}

function parseArgs(argv: string[]): CliOptions {
  let useProd = false;
  let json = false;
  let limit = 15;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--prod") {
      useProd = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--limit" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 100) {
        limit = parsed;
      }
      i++;
    }
  }

  return { useProd, json, limit };
}

function resolveConnectionString(useProd: boolean): { url: string; source: string } {
  if (useProd) {
    if (process.env.DATABASE_URL_READONLY) {
      return { url: process.env.DATABASE_URL_READONLY, source: "DATABASE_URL_READONLY" };
    }
    if (process.env.PROD_DATABASE_URL) {
      return { url: process.env.PROD_DATABASE_URL, source: "PROD_DATABASE_URL" };
    }
    throw new Error(
      "Thiếu PROD_DATABASE_URL (hoặc DATABASE_URL_READONLY) trong .env.local hoặc biến môi trường.\n" +
        "Hãy thêm 1 dòng vào .env.local (đã gitignore):\n" +
        '  PROD_DATABASE_URL="postgresql://..."'
    );
  }

  if (process.env.DATABASE_URL_READONLY && !process.env.DATABASE_URL) {
    return { url: process.env.DATABASE_URL_READONLY, source: "DATABASE_URL_READONLY" };
  }
  if (process.env.DATABASE_URL) {
    return { url: process.env.DATABASE_URL, source: "DATABASE_URL" };
  }

  throw new Error("Thiếu DATABASE_URL trong .env.local hoặc biến môi trường.");
}

function sanitizeConnectionInfo(connectionString: string, source: string) {
  try {
    const parsed = new URL(connectionString);
    const port = parsed.port || "5432";
    const isSupabasePooler = parsed.hostname.includes("pooler.supabase.com");
    const poolerMode = isSupabasePooler
      ? port === "6543"
        ? "transaction-pooler (6543)"
        : port === "5432"
          ? "session-pooler (5432)"
          : `custom-port (${port})`
      : "direct-or-custom";

    return {
      env_source: source,
      host: parsed.hostname,
      port,
      database: parsed.pathname.replace(/^\//, ""),
      pooler_mode: poolerMode,
      query_params: Array.from(parsed.searchParams.keys()),
    };
  } catch {
    return {
      env_source: source,
      host: "(invalid-url)",
      port: "",
      database: "",
      pooler_mode: "unknown",
      query_params: [] as string[],
    };
  }
}

const EXPECTED_INDEXES = [
  "idx_txn_date_id_active",
  "idx_txn_source_date_active",
  "idx_txn_dup_check",
  "idx_txn_category_id",
  "idx_txn_user_id",
  "idx_alloc_month_entity",
  "idx_recurring_category_id",
  "idx_recurring_active_due",
  "idx_babysitter_settled_txn_id",
];

const EXPECTED_CONSTRAINTS = [
  "chk_pct_sum_100",
  "chk_first_day_of_month",
  "uq_alloc_txn_month_entity",
];

async function main() {
  loadLocalEnv();
  const opts = parseArgs(process.argv.slice(2));
  const { url: connectionString, source } = resolveConnectionString(opts.useProd);
  const connection = sanitizeConnectionInfo(connectionString, source);

  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 15000,
    statement_timeout: 15000,
  });

  try {
    await client.connect();
    await client.query("BEGIN TRANSACTION READ ONLY");

    const q = async <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => {
      const res = await client.query<T>(sql, params);
      return res.rows;
    };

    const [meta] = await q<{
      version: string;
      database: string;
      timezone: string;
      db_now: string;
    }>(
      `SELECT version(), current_database() AS database, current_setting('TimeZone') AS timezone, NOW()::text AS db_now`
    );

    const [counts] = await q<Record<string, number>>(
      `SELECT
         (SELECT COUNT(*)::int FROM app_settings) AS app_settings,
         (SELECT COUNT(*)::int FROM users) AS users,
         (SELECT COUNT(*)::int FROM categories) AS categories,
         (SELECT COUNT(*)::int FROM allocation_rules) AS allocation_rules,
         (SELECT COUNT(*)::int FROM transactions WHERE deleted_at IS NULL) AS transactions_active,
         (SELECT COUNT(*)::int FROM transactions WHERE deleted_at IS NOT NULL) AS transactions_deleted,
         (SELECT COUNT(*)::int FROM transaction_allocations) AS transaction_allocations,
         (SELECT COUNT(*)::int FROM recurring_rules) AS recurring_rules,
         (SELECT COUNT(*)::int FROM babysitter_logs) AS babysitter_logs`
    );

    const indexRows = await q<{ tablename: string; indexname: string }>(
      `SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname`
    );
    const existingIndexes = new Set(indexRows.map((r) => r.indexname));
    const missingIndexes = EXPECTED_INDEXES.filter((name) => !existingIndexes.has(name));

    const constraintRows = await q<{ table_name: string; conname: string }>(
      `SELECT conrelid::regclass::text AS table_name, conname
       FROM pg_constraint
       WHERE connamespace = 'public'::regnamespace`
    );
    const existingConstraints = new Set(constraintRows.map((r) => r.conname));
    const missingConstraints = EXPECTED_CONSTRAINTS.filter(
      (name) => !existingConstraints.has(name)
    );

    const rlsSecurityRows = await q<{
      table_name: string;
      rls_enabled: boolean;
      anon_select: boolean;
      anon_insert: boolean;
      auth_select: boolean;
    }>(
      `SELECT c.relname AS table_name,
              c.relrowsecurity AS rls_enabled,
              CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                THEN has_table_privilege('anon', c.oid, 'SELECT') ELSE FALSE END AS anon_select,
              CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                THEN has_table_privilege('anon', c.oid, 'INSERT') ELSE FALSE END AS anon_insert,
              CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
                THEN has_table_privilege('authenticated', c.oid, 'SELECT') ELSE FALSE END AS auth_select
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r'
       ORDER BY c.relname`
    );
    const tablesWithoutRls = rlsSecurityRows
      .filter((r) => !r.rls_enabled)
      .map((r) => r.table_name);
    const exposedPublicTables = rlsSecurityRows
      .filter((r) => r.anon_select || r.anon_insert || r.auth_select)
      .map((r) => r.table_name);

    const usersSummary = await q<{
      id: number;
      username: string;
      display_name: string;
      role: string;
      default_entity: string;
      valid_bcrypt: boolean;
    }>(
      `SELECT id, username, display_name, role, default_entity,
              (password_hash ~ '^\\$2[aby]\\$\\d{2}\\$' AND length(password_hash) = 60) AS valid_bcrypt
       FROM users ORDER BY id`
    );

    const settingsRows = await q<{ key: string; value: string }>(
      `SELECT key, value FROM app_settings ORDER BY key`
    );

    const categoryRows = await q<{
      id: number;
      slug: string | null;
      name: string;
      type: string;
      default_entity: string;
      default_amortize_months: number;
      is_active: boolean;
      shop1_pct: number | null;
      shop2_pct: number | null;
      family_pct: number | null;
      active_txn_count: number;
    }>(
      `SELECT c.id, c.slug, c.name, c.type, c.default_entity, c.default_amortize_months, c.is_active,
              ar.shop1_pct, ar.shop2_pct, ar.family_pct,
              COUNT(t.id) FILTER (WHERE t.deleted_at IS NULL)::int AS active_txn_count
       FROM categories c
       LEFT JOIN allocation_rules ar ON ar.category_id = c.id
       LEFT JOIN transactions t ON t.category_id = c.id
       GROUP BY c.id, ar.shop1_pct, ar.shop2_pct, ar.family_pct
       ORDER BY c.sort_order, c.id`
    );

    const recurringRows = await q<{
      id: number;
      name: string;
      type: string;
      entity: string;
      cat_name: string | null;
      cat_type: string | null;
      cat_active: boolean | null;
      amount: string;
      interval_months: number;
      amortize_months: number;
      day_of_month: number;
      next_due_date: string;
      is_active: boolean;
      has_alloc_rule: boolean;
    }>(
      `SELECT r.id, r.name, r.type, r.entity, c.name AS cat_name, c.type AS cat_type,
              c.is_active AS cat_active, r.amount::text, r.interval_months, r.amortize_months,
              r.day_of_month, r.next_due_date::text, r.is_active,
              (ar.id IS NOT NULL) AS has_alloc_rule
       FROM recurring_rules r
       LEFT JOIN categories c ON c.id = r.category_id
       LEFT JOIN allocation_rules ar ON ar.category_id = r.category_id
       ORDER BY r.is_active DESC, r.next_due_date, r.id`
    );

    const monthlySummary = await q<{
      ym: string;
      type: string;
      cnt: number;
      total: string;
    }>(
      `SELECT to_char(txn_date, 'YYYY-MM') AS ym, type, COUNT(*)::int AS cnt, SUM(amount)::text AS total
       FROM transactions
       WHERE deleted_at IS NULL
       GROUP BY 1, 2
       ORDER BY 1 DESC, 2`
    );

    const sourceSummary = await q<{
      source: string;
      entity: string;
      type: string;
      cnt: number;
      total: string;
    }>(
      `SELECT source, entity, type, COUNT(*)::int AS cnt, SUM(amount)::text AS total
       FROM transactions
       WHERE deleted_at IS NULL
       GROUP BY 1, 2, 3
       ORDER BY 1, 2, 3`
    );

    // Integrity invariants
    const zeroDriftMismatches = await q<{
      id: number;
      txn_date: string;
      type: string;
      entity: string;
      amount: string;
      alloc_sum: string;
      alloc_rows: number;
    }>(
      `SELECT t.id, t.txn_date::text, t.type, t.entity, t.amount::text,
              COALESCE(SUM(a.allocated_amount), 0)::text AS alloc_sum,
              COUNT(a.id)::int AS alloc_rows
       FROM transactions t
       LEFT JOIN transaction_allocations a ON a.transaction_id = t.id
       WHERE t.deleted_at IS NULL AND t.type IN ('income', 'expense')
       GROUP BY t.id
       HAVING COALESCE(SUM(a.allocated_amount), 0) <> t.amount
       LIMIT 25`
    );

    const transfersWithAllocs = await q<{ id: number; txn_date: string; alloc_rows: number }>(
      `SELECT t.id, t.txn_date::text, COUNT(a.id)::int AS alloc_rows
       FROM transactions t
       INNER JOIN transaction_allocations a ON a.transaction_id = t.id
       WHERE t.type = 'transfer'
       GROUP BY t.id
       LIMIT 25`
    );

    const duplicateAllocs = await q<{
      transaction_id: number;
      target_month: string;
      entity: string;
      cnt: number;
    }>(
      `SELECT transaction_id, target_month::text, entity, COUNT(*)::int AS cnt
       FROM transaction_allocations
       GROUP BY 1, 2, 3
       HAVING COUNT(*) > 1
       LIMIT 25`
    );

    const categoryTypeMismatches = await q<{
      id: number;
      txn_date: string;
      txn_type: string;
      category_id: number | null;
      cat_type: string | null;
      cat_name: string | null;
    }>(
      `SELECT t.id, t.txn_date::text, t.type AS txn_type, t.category_id, c.type AS cat_type, c.name AS cat_name
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.deleted_at IS NULL AND t.type IN ('income', 'expense')
         AND (t.category_id IS NULL OR c.type IS DISTINCT FROM t.type)
       LIMIT 25`
    );

    const sharedMissingRule = await q<{ id: number; slug: string | null; name: string }>(
      `SELECT c.id, c.slug, c.name
       FROM categories c
       LEFT JOIN allocation_rules ar ON ar.category_id = c.id
       WHERE c.default_entity = 'shared' AND ar.id IS NULL`
    );

    const invalidRuleSum = await q<{
      category_id: number;
      shop1_pct: number;
      shop2_pct: number;
      family_pct: number;
    }>(
      `SELECT category_id, shop1_pct, shop2_pct, family_pct
       FROM allocation_rules
       WHERE shop1_pct + shop2_pct + family_pct <> 100`
    );

    const [deletedTxnAllocs] = await q<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM transaction_allocations a
       INNER JOIN transactions t ON t.id = a.transaction_id
       WHERE t.deleted_at IS NOT NULL`
    );

    // Anomalies
    const suspiciousTransactions = await q<{
      id: number;
      txn_date: string;
      type: string;
      entity: string;
      cat_name: string | null;
      amount: string;
      source: string;
      note: string | null;
    }>(
      `SELECT t.id, t.txn_date::text, t.type, t.entity, c.name AS cat_name, t.amount::text, t.source, t.note
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.deleted_at IS NULL
         AND (t.amount < 1000 OR t.amount > 100000000 OR t.txn_date > CURRENT_DATE + INTERVAL '2 days')
       ORDER BY t.txn_date DESC, t.id DESC
       LIMIT 25`
    );

    const potentialDuplicates = await q<{
      txn_date: string;
      type: string;
      entity: string;
      cat_name: string | null;
      amount: string;
      payment_method: string;
      source: string;
      cnt: number;
      ids: number[];
    }>(
      `SELECT t.txn_date::text, t.type, t.entity, c.name AS cat_name, t.amount::text,
              t.payment_method, t.source, COUNT(*)::int AS cnt, array_agg(t.id ORDER BY t.id) AS ids
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.deleted_at IS NULL
       GROUP BY 1, 2, 3, 4, 5, 6, 7
       HAVING COUNT(*) > 1
       ORDER BY t.txn_date DESC
       LIMIT 25`
    );

    const [breakdownStats] = await q<{
      with_breakdown: number;
      multi_month_amortize: number;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE service_breakdown IS NOT NULL)::int AS with_breakdown,
         COUNT(*) FILTER (WHERE amortize_months > 1)::int AS multi_month_amortize
       FROM transactions
       WHERE deleted_at IS NULL`
    );

    const recentTransactions = await q<{
      id: number;
      txn_date: string;
      type: string;
      entity: string;
      cat_name: string | null;
      amount: string;
      payment_method: string;
      amortize_months: number;
      source: string;
      created_by: string | null;
      note: string | null;
      deleted_at: string | null;
    }>(
      `SELECT t.id, t.txn_date::text, t.type, t.entity, c.name AS cat_name, t.amount::text,
              t.payment_method, t.amortize_months, t.source, u.display_name AS created_by,
              t.note, t.deleted_at::text
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN users u ON u.id = t.user_id
       ORDER BY t.id DESC
       LIMIT $1`,
      [opts.limit]
    );

    const tableSizes = await q<{
      table_name: string;
      live_rows: number;
      dead_rows: number;
      total_size: string;
    }>(
      `SELECT relname AS table_name,
              n_live_tup::int AS live_rows,
              n_dead_tup::int AS dead_rows,
              pg_size_pretty(pg_total_relation_size(relid)) AS total_size
       FROM pg_stat_user_tables
       ORDER BY pg_total_relation_size(relid) DESC`
    );

    await client.query("ROLLBACK");

    const report = {
      audited_at: new Date().toISOString(),
      connection,
      meta,
      counts,
      schema: {
        missing_indexes: missingIndexes,
        missing_constraints: missingConstraints,
        tables_without_rls: tablesWithoutRls,
        exposed_public_tables: exposedPublicTables,
        total_indexes: indexRows.length,
      },
      invariants: {
        zero_drift_mismatches: zeroDriftMismatches,
        transfers_with_allocations: transfersWithAllocs,
        duplicate_allocations: duplicateAllocs,
        category_type_mismatches: categoryTypeMismatches,
        shared_categories_missing_rule: sharedMissingRule,
        invalid_allocation_rule_sum: invalidRuleSum,
        soft_deleted_txn_allocation_rows: deletedTxnAllocs?.cnt ?? 0,
        all_users_valid_bcrypt: usersSummary.every((u) => u.valid_bcrypt),
      },
      anomalies: {
        suspicious_transactions: suspiciousTransactions,
        potential_duplicates: potentialDuplicates,
        breakdown_and_amortize: breakdownStats,
      },
      users: usersSummary,
      app_settings: settingsRows,
      categories: categoryRows,
      recurring_rules: recurringRows,
      monthly_summary: monthlySummary,
      source_summary: sourceSummary,
      recent_transactions: recentTransactions,
      table_sizes: tableSizes,
    };

    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    const issueCount =
      missingIndexes.length +
      missingConstraints.length +
      tablesWithoutRls.length +
      exposedPublicTables.length +
      zeroDriftMismatches.length +
      transfersWithAllocs.length +
      duplicateAllocs.length +
      categoryTypeMismatches.length +
      sharedMissingRule.length +
      invalidRuleSum.length +
      (report.invariants.all_users_valid_bcrypt ? 0 : 1);

    console.log("========================================");
    console.log("  APP TAI CHINH - READ-ONLY DB AUDIT");
    console.log("========================================");
    console.log(
      `Target   : ${connection.host}:${connection.port}/${connection.database} (${connection.env_source}, ${connection.pooler_mode})`
    );
    console.log(`PG Meta  : ${meta?.version?.split(",")[0] ?? "unknown"} | TZ=${meta?.timezone}`);
    console.log(`Health   : ${issueCount === 0 ? "PASS (0 structural/invariant issues)" : `WARN (${issueCount} issues found)`}`);
    console.log("");
    console.log("--- Row Counts ---");
    console.table([counts]);

    console.log("--- Schema & Invariants ---");
    console.log(`Missing indexes              : ${missingIndexes.length ? missingIndexes.join(", ") : "NONE"}`);
    console.log(`Missing constraints          : ${missingConstraints.length ? missingConstraints.join(", ") : "NONE"}`);
    console.log(`Tables without RLS           : ${tablesWithoutRls.length ? tablesWithoutRls.join(", ") : "NONE"}`);
    console.log(`Exposed to anon/auth roles   : ${exposedPublicTables.length ? exposedPublicTables.join(", ") : "NONE"}`);
    console.log(`Zero-drift alloc mismatches  : ${zeroDriftMismatches.length}`);
    console.log(`Transfers with allocations   : ${transfersWithAllocs.length}`);
    console.log(`Duplicate alloc rows         : ${duplicateAllocs.length}`);
    console.log(`Category/type mismatches     : ${categoryTypeMismatches.length}`);
    console.log(`Shared cats missing rule     : ${sharedMissingRule.length}`);
    console.log(`Invalid rule pct sum (!=100) : ${invalidRuleSum.length}`);
    console.log(`Soft-deleted txn alloc rows  : ${deletedTxnAllocs?.cnt ?? 0}`);
    console.log(`All users valid bcrypt       : ${report.invariants.all_users_valid_bcrypt}`);

    if (zeroDriftMismatches.length) {
      console.log("\n[!] Zero-drift mismatches:");
      console.table(zeroDriftMismatches);
    }
    if (categoryTypeMismatches.length) {
      console.log("\n[!] Category/type mismatches:");
      console.table(categoryTypeMismatches);
    }

    console.log("\n--- Monthly Summary ---");
    if (monthlySummary.length) console.table(monthlySummary);
    else console.log("(no active transactions)");

    console.log("--- Recurring Rules ---");
    if (recurringRows.length) console.table(recurringRows);
    else console.log("(none)");

    console.log("--- Anomalies ---");
    console.log(
      `With service_breakdown: ${breakdownStats?.with_breakdown ?? 0} | Amortize > 1m: ${breakdownStats?.multi_month_amortize ?? 0}`
    );
    console.log(`Suspicious txns (<1k, >100M, future): ${suspiciousTransactions.length}`);
    if (suspiciousTransactions.length) console.table(suspiciousTransactions);
    console.log(`Potential duplicate groups          : ${potentialDuplicates.length}`);
    if (potentialDuplicates.length) console.table(potentialDuplicates);

    console.log(`\n--- Recent ${recentTransactions.length} Transactions ---`);
    if (recentTransactions.length) console.table(recentTransactions);
    else console.log("(none)");

    console.log("--- Table Sizes ---");
    console.table(tableSizes);
  } finally {
    await client.end().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error("DB audit failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
