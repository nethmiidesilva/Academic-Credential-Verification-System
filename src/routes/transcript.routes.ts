import { Router } from 'express';
import transcriptController from '../controllers/transcript.controller.js';
import { verifyToken, allowRoles } from '../middleware/auth.middleware.js';
import { replayProtection } from '../middleware/replay.middleware.js';

const router = Router();

// ── POST /issue ────────────────────────────────────────────────
// Issues a single VC.
// Security: JWT required, registrar role only, replay protection active.
router.post(
  '/issue',
  verifyToken,
  allowRoles(['registrar']),
  replayProtection,
  transcriptController.issue.bind(transcriptController)
);

// ── POST /batch-issue ──────────────────────────────────────────
// Issues a batch of VCs with Merkle anchoring.
// Security: JWT required, registrar role only, replay protection active.
router.post(
  '/batch-issue',
  verifyToken,
  allowRoles(['registrar']),
  replayProtection,
  transcriptController.batchIssue.bind(transcriptController)
);

// ── POST /verify ───────────────────────────────────────────────
// Verifies a VC: signature + revocation + expiry.
// Security: JWT required, employer or admin can verify.
router.post(
  '/verify',
  verifyToken,
  allowRoles(['employer', 'admin', 'registrar', 'dean']),
  transcriptController.verify.bind(transcriptController)
);

// ── POST /revoke ───────────────────────────────────────────────
// Revokes a previously issued VC.
// Security: JWT required, admin role only.
router.post(
  '/revoke',
  verifyToken,
  allowRoles(['admin']),
  transcriptController.revoke.bind(transcriptController)
);

export default router;
