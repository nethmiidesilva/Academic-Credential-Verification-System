import { Client } from 'pg';

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'veritas_user',
  password: process.env.DB_PASSWORD || 'veritas_pass',
  database: process.env.DB_NAME || 'veritas_results',
  port: 5432,
};

export type AuditAction =
  | 'ISSUE'
  | 'BATCH_ISSUE'
  | 'VERIFY'
  | 'REVOKE'
  | 'LOGIN_ATTEMPT'
  | 'AUTH_FAILURE';

export class AuditRepository {
  /**
   * Logs a security-relevant event to the vc_audit_logs table.
   *
   * @param action  - Type of event (e.g. 'ISSUE', 'REVOKE')
   * @param actor   - Who performed the action (role or service name)
   * @param target  - What was acted upon (VC ID, student ID, endpoint)
   * @param details - Optional JSONB metadata
   */
  public async log(
    action: AuditAction | string,
    actor: string,
    target?: string,
    details?: Record<string, unknown>
  ): Promise<void> {
    const client = new Client(DB_CONFIG);
    try {
      await client.connect();
      await client.query(
        `INSERT INTO vc_schema.vc_audit_logs (action, actor, target, details)
         VALUES ($1, $2, $3, $4)`,
        [action, actor, target ?? null, details ? JSON.stringify(details) : null]
      );
    } catch (err) {
      // Audit logging must never crash the main request flow
      console.error('[AuditRepository] Failed to write audit log:', err);
    } finally {
      await client.end();
    }
  }
}

export default new AuditRepository();
