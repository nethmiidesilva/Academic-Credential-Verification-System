import 'dotenv/config';
import vcService from './services/vc.service.js';
import fs from 'fs';

async function testSigning() {
    try {
        // 1. යාළුවාගේ Engine එකෙන් ලැබෙනවා වගේ data එක load කරගන්න
        const rawData = JSON.parse(fs.readFileSync('./src/sample-transcript.json', 'utf8'));

        console.log("--- Signing Started ---");

        // 2. VC Service එකට data එක යවලා අත්සන් කරපු සහතිකය ගන්න
        const signedVC = await vcService.issueTranscript(rawData);

        // 3. Result එක print කරලා බලන්න
        console.log("--- Signed Verifiable Credential ---");
        console.log(JSON.stringify(signedVC, null, 2));

        // 4. අනාගතය සඳහා සේව් කරගන්න
        fs.writeFileSync('./signed-transcript.json', JSON.stringify(signedVC, null, 2));
        console.log("\nSuccess! Signed VC saved to signed-transcript.json");

    } catch (error: any) {
        console.error("--- TEST FAILED ---");
        console.error("Error Message:", error.message);
        if (error.details) {
            console.error("Error Details:", JSON.stringify(error.details, null, 2));
        }
        console.error("Full Error Stack:", error);
    }
}

testSigning();