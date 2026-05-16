// ──────────────────────────────────────────────────────────────
// Custom Type Declarations for untyped @digitalbazaar packages
// ──────────────────────────────────────────────────────────────
// These packages are written in plain JavaScript and do not ship
// TypeScript definitions, nor do they have @types/* packages on
// DefinitelyTyped. This file tells TypeScript "these modules
// exist — treat their exports as `any`" so the compiler stops
// throwing TS7016 "Could not find a declaration file" errors.
//
// This does NOT affect runtime — it only silences the IDE and
// the TypeScript compiler. The code still runs exactly the same.
// ──────────────────────────────────────────────────────────────

declare module '@digitalbazaar/ed25519-verification-key-2020' {
  export class Ed25519VerificationKey2020 {
    id: string;
    controller: string;
    type: string;
    publicKeyMultibase: string;
    privateKeyMultibase?: string;
    static generate(options?: { controller?: string }): Promise<Ed25519VerificationKey2020>;
    static from(options: Record<string, any>): Promise<Ed25519VerificationKey2020>;
    export(options?: { publicKey?: boolean; privateKey?: boolean }): Record<string, any>;
  }
}

declare module '@digitalbazaar/ed25519-signature-2020' {
  export class Ed25519Signature2020 {
    constructor(options?: { key?: any; signer?: any; verifier?: any });
  }
}

declare module '@digitalbazaar/vc' {
  export function issue(options: {
    credential: any;
    suite: any;
    documentLoader?: (url: string) => Promise<any>;
  }): Promise<any>;

  export function verifyCredential(options: {
    credential: any;
    suite: any;
    documentLoader?: (url: string) => Promise<any>;
  }): Promise<any>;
}

declare module 'jsonld' {
  const jsonld: {
    documentLoaders: {
      node: () => (url: string) => Promise<any>;
      xhr: () => (url: string) => Promise<any>;
    };
    compact: (input: any, ctx: any, options?: any) => Promise<any>;
    expand: (input: any, options?: any) => Promise<any>;
    flatten: (input: any, ctx?: any, options?: any) => Promise<any>;
    frame: (input: any, frame: any, options?: any) => Promise<any>;
    normalize: (input: any, options?: any) => Promise<any>;
    toRDF: (input: any, options?: any) => Promise<any>;
    fromRDF: (input: any, options?: any) => Promise<any>;
  };
  export default jsonld;
}
