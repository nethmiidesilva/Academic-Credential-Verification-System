import { Request, Response } from 'express';
import vcService from '../services/vc.service.js';
import vcRepository from '../repositories/vc.repository.js';
import revocationRepository from '../repositories/revocation.repository.js';
import auditRepository from '../repositories/audit.repository.js';
import type { UnsignedTranscript } from '../interfaces/transcript.interface.js';
import * as vc from '@digitalbazaar/vc';
import { Ed25519Signature2020 } from '@digitalbazaar/ed25519-signature-2020';
import { customDocumentLoader } from '../utils/documentLoader.js';

export class TranscriptController {
  /**
   * POST /issue
   * Issues a single signed VC (JWT-protected, registrar role required).
   */
  public async issue(req: Request, res: Response): Promise<void> {
    try {
      const transcriptData: Partial<UnsignedTranscript> = req.body;
      const actorRole = req.user?.role ?? 'unknown';

      if (!transcriptData['@context'] || !transcriptData.id || !transcriptData.credentialSubject) {
        res.status(400).json({
          error: 'Invalid data: expected JSON-LD with @context, id, and credentialSubject.',
        });
        return;
      }

      const signedVC = await vcService.issueTranscript(
        transcriptData as UnsignedTranscript,
        actorRole
      );

      // Persist to database
      const studentId = transcriptData.credentialSubject?.id ?? 'unknown';
      await vcRepository.saveSignedVC(studentId, signedVC);

      res.status(201).json(signedVC);
    } catch (error) {
      console.error('TranscriptController.issue error:', error);
      res.status(500).json({
        error: 'Internal error while issuing VC.',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * POST /batch-issue
   * Issues a batch of signed VCs with Merkle tree anchoring.
   * JWT-protected, registrar role required.
   */
  public async batchIssue(req: Request, res: Response): Promise<void> {
    try {
      const { credentials } = req.body as { credentials: UnsignedTranscript[] };
      const actorRole = req.user?.role ?? 'unknown';

      if (!Array.isArray(credentials) || credentials.length === 0) {
        res.status(400).json({ error: 'Body must include a non-empty "credentials" array.' });
        return;
      }

      const signedVCs = await vcService.issueBatch(credentials, actorRole);

      // Persist each VC
      await Promise.all(
        signedVCs.map((sv) => {
          const studentId = sv.credentialSubject?.id ?? 'unknown';
          return vcRepository.saveSignedVC(studentId, sv);
        })
      );

      res.status(201).json({
        count: signedVCs.length,
        merkleRoot: (signedVCs[0] as any).merkleRoot,
        credentials: signedVCs,
      });
    } catch (error) {
      console.error('TranscriptController.batchIssue error:', error);
      res.status(500).json({
        error: 'Internal error while issuing batch VCs.',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * POST /verify
   * Verifies a signed VC: checks signature, revocation status, and expiry.
   * JWT-protected; employer or admin role required.
   */
  public async verify(req: Request, res: Response): Promise<void> {
    try {
      const signedVC = req.body;
      const actorRole = req.user?.role ?? 'unknown';

      if (!signedVC || !signedVC.proof) {
        res.status(400).json({ error: 'Request body must be a signed Verifiable Credential.' });
        return;
      }

      const vcId: string = signedVC.id ?? 'unknown';

      // ── A. Revocation check ───────────────────────────────────
      const revocation = await revocationRepository.isRevoked(vcId.replace('urn:uuid:', ''));
      if (revocation) {
        await auditRepository.log('VERIFY', actorRole, vcId, {
          result: 'REVOKED',
          reason: revocation.reason,
        });
        res.status(200).json({
          valid: false,
          revoked: true,
          revokedAt: revocation.revokedAt,
          reason: revocation.reason,
          proofVerified: false,
        });
        return;
      }

      // ── B. Expiry check ───────────────────────────────────────
      if (signedVC.expirationDate) {
        const expiryMs = new Date(signedVC.expirationDate).getTime();
        if (Date.now() > expiryMs) {
          await auditRepository.log('VERIFY', actorRole, vcId, { result: 'EXPIRED' });
          res.status(200).json({
            valid: false,
            revoked: false,
            expired: true,
            proofVerified: false,
          });
          return;
        }
      }

      // ── C. Signature verification ─────────────────────────────
      let proofVerified = false;
      let verifyError: string | undefined;

      try {
        const suite = new Ed25519Signature2020();
        const result = await vc.verify({
          credential: signedVC,
          suite,
          documentLoader: customDocumentLoader,
        });
        proofVerified = result.verified;
        if (!result.verified && result.error) {
          verifyError = result.error.message ?? String(result.error);
        }
      } catch (err) {
        verifyError = err instanceof Error ? err.message : String(err);
      }

      // ── D. Audit log ──────────────────────────────────────────
      await auditRepository.log('VERIFY', actorRole, vcId, {
        result: proofVerified ? 'VALID' : 'INVALID',
        error: verifyError,
      });

      res.status(200).json({
        valid: proofVerified,
        revoked: false,
        expired: false,
        proofVerified,
        ...(verifyError ? { verifyError } : {}),
      });
    } catch (error) {
      console.error('TranscriptController.verify error:', error);
      res.status(500).json({
        error: 'Internal error during verification.',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * POST /revoke
   * Marks a VC as revoked. JWT-protected, admin role required.
   */
  public async revoke(req: Request, res: Response): Promise<void> {
    try {
      const { vcId, reason } = req.body as { vcId: string; reason?: string };
      const actorRole = req.user?.role ?? 'unknown';
      const actor = req.user?.sub ?? 'unknown';

      if (!vcId) {
        res.status(400).json({ error: 'Body must include "vcId".' });
        return;
      }

      const cleanId = vcId.replace('urn:uuid:', '');
      await revocationRepository.revokeCredential(cleanId, actor, reason);

      await auditRepository.log('REVOKE', actorRole, vcId, { reason, revokedBy: actor });

      res.status(200).json({ success: true, vcId, revokedBy: actor, reason });
    } catch (error) {
      console.error('TranscriptController.revoke error:', error);
      res.status(500).json({
        error: 'Internal error during revocation.',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export default new TranscriptController();
