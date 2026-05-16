import jsonld from 'jsonld';

// Hardcoded context definitions to avoid network lookups.
// In a larger project, you could import these from a local JSON file or 
// use packages like `credentials-context`.
const credentialsContextV1 = {
  "@context": {
    "@version": 1.1,
    "@protected": true,
    "id": "@id",
    "type": "@type",
    "VerifiableCredential": {
      "@id": "https://www.w3.org/2018/credentials#VerifiableCredential",
      "@context": {
        "@version": 1.1,
        "@protected": true,
        "id": "@id",
        "type": "@type",
        "credentialSubject": {
          "@id": "https://www.w3.org/2018/credentials#credentialSubject",
          "@type": "@id"
        },
        "issuer": {
          "@id": "https://www.w3.org/2018/credentials#issuer",
          "@type": "@id"
        },
        "issuanceDate": {
          "@id": "https://www.w3.org/2018/credentials#issuanceDate",
          "@type": "http://www.w3.org/2001/XMLSchema#dateTime"
        },
        "expirationDate": {
          "@id": "https://www.w3.org/2018/credentials#expirationDate",
          "@type": "http://www.w3.org/2001/XMLSchema#dateTime"
        },
        "credentialStatus": {
          "@id": "https://www.w3.org/2018/credentials#credentialStatus",
          "@type": "@id"
        },
        "proof": {
          "@id": "https://w3id.org/security#proof",
          "@type": "@id",
          "@container": "@graph"
        }
      }
    },
    "VerifiablePresentation": {
      "@id": "https://www.w3.org/2018/credentials#VerifiablePresentation",
      "@context": {
        "@version": 1.1,
        "@protected": true,
        "id": "@id",
        "type": "@type",
        "verifiableCredential": {
          "@id": "https://www.w3.org/2018/credentials#verifiableCredential",
          "@type": "@id",
          "@container": "@graph"
        },
        "proof": {
          "@id": "https://w3id.org/security#proof",
          "@type": "@id",
          "@container": "@graph"
        }
      }
    }
  }
};

// Ed25519 2020 Context
const ed25519Context2020 = {
  "@context": {
    "id": "@id",
    "type": "@type",
    "@protected": true,
    "proof": {
      "@id": "https://w3id.org/security#proof",
      "@type": "@id",
      "@container": "@graph"
    },
    "Ed25519VerificationKey2020": "https://w3id.org/security#Ed25519VerificationKey2020",
    "Ed25519Signature2020": "https://w3id.org/security#Ed25519Signature2020",
    "publicKeyMultibase": "https://w3id.org/security#publicKeyMultibase"
  }
};

// Map of context URLs to their local JSON document objects
const CONTEXT_MAP: Record<string, any> = {
  'https://www.w3.org/2018/credentials/v1': credentialsContextV1,
  'https://w3id.org/security/suites/ed25519-2020/v1': ed25519Context2020,
  'https://purl.imsglobal.org/vocab/clr/v2.0/': {
    "@context": {
      "@vocab": "https://purl.imsglobal.org/vocab/clr/v2.0/",
      "UniversityTranscript": "https://purl.imsglobal.org/vocab/clr/v2.0/UniversityTranscript",
      "degree": "https://purl.imsglobal.org/vocab/clr/v2.0/degree",
      "overallGPA": "https://purl.imsglobal.org/vocab/clr/v2.0/overallGPA",
      "name": "https://schema.org/name"
    }
  }
};

// Get the default Node.js document loader from jsonld
const defaultDocumentLoader = (jsonld as any).documentLoaders.node();

/**
 * Custom Document Loader for jsonld
 * Resolves local contexts to avoid network errors and speed up credential signing
 */
export const customDocumentLoader = async (url: string) => {
  // Check if we have a locally cached version of the context
  if (CONTEXT_MAP[url]) {
    return {
      contextUrl: null,
      documentUrl: url,
      document: CONTEXT_MAP[url]
    };
  }

  // Fallback to fetching over the network using the default jsonld loader
  try {
    return await defaultDocumentLoader(url);
  } catch (error) {
    console.error(`Error fetching json-ld context document from URL: ${url}`, error);
    throw new Error(`Failed to load document: ${url}`);
  }
};
