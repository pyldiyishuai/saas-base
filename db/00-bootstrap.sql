-- 由 postgres 超级用户执行（幂等）：创建两个角色、两个数据库，并授予最小权限
--   saas_owner : 表/迁移属主，只给 Flyway 迁移用（不是 superuser，也不 BYPASSRLS）
--   saas_app   : 应用运行账号，NOBYPASSRLS；受 RLS 约束，权限只有业务表 DML + tenants 只读
-- 这是"应用账号不能绕过 RLS"的关键：FORCE ROW LEVEL SECURITY + 非属主 + 无 BYPASSRLS

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saas_owner') THEN
    CREATE ROLE saas_owner LOGIN PASSWORD 'saas_owner_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saas_app') THEN
    CREATE ROLE saas_app LOGIN PASSWORD 'saas_app_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

-- 每次执行都强制账号属性正确（防止有人手动把 app 账号改成 BYPASSRLS）
ALTER ROLE saas_app  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS LOGIN PASSWORD 'saas_app_dev_password';
ALTER ROLE saas_owner NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS LOGIN PASSWORD 'saas_owner_dev_password';

SELECT 'CREATE DATABASE saas_base OWNER saas_owner ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'saas_base')\gexec

SELECT 'CREATE DATABASE saas_base_test OWNER saas_owner ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'saas_base_test')\gexec

GRANT CONNECT ON DATABASE saas_base TO saas_app;
GRANT CONNECT ON DATABASE saas_base_test TO saas_app;

\c saas_base
GRANT USAGE ON SCHEMA public TO saas_app;

\c saas_base_test
GRANT USAGE ON SCHEMA public TO saas_app;
