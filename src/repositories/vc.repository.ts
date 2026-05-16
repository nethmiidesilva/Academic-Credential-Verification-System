import { Client } from 'pg';
import type { SignedVC } from '../interfaces/transcript.interface.js';

export class VCRepository {
    private config = {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'veritas_user',
        password: process.env.DB_PASSWORD || 'veritas_pass',
        database: process.env.DB_NAME || 'veritas_results',
        port: 5432,
    };

    public async saveSignedVC(studentId: string, signedVC: SignedVC): Promise<void> {
        const client = new Client(this.config);
        try {
            await client.connect();

            const query = `
        INSERT INTO vc_schema.verifiable_credentials (id, student_id, vc_type, signed_vc)
        VALUES ($1, $2, $3, $4)
      `;

            // JSON-LD එකේ තියෙන urn:uuid: කොටස ඉවත් කර ID එක පමණක් ගනිමු
            const vcId = signedVC.id.replace('urn:uuid:', '');
            const vcType = Array.isArray(signedVC.type) ? signedVC.type[1] : signedVC.type;

            await client.query(query, [vcId, studentId, vcType, signedVC]);
            console.log(`VC successfully saved to DB for Student: ${studentId}`);
        } catch (error) {
            console.error('Database Error:', error);
            throw error;
        } finally {
            await client.end();
        }
    }
}

export default new VCRepository();