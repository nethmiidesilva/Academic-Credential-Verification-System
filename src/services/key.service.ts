import { Ed25519VerificationKey2020 } from '@digitalbazaar/ed25519-verification-key-2020';
// Note: If you specifically need @digitalbazaar/crypto-ld, you can use the Ed25519 key suite plugin.
// However, direct usage of @digitalbazaar/ed25519-verification-key-2020 is the modern standard for this.

export class KeyService {
  private controllerDid: string;

  constructor() {
    // Uses the university's DID from environment variables as the controller
    this.controllerDid = process.env.UNIVERSITY_DID || 'did:web:university.example.com';
  }

  /**
   * Generates a new Ed25519 Key Pair for signing Verifiable Credentials
   * @returns {Promise<Ed25519VerificationKey2020>} The generated key pair
   */
  public async generateKeyPair() {
    try {
      const keyPair = await Ed25519VerificationKey2020.generate({
        controller: this.controllerDid,
      });
      
      // Assign an ID to the key
      keyPair.id = `${this.controllerDid}#key-1`;
      
      return keyPair;
    } catch (error) {
      console.error('Error generating key pair:', error);
      throw new Error('Failed to generate key pair');
    }
  }

  /**
   * Loads an existing Ed25519 Key Pair from environment variables
   * @returns {Promise<Ed25519VerificationKey2020>} The loaded key pair
   */
  public async loadKeyFromEnv() {
    const privateKeyMultibase = process.env.UNIVERSITY_PRIVATE_KEY;
    const publicKeyMultibase = process.env.UNIVERSITY_PUBLIC_KEY;

    if (!privateKeyMultibase) {
      throw new Error('Private key not found in environment variables (UNIVERSITY_PRIVATE_KEY)');
    }

    try {
      const keyPair = await Ed25519VerificationKey2020.from({
        id: `${this.controllerDid}#key-1`,
        type: 'Ed25519VerificationKey2020',
        controller: this.controllerDid,
        publicKeyMultibase, // Ensure you have this in env or calculate it
        privateKeyMultibase
      });
      
      return keyPair;
    } catch (error) {
      console.error('Error loading key from environment:', error);
      throw new Error('Failed to load key pair from environment variables');
    }
  }
}

export default new KeyService();
