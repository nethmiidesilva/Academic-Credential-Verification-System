-- ============================================================
-- VERITAS SYSTEM — Security Enhancements Schema
-- Adds: nonce table, revocation table, VC audit log, VC credentials table
-- ============================================================

-- ── vc_schema namespace ───────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS vc_schema;

-- ── verifiable_credentials ────────────────────────────────────
CREATE TABLE IF NOT EXISTS vc_schema.verifiable_credentials (
  id          UUID        PRIMARY KEY,
  student_id  TEXT        NOT NULL,
  vc_type     TEXT        NOT NULL,
  signed_vc   JSONB       NOT NULL,
  issued_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vc_student ON vc_schema.verifiable_credentials(student_id);

-- ── used_nonces (Replay Attack Protection) ────────────────────
-- Nonces are cleaned up after 10 minutes (timestamp window)
CREATE TABLE IF NOT EXISTS vc_schema.used_nonces (
  nonce    TEXT        PRIMARY KEY,
  used_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_nonces_used_at ON vc_schema.used_nonces(used_at);

-- ── revoked_credentials ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS vc_schema.revoked_credentials (
  vc_id       TEXT        PRIMARY KEY,
  revoked_by  TEXT        NOT NULL,
  reason      TEXT,
  revoked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── vc_audit_logs ─────────────────────────────────────────────
-- Immutable — never update or delete rows
CREATE TABLE IF NOT EXISTS vc_schema.vc_audit_logs (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  action     TEXT        NOT NULL,  -- 'ISSUE', 'VERIFY', 'REVOKE', 'LOGIN_ATTEMPT', 'AUTH_FAILURE', 'BATCH_ISSUE'
  actor      TEXT        NOT NULL,  -- role or service identifier
  target     TEXT,                  -- VC ID, student ID, etc.
  details    JSONB,
  timestamp  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_action    ON vc_schema.vc_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_actor     ON vc_schema.vc_audit_logs(actor);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON vc_schema.vc_audit_logs(timestamp DESC);
