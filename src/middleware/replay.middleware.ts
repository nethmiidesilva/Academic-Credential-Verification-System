import { Request, Response, NextFunction } from 'express';
import { Client } from 'pg';

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'veritas_user',
  password: process.env.DB_PASSWORD || 'veritas_pass',
  database: process.env.DB_NAME || 'veritas_results',
  port: 5432,
};

// Maximum allowed age of a request timestamp (5 minutes)
const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;

/**
 * Middleware: prevents replay attacks by validating nonce + timestamp.
 *
 * Expects request body to include:
 *   - timestamp: Unix epoch (seconds)
 *   - nonce: unique random string for this request
 *
 * Rejects if:
 *   - timestamp is older than TIMESTAMP_WINDOW_MS
 *   - nonce has already been used
 */
export async function replayProtection(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { timestamp, nonce } = req.body ?? {};

  if (!timestamp || !nonce) {
    res.status(400).json({
      error: 'Replay protection: request must include timestamp (Unix seconds) and nonce.',
    });
    return;
  }

  // 1. Validate timestamp freshness
  const requestTime = Number(timestamp) * 1000; // convert to ms
  const now = Date.now();
  if (isNaN(requestTime) || Math.abs(now - requestTime) > TIMESTAMP_WINDOW_MS) {
    res.status(400).json({
      error: 'Replay protection: request timestamp is expired or too far in the future.',
    });
    return;
  }

  // 2. Check nonce uniqueness in DB
  const client = new Client(DB_CONFIG);
  try {
    await client.connect();

    // Try inserting the nonce; fail if it already exists (PRIMARY KEY constraint)
    await client.query(
      `INSERT INTO vc_schema.used_nonces (nonce) VALUES ($1)`,
      [nonce]
    );

    // Clean up old nonces (older than the time window) to prevent table bloat
    await client.query(
      `DELETE FROM vc_schema.used_nonces WHERE used_at < NOW() - INTERVAL '10 minutes'`
    );

    next();
  } catch (err: any) {
    if (err.code === '23505') {
      // PostgreSQL unique_violation — nonce already used
      res.status(400).json({
        error: 'Replay protection: nonce has already been used. This request is a duplicate.',
      });
    } else {
      console.error('Nonce DB error:', err);
      res.status(500).json({ error: 'Internal error during replay protection check.' });
    }
  } finally {
    await client.end();
  }
}
