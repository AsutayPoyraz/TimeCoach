// supabase/functions/ai-rescue-week/index.ts
// Dynamically reschedules missed study blocks with 70% compression and +60 min/day cognitive load cap.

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
      missedBlocks?: Array<{ id: string; subject: string; topic: string; duration_min: number; start_at: string }>;
      energyScore?: number;
      availableSlots?: Array<{ dayLabel: string; startIso: string }>;
    };

    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen suçluluk hissi yaratmayan empatik bir akademik program kurtarma mimarısın. Günlük mevcut programın üzerine en fazla +60 dk ek yük koy ve kaçırılan blokları %70 süreyle (compression_ratio 0.7) sıkıştırarak boş slotlara dağıt. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Son 48 saat enerji puanı (1-5): ${body.energyScore ?? 3}
Kaçırılan bloklar: ${JSON.stringify(body.missedBlocks ?? [])}
Uygun boş slotlar: ${JSON.stringify(body.availableSlots ?? [])}

JSON formatı:
{
  "rescued_blocks": [
    {
      "original_block_id": "uuid",
      "new_start_iso": "2026-12-13T16:00:00+03:00",
      "duration_min": 25,
      "strategy": "core_summary",
      "reason": "Düşük enerji gününe uygun sıkıştırılmış tekrar"
    }
  ]
}`,
    });

    return jsonResponse(data);
  } catch (err) {
    return edgeErrorResponse(err, 'Hafta kurtarma planı oluşturulamadı.');
  }
});
