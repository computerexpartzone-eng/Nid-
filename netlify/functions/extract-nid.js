const { GoogleGenAI } = require('@google/generative-ai');

exports.handler = async (event, context) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Server configuration error: GEMINI_API_KEY is missing.' })
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const { frontBase64, backBase64 } = JSON.parse(event.body);

    const prompt = `
You are an expert AI OCR & Information Extraction engine specialized in Bangladeshi National ID (NID) cards.
Analyze the provided NID images (front and back) and extract all readable information accurately according to the strict JSON schema below.

STRICT FORMATTING RULES:
1. Birth Date Format: You MUST format the birth date strictly as DD/MM/YYYY. Day must come first, month second, year last. Use two digits for day and month, four digits for year (e.g., 03/05/1990). Preserve the absolute actual date found on the card. NEVER guess or invent unclear numbers. If the date is damaged or uncertain, leave it blank ("").
2. NID Number: Bangladeshi NID numbers are strictly 10, 13, or 17 digits. Extract exactly as shown. Validate length.
3. Spelling Preservation: Recognize English names WITHOUT changing their spelling. Recognize Bangla names accurately in Bengali script without transliterating them into English.
4. Missing Information: If a field is not present on the card(s) or cannot be recognized with absolute confidence, set its value to an empty string (""). NEVER invent or guess missing data.

Return ONLY a pristine JSON object matching this exact structure, with no markdown formatting or backticks:
{
  "name_bn": "extracted bangla name",
  "name_en": "extracted english name",
  "dob": "DD/MM/YYYY format",
  "nid_number": "10, 13, or 17 digit number string",
  "father_name": "father name in bangla",
  "mother_name": "mother name in bangla",
  "spouse_name": "spouse name if available",
  "address": "full address from back side",
  "blood_group": "blood group if available",
  "other_info": "pin, smart card issue date or other visible text",
  "confidence_score": "high/medium/low",
  "uncertain_fields": ["list of fields that were unclear or left blank"]
}
`;

    const contents = [];
    if (frontBase64) {
      contents.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: frontBase64.replace(/^data:image\/(png|jpeg|webp);base64,/, "")
        }
      });
    }
    if (backBase64) {
      contents.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: backBase64.replace(/^data:image\/(png|jpeg|webp);base64,/, "")
        }
      });
    }
    contents.push(prompt);

    const model = ai.getGenerativeModel({ model: "gemini-1.5-flash" });
    const response = await model.generateContent({ contents });
    const text = response.response.text();
    
    // Clean markdown code block formatting if present
    const cleanJson = text.replace(/```json/g, "").replace(/```/g, "").trim();

    return {
      statusCode: 200,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: cleanJson
    };

  } catch (error) {
    console.error("Backend Error:", error);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: error.message || 'Failed to process NID image with Gemini API' })
    };
  }
};
