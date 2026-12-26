-- =========================================================================
-- Schema PostgreSQL 16+ cho App Tài Chính Gia Đình & 2 Tiệm
-- Mô hình: Ledger + Allocation Projection (Sổ gốc tách Bảng phân bổ P&L)
-- =========================================================================

-- 0. Cấu hình hệ thống (Key-Value cho tham số app)
CREATE TABLE IF NOT EXISTS app_settings (
    key         VARCHAR(100) PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Người dùng (cố định 2 tài khoản: vợ và chồng)
CREATE TABLE IF NOT EXISTS users (
    id              SMALLSERIAL PRIMARY KEY,
    username        VARCHAR(50) UNIQUE NOT NULL,
    display_name    VARCHAR(50) NOT NULL,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL CHECK (role IN ('husband', 'wife')),
    default_entity  VARCHAR(20) NOT NULL DEFAULT 'family'
                    CHECK (default_entity IN ('shop1', 'shop2', 'family', 'shared')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Danh mục thông minh
CREATE TABLE IF NOT EXISTS categories (
    id                      SERIAL PRIMARY KEY,
    slug                    VARCHAR(50) UNIQUE,
    name                    VARCHAR(100) NOT NULL,
    icon                    VARCHAR(50) NOT NULL,
    type                    VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
    default_entity          VARCHAR(20) NOT NULL
                            CHECK (default_entity IN ('shop1', 'shop2', 'family', 'shared')),
    ask_shop_picker         BOOLEAN NOT NULL DEFAULT FALSE,
    default_amortize_months SMALLINT NOT NULL DEFAULT 1 CHECK (default_amortize_months >= 1),
    sort_order              SMALLINT NOT NULL DEFAULT 0,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE
);

-- 3. Quy tắc chia tỷ lệ cho giỏ 'shared' (Tầng 1 Tiệm 1 + Tầng 2 Gia đình)
CREATE TABLE IF NOT EXISTS allocation_rules (
    id              SERIAL PRIMARY KEY,
    category_id     INTEGER UNIQUE REFERENCES categories(id) ON DELETE CASCADE,
    shop1_pct       SMALLINT NOT NULL DEFAULT 0 CHECK (shop1_pct BETWEEN 0 AND 100),
    shop2_pct       SMALLINT NOT NULL DEFAULT 0 CHECK (shop2_pct BETWEEN 0 AND 100),
    family_pct      SMALLINT NOT NULL DEFAULT 0 CHECK (family_pct BETWEEN 0 AND 100),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_pct_sum_100 CHECK (shop1_pct + shop2_pct + family_pct = 100)
);

-- 4. Bảng giao dịch gốc (Source of Truth cho Cashflow)
CREATE TABLE IF NOT EXISTS transactions (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             SMALLINT NOT NULL REFERENCES users(id),
    txn_date            DATE NOT NULL DEFAULT CURRENT_DATE,
    type                VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
    entity              VARCHAR(20) NOT NULL
                        CHECK (entity IN ('shop1', 'shop2', 'family', 'shared')),
    category_id         INTEGER REFERENCES categories(id),
    amount              BIGINT NOT NULL CHECK (amount > 0),
    payment_method      VARCHAR(20) NOT NULL DEFAULT 'cash'
                        CHECK (payment_method IN ('cash', 'bank')),
    amortize_months     SMALLINT NOT NULL DEFAULT 1 CHECK (amortize_months BETWEEN 1 AND 24),
    service_breakdown   JSONB,
    note                TEXT,
    source              VARCHAR(20) NOT NULL DEFAULT 'web'
                        CHECK (source IN ('web', 'shift_close', 'recurring', 'babysitter', 'bot')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_txn_date_id_active
    ON transactions (txn_date DESC, id DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_txn_source_date_active
    ON transactions (source, txn_date DESC, id DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_txn_dup_check
    ON transactions (amount, category_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_txn_category_id
    ON transactions (category_id);

CREATE INDEX IF NOT EXISTS idx_txn_user_id
    ON transactions (user_id);

-- 5. Bảng phân bổ P&L (Tự động sinh ra khi tạo/sửa giao dịch)
CREATE TABLE IF NOT EXISTS transaction_allocations (
    id                  BIGSERIAL PRIMARY KEY,
    transaction_id      BIGINT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    target_month        DATE NOT NULL,
    entity              VARCHAR(20) NOT NULL CHECK (entity IN ('shop1', 'shop2', 'family')),
    allocated_amount    BIGINT NOT NULL CHECK (allocated_amount > 0),
    pct_applied         SMALLINT NOT NULL CHECK (pct_applied BETWEEN 1 AND 100),
    CONSTRAINT chk_first_day_of_month CHECK (EXTRACT(DAY FROM target_month) = 1),
    CONSTRAINT uq_alloc_txn_month_entity UNIQUE (transaction_id, target_month, entity)
);

CREATE INDEX IF NOT EXISTS idx_alloc_month_entity
    ON transaction_allocations (target_month, entity);

-- 6. Mẫu giao dịch định kỳ
CREATE TABLE IF NOT EXISTS recurring_rules (
    id                  SERIAL PRIMARY KEY,
    name                VARCHAR(100) NOT NULL,
    type                VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
    entity              VARCHAR(20) NOT NULL
                        CHECK (entity IN ('shop1', 'shop2', 'family', 'shared')),
    category_id         INTEGER NOT NULL REFERENCES categories(id),
    amount              BIGINT NOT NULL CHECK (amount > 0),
    payment_method      VARCHAR(20) NOT NULL DEFAULT 'bank'
                        CHECK (payment_method IN ('cash', 'bank')),
    interval_months     SMALLINT NOT NULL DEFAULT 1 CHECK (interval_months >= 1),
    amortize_months     SMALLINT NOT NULL DEFAULT 1 CHECK (amortize_months >= 1),
    day_of_month        SMALLINT NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
    next_due_date       DATE NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_recurring_category_id
    ON recurring_rules (category_id);

CREATE INDEX IF NOT EXISTS idx_recurring_active_due
    ON recurring_rules (next_due_date, id) WHERE is_active = TRUE;

-- 7. Chấm công bác đón & trông con buổi tối (legacy)
CREATE TABLE IF NOT EXISTS babysitter_logs (
    id                      SERIAL PRIMARY KEY,
    log_date                DATE UNIQUE NOT NULL DEFAULT CURRENT_DATE,
    base_fee                BIGINT NOT NULL DEFAULT 0,
    meal_fee                BIGINT NOT NULL DEFAULT 0,
    note                    VARCHAR(200),
    is_settled              BOOLEAN NOT NULL DEFAULT FALSE,
    settled_transaction_id  BIGINT REFERENCES transactions(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_babysitter_settled_txn_id
    ON babysitter_logs (settled_transaction_id);

-- 8. Bảo mật Row Level Security (khóa Supabase Data API cho anon/authenticated; app Next.js chạy qua role postgres)
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE allocation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE babysitter_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
        REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
        REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated;
    END IF;
END $$;
