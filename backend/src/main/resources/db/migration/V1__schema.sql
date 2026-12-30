-- =====================================================================
-- V1：SaaS 基座表结构 + 行级安全（RLS）
-- 迁移以 saas_owner 身份执行；应用以 saas_app 身份连接（无 BYPASSRLS、非表属主）。
--
-- 不变量（详见 docs/invariants.md）：
--   * 每张租户业务表必须带 tenant_id，且启用 + FORCE RLS
--   * 策略：tenant_id = current_setting('app.tenant_id')；缺省（空/NULL）时一行都看不到、一行都写不进
--   * 唯一键一律带 tenant_id 前缀（UNIQUE (tenant_id, email) 等）
--   * 跨表引用使用 (tenant_id, xxx_id) 组合外键，数据库层面禁止引用别家租户的行
--   * tenants 是全局目录表（RLS 不适用），saas_app 只有 SELECT 权限
-- =====================================================================

CREATE TABLE tenants (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug          TEXT        NOT NULL UNIQUE,
    name          TEXT        NOT NULL,
    plan          TEXT        NOT NULL,
    max_members   INTEGER     NOT NULL CHECK (max_members > 0),
    max_bookings  INTEGER     NOT NULL CHECK (max_bookings > 0),
    brand_config  JSONB       NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id     BIGINT      NOT NULL REFERENCES tenants (id),
    name          TEXT        NOT NULL,
    email         TEXT        NOT NULL,
    phone         TEXT,
    password_hash TEXT        NOT NULL,
    role          TEXT        NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT users_tenant_email_key UNIQUE (tenant_id, email),
    CONSTRAINT users_tenant_phone_key UNIQUE (tenant_id, phone),
    CONSTRAINT users_tenant_id_key    UNIQUE (tenant_id, id)
);

CREATE TABLE bookings (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id     BIGINT      NOT NULL REFERENCES tenants (id),
    title         TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
    note          TEXT        CHECK (note IS NULL OR char_length(note) <= 200),
    owner_user_id BIGINT      NOT NULL,
    status        TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'done', 'cancelled')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- 组合外键：预约只能引用【同一租户】的用户
    CONSTRAINT bookings_owner_same_tenant_fk
        FOREIGN KEY (tenant_id, owner_user_id) REFERENCES users (tenant_id, id)
);

CREATE TABLE tenant_pages (
    tenant_id  BIGINT      NOT NULL REFERENCES tenants (id),
    page_key   TEXT        NOT NULL CHECK (page_key ~ '^[a-z0-9_-]{1,32}$'),
    schema     JSONB       NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, page_key)
);

CREATE INDEX users_tenant_idx    ON users (tenant_id);
CREATE INDEX bookings_tenant_idx ON bookings (tenant_id, id DESC);

-- ---------------------------------------------------------------------
-- RLS：租户业务表
-- ---------------------------------------------------------------------
ALTER TABLE users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE users        FORCE  ROW LEVEL SECURITY;
ALTER TABLE bookings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings     FORCE  ROW LEVEL SECURITY;
ALTER TABLE tenant_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_pages FORCE  ROW LEVEL SECURITY;

CREATE POLICY users_tenant_isolation ON users
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint);

CREATE POLICY bookings_tenant_isolation ON bookings
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint);

CREATE POLICY tenant_pages_tenant_isolation ON tenant_pages
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint);

-- ---------------------------------------------------------------------
-- 权限：应用角色最小权限
-- ---------------------------------------------------------------------
GRANT SELECT ON tenants TO saas_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON users, bookings, tenant_pages TO saas_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO saas_app;
