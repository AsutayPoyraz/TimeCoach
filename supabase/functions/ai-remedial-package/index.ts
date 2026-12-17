// supabase/functions/ai-remedial-package/index.ts
// Generates a 5-question remedial package + 25-min study guide for a selected MEB topic and struggling students.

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
      topicName?: string;
      topicId?: string;
      commonMistakes?: string[];
      studentCount?: number;
      strugglingCount?: number;
    };

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen MEB kazanımlarına göre hedefli telafi paketi hazırlayan kıdemli bir zümre başkanısın. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Ders: ${body.subject || 'Matematik'}
MEB Kazanımı / Konu: ${body.topicName || 'Konu Pekiştirme'} (${body.topicId || 'meb-genel'})
Zorlanan Öğrenci Sayısı: ${body.strugglingCount ?? body.studentCount ?? 1}
Ortak Yanlış Kümeleri: ${(body.commonMistakes ?? []).join(', ') || 'Temel kavram ve işlem dikkati'}

5 soruluk telafi testi ve 25 dakikalık çalışma yönergesi üret:
{
  "title": "Kazanım Telafi Paketi",
  "study_guide": "25 dakikalık odak çalışma yönergesi",
  "study_duration_min": 25,
  "questions": [
    {
      "q": "Soru 1",
      "options": ["A", "B", "C", "D"],
      "correct_index": 0,
      "explanation": "Kısa çözüm"
    }
  ]
}`,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Telafi paketi üretilemedi.');
  }
});
