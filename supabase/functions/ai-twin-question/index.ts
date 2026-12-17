// supabase/functions/ai-twin-question/index.ts
// Performs OCR + step-by-step solution extraction and generates 1 isomorphic twin question with altered numbers/context.

import {
  callGeminiJson,
  corsHeaders,
  edgeErrorResponse,
  jsonResponse,
  requireAuthenticatedEdgePost,
} from '../_shared/gemini.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  const authError = await requireAuthenticatedEdgePost(req);
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      subject?: string;
      topic?: string;
      noteText?: string;
      imageBase64?: string | null;
      imageMimeType?: string | null;
      mimeType?: string | null;
    };

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen bir lise soru çözüm ve ikiz soru üretme uzmanısın. Verilen yanlış soruyu oku, adım adım çöz ve aynı kazanımı ölçen sayıları/bağlamı değiştirilmiş 1 adet 4 şıklı ikiz soru üret. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Ders: ${body.subject || 'Matematik'}
Konu: ${body.topic || 'Genel'}
Öğrenci Notu / Metin: ${body.noteText || 'Ekli görseldeki soruyu OCR ile oku.'}

JSON şeması:
{
  "ocr_text": "Sorunun tam metni",
  "solution_steps": ["1. adım", "2. adım", "3. adım"],
  "twin_question": {
    "q": "Sayıları veya bağlamı değiştirilmiş ikiz soru metni",
    "options": ["A", "B", "C", "D"],
    "correct_index": 0,
    "explanation": "İkiz sorunun adım adım açıklaması"
  }
}`,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType || body.mimeType || 'image/jpeg',
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'İkiz soru üretilemedi.');
  }
});
