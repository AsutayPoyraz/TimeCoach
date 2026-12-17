// supabase/functions/ai-proof-quiz/index.ts
// Generates a 3-question multiple-choice Proof-of-Study quiz from the studied subject and topic notes.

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
      notes?: string;
      grade?: string;
    };

    const subject = body.subject?.trim() || 'Matematik';
    const topic = body.topic?.trim() || 'Konu Tekrarı';

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen MEB ve YKS müfredatına hakim bir lise ölçme-değerlendirme uzmanısın. Yanıtın yalnızca geçerli JSON olsun.',
      userPrompt: `Sınıf: ${body.grade || '11. Sınıf'}
Ders: ${subject}
Konu: ${topic}
Çalışma Notları: ${body.notes || 'Temel kavramlar ve soru çözümü'}

Öğrencinin gerçekten çalışıp çalışmadığını doğrulamak için 3 adet 4 seçenekli çoktan seçmeli kanıt sorusu üret:
{
  "questions": [
    {
      "q": "Soru metni",
      "options": ["A seçeneği", "B seçeneği", "C seçeneği", "D seçeneği"],
      "correct_index": 1,
      "explanation": "Kısa çözüm açıklaması"
    }
  ]
}`,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Kanıt testi üretilemedi.');
  }
});
