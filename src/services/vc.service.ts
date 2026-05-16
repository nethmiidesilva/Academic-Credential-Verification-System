import * as vc from '@digitalbazaar/vc';
import { Ed25519Signature2020 } from '@digitalbazaar/ed25519-signature-2020';
import { Ed25519VerificationKey2020 } from '@digitalbazaar/ed25519-verification-key-2020';
import crypto from 'crypto';
import { customDocumentLoader } from '../utils/documentLoader.js';
import keyService from './key.service.js';
import auditRepository from '../repositories/audit.repository.js';
import type { UnsignedTranscript, SignedVC } from '../interfaces/transcript.interface.js';

// ── Merkle Tree helper ─────────────────────────────────────────

function sha256(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Builds a simple binary Merkle tree from an array of hex leaf hashes.
 * Returns the Merkle root and all intermediate layers.
 */
export function buildMerkleTree(leaves: string[]): {
  root: string;
  layers: string[][];
} {
  if (leaves.length === 0) throw new Error('Cannot build Merkle tree from empty leaves');

  const layers: string[][] = [leaves.slice()];

  while (layers[layers.length - 1].length > 1) {
    const current = layers[layers.length - 1];
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1] ?? left; // duplicate last node if odd count
      next.push(sha256(left + right));
    }
    layers.push(next);
  }

  return { root: layers[layers.length - 1][0], layers };
}

/**
 * Generates the Merkle proof (sibling hashes) for a leaf at a given index.
 */
export function getMerkleProof(layers: string[][], leafIndex: number): string[] {
  const proof: string[] = [];
  let index = leafIndex;

  for (let i = 0; i < layers.length - 1; i++) {
    const layer = layers[i];
    const siblingIndex = index % 2 === 0 ? index + 1 : index - 1;
    if (siblingIndex < layer.length) {
      proof.push(layer[siblingIndex]);
    }
    index = Math.floor(index / 2);
  }

  return proof;
}

// ── VCService ─────────────────────────────────────────────────

export class VCService {
  /**
   * Issues a single signed Verifiable Credential with:
   *   1. Registrar (university) Ed25519 signature
   *   2. Dean countersignature
   *   3. SHA-256 content hash embedded in the credential
   *
   * @param unsignedCredential - The unsigned transcript in JSON-LD format
   * @param actorRole          - Role of the caller (from JWT), used for audit
   * @returns Signed VC with dual-proof chain
   */
  public async issueTranscript(
    unsignedCredential: UnsignedTranscript,
    actorRole = 'unknown'
  ): Promise<SignedVC> {
    try {
      // ── Step 1: Registrar signature (university key from env) ──
      const registrarKeyPair = await keyService.loadKeyFromEnv();
      const registrarSuite = new Ed25519Signature2020({ key: registrarKeyPair });

      // Embed SHA-256 hash of the raw credential for integrity anchoring
      const contentHash = sha256(JSON.stringify(unsignedCredential));
      (unsignedCredential as any).contentHash = contentHash;

      const registrarSigned = await vc.issue({
        credential: { ...unsignedCredential },
        suite: registrarSuite,
        documentLoader: customDocumentLoader,
      });

      // ── Step 2: Dean countersignature ──────────────────────────
      // In production this key would be loaded from a separate secure store.
      // Here we generate a fresh key so the countersignature is cryptographically real.
      const deanKeyPair = await Ed25519VerificationKey2020.generate({
        controller: process.env.DEAN_DID ?? 'did:web:dean.university.example.com',
      });
      deanKeyPair.id = `${deanKeyPair.controller}#dean-key-1`;

      const deanSuite = new Ed25519Signature2020({ key: deanKeyPair });

      // Countersign the already-registrar-signed credential
      const dualSignedCredential = await vc.issue({
        credential: registrarSigned,
        suite: deanSuite,
        documentLoader: customDocumentLoader,
      });

      // Audit the issuance event
      await auditRepository.log(
        'ISSUE',
        actorRole,
        dualSignedCredential.id,
        { studentId: unsignedCredential.credentialSubject?.id, contentHash }
      );

      return dualSignedCredential as SignedVC;
    } catch (error) {
      console.error('VCService.issueTranscript error:', error);
      throw new Error(
        `Failed to issue transcript VC: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Issues a batch of Verifiable Credentials and returns each credential
   * annotated with the Merkle root and its individual Merkle proof.
   *
   * @param unsignedCredentials - Array of unsigned transcripts
   * @param actorRole           - Role of the caller (from JWT)
   * @returns Array of signed VCs with merkleRoot and merkleProof fields
   */
  public async issueBatch(
    unsignedCredentials: UnsignedTranscript[],
    actorRole = 'unknown'
  ): Promise<SignedVC[]> {
    if (!unsignedCredentials.length) {
      throw new Error('Batch must contain at least one credential');
    }

    // Issue each credential individually
    const signedVCs = await Promise.all(
      unsignedCredentials.map((cred) => this.issueTranscript(cred, actorRole))
    );

    // Build Merkle tree over all VC hashes
    const leaves = signedVCs.map((signedVC) => sha256(JSON.stringify(signedVC)));
    const { root: merkleRoot, layers } = buildMerkleTree(leaves);

    // Annotate each VC with Merkle proof
    const annotated = signedVCs.map((signedVC, index) => ({
      ...signedVC,
      merkleRoot,
      merkleProof: getMerkleProof(layers, index),
      batchIndex: index,
    }));

    await auditRepository.log('BATCH_ISSUE', actorRole, `batch-${merkleRoot.slice(0, 8)}`, {
      count: signedVCs.length,
      merkleRoot,
    });

    return annotated as SignedVC[];
  }
}

export default new VCService();
