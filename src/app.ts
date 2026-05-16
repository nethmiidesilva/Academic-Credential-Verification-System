import 'dotenv/config';
import express from 'express';
import transcriptRoutes from './routes/transcript.routes.js';
import auditRepository from './repositories/audit.repository.js';
import { generateToken } from './utils/jwt.utils.js';

const app = express();
app.use(express.json());

// ── Health check (unauthenticated) ────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'vc-service' });
});

// ── Internal token endpoint (for development / service bootstrap) ──
// In production this would be handled by a dedicated auth service.
// Returns a short-lived token for the transcript-engine internal service.
app.post('/internal/token', (req, res) => {
  const { serviceKey, role } = req.body as { serviceKey: string; role?: string };

  const expectedKey = process.env.INTERNAL_SERVICE_KEY;
  if (!expectedKey || serviceKey !== expectedKey) {
    res.status(401).json({ error: 'Invalid service key.' });
    return;
  }

  const validRoles = ['registrar', 'dean', 'student', 'employer', 'admin', 'transcript-engine'] as const;
  type Role = typeof validRoles[number];
  const resolvedRole: Role = (validRoles.includes(role as Role) ? role : 'transcript-engine') as Role;

  const token = generateToken('transcript-engine', resolvedRole);
  res.json({ token, expiresIn: process.env.JWT_EXPIRES_IN ?? '1h' });
});

// ── Protected VC routes ────────────────────────────────────────
app.use('/', transcriptRoutes);

// ── Global error handler ──────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Unhandled Error]', err);
  auditRepository.log('AUTH_FAILURE', 'system', undefined, { error: err.message }).catch(() => {});
  res.status(500).json({ error: 'Unexpected server error.' });
});

const PORT = process.env.PORT ?? 3001;
app.listen(PORT, () => {
  console.log(`[vc-service] Listening on port ${PORT}`);
  console.log(`[vc-service] JWT authentication: ENABLED`);
  console.log(`[vc-service] RBAC: ENABLED`);
  console.log(`[vc-service] Replay protection: ENABLED`);
  console.log(`[vc-service] Credential revocation: ENABLED`);
  console.log(`[vc-service] Audit logging: ENABLED`);
});

export default app;
