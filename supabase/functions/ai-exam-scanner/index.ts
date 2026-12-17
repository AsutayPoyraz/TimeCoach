// supabase/functions/ai-exam-scanner/index.ts
// Parses uploaded exam schedule image (base64) or PDF text into structured exam entries.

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
      imageBase64?: string | null;
      imageMimeType?: string | null;
      mimeType?: string | null;
      extractedText?: string;
      rawText?: string;
      grade?: string;
    };

    const textHint = body.extractedText?.trim() || body.rawText?.trim() || '';
    const mime = body.imageMimeType || body.mimeType || 'image/jpeg';

    const userPrompt = `Öğrenci Sınıfı: ${body.grade || '11. Sınıf'}
Belge Metni / İpucu: ${textHint || 'Ekli görseldeki sınav takvimini oku.'}

Yalnızca aşağıdaki JSON şemasına uyan çıktı üret:
{
  "exams": [
    {
      "subject": "Matematik",
      "exam_title": "1. Dönem 2. Yazılı",
      "date": "YYYY-MM-DD",
      "topics": ["İntegral"],
      "confidence": 0.94,
      "needs_review": false
    }
  ]
}
Okunamayan veya emin olmadığın tarihler için confidence < 0.8 ve needs_review: true döndür.`;

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen bir okul sınav takvimi ve müfredat tarayıcısısın. Tüm yanıtları yalnızca geçerli JSON olarak döndür.',
      userPrompt,
      imageBase64: body.imageBase64,
      imageMimeType: mime,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Sınav takvimi okunamadı.');
  }
});
