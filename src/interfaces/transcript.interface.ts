export interface CourseRecord {
  courseCode: string;
  courseName: string;
  credits: number;
  grade: string;
  semester: string;
}

export interface AcademicRecords {
  degreeName: string;
  faculty: string;
  cumulativeGPA: number;
  graduationYear: number;
  courses: CourseRecord[];
}

export interface UniversityDetails {
  name: string;
  location: string;
  website?: string;
  contactEmail?: string;
}

export interface StudentDetails {
  id: string; // Decentralized Identifier (DID) or URI for the student
  fullName: string;
  studentIdNumber: string;
  dateOfBirth?: string;
}

export interface TranscriptCredentialSubject {
  id: string; // URI or DID of the subject (typically the student)
  student: StudentDetails;
  university: UniversityDetails;
  academicRecords: AcademicRecords;
}

/**
 * W3C Verifiable Credential Data Model (Unsigned)
 * JSON-LD format
 */
export interface UnsignedTranscript {
  '@context': string[];
  id: string; // The credential's unique identifier
  type: string[]; // e.g., ["VerifiableCredential", "UniversityTranscript"]
  issuer: string | { id: string; [key: string]: any }; // DID or URI of the university
  issuanceDate: string; // ISO 8601 date string
  expirationDate?: string;
  credentialSubject: TranscriptCredentialSubject;
}

export interface CredentialProof {
  type: string;
  created: string; // ISO 8601 date string
  proofPurpose: string;
  verificationMethod: string;
  jws?: string;
  proofValue?: string;
  [key: string]: any;
}

/**
 * Signed Verifiable Credential
 * Extends the UnsignedTranscript by adding the cryptographic proof property
 */
export interface SignedVC extends UnsignedTranscript {
  proof: CredentialProof | CredentialProof[];
}
