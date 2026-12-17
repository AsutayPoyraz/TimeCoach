// supabase/functions/ai-parent-digest/index.ts
// Produces a non-judgmental weekly parent trust digest with 3 positive highlights, 1 energy note, and 1 conversation starter.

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
      studentName?: string;
      weeklyFocusMinutes?: number;
      totalMinutes?: number;
      completedBlocks?: number;
      completedSessions?: number;
      avgEnergy?: number;
      energySummary?: string;
      topSubject?: string;
    };

    const focusMinutes = body.totalMinutes ?? body.weeklyFocusMinutes ?? 0;
    const completedCount = body.completedSessions ?? body.completedBlocks ?? 0;
    const energyInfo = body.energySummary ?? String(body.avgEnergy ?? 3.5);

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen ergen psikolojisi ve aile içi sağlıklı iletişim konusunda uzman, yargılamayan bir eğitim danışmanısın. Asla baskıcı, suçlayıcı veya mikro-yönetim dili kullanma. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Öğrenci: ${body.studentName || 'Öğrenci'}
Haftalık Odak Süresi: ${focusMinutes} dk
Tamamlanan Blok: ${completedCount}
Check-in Enerji Durumu: ${energyInfo}
En İstikrarlı Ders: ${body.topSubject || 'Matematik'}

JSON şeması:
{
  "consistency_score": 84,
  "highlights": ["1. olumlu gelişim", "2. olumlu gelişim", "3. olumlu gelişim"],
  "energy_note": "Enerji dengesine dair empatik 1 cümlelik not",
  "conversation_starter": "Velinin çocuğuna baskı kurmadan sorabileceği sıcak 1 cümlelik sohbet başlatıcı"
}`,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Haftalık veli özeti üretilemedi.');
  }
});
