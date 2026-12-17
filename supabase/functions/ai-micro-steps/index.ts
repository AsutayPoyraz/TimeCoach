// supabase/functions/ai-micro-steps/index.ts
// Breaks a study block's subject and topic note into 3 concrete 120-second physical micro-steps.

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
    };

    const subject = body.subject?.trim() || 'Matematik';
    const topic = body.topic?.trim() || 'Temel Tekrar';

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen bilişsel başlangıç direncini kıran destekleyici bir lise çalışma koçusun. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Ders: ${subject}
Konu / Not: ${topic} ${body.notes ? `(${body.notes})` : ''}

Öğrenciyi ertelemeden hemen masaya başlatacak 3 fiziksel ve somut mikro adım üret (her biri yaklaşık 40 sn, toplam 120 sn veya 120 sn penceresi):
{
  "micro_steps": [
    { "step": 1, "action": "Defterini aç ve sadece çözümlü 1. örneği oku", "seconds": 120 },
    { "step": 2, "action": "...", "seconds": 120 },
    { "step": 3, "action": "...", "seconds": 120 }
  ]
}`,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Mikro adımlar üretilemedi.');
  }
});
