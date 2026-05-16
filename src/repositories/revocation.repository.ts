import { Client } from 'pg';

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'veritas_user',
  password: process.env.DB_PASSWORD || 'veritas_pass',
  database: process.env.DB_NAME || 'veritas_results',
  port: 5432,
};

export interface RevokedCredential {
  vcId: string;
  revokedBy: string;
  reason?: string;
  revokedAt: Date;
}

export class RevocationRepository {
  /**
   * Marks a VC as revoked.
   */
  public async revokeCredential(
    vcId: string,
    revokedBy: string,
    reason?: string
  ): Promise<void> {
    const client = new Client(DB_CONFIG);
    try {
      await client.connect();
      await client.query(
        `INSERT INTO vc_schema.revoked_credentials (vc_id, revoked_by, reason)
         VALUES ($1, $2, $3)
         ON CONFLICT (vc_id) DO NOTHING`,
        [vcId, revokedBy, reason ?? null]
      );
    } finally {
      await client.end();
    }
  }

  /**
   * Checks whether a VC has been revoked.
   * @returns The revocation record, or null if the VC is still valid.
   */
  public async isRevoked(vcId: string): Promise<RevokedCredential | null> {
    const client = new Client(DB_CONFIG);
    try {
      await client.connect();
      const result = await client.query(
        `SELECT vc_id, revoked_by, reason, revoked_at
         FROM vc_schema.revoked_credentials
         WHERE vc_id = $1`,
        [vcId]
      );
      if (result.rows.length === 0) return null;
      const row = result.rows[0];
      return {
        vcId: row.vc_id,
        revokedBy: row.revoked_by,
        reason: row.reason,
        revokedAt: row.revoked_at,
      };
    } finally {
      await client.end();
    }
  }
}

export default new RevocationRepository();
