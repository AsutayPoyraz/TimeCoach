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
      missedBlocks?: Array<{
        blockId?: number;
        dersAdi?: string;
        konuNotu?: string;
        baslangicZamani?: string;
        sureDk?: number;
        id?: string;
        subject?: string;
        topic?: string;
        duration_min?: number;
        start_at?: string;
      }>;
      energyScore?: number;
      availableSlots?: Array<{ dayLabel: string; startIso: string }>;
    };

    const missedList = body.missedBlocks ?? [];
    const data = await callGeminiJson({
      req,
      systemInstruction:
        'Sen suçluluk hissi yaratmayan empatik bir akademik program kurtarma mimarısın. Günlük mevcut programın üzerine en fazla +60 dk ek yük koy ve kaçırılan blokları %70 süreyle (compressionRatio 0.7) sıkıştırarak boş slotlara dağıt. Yanıtın yalnızca JSON olsun.',
      userPrompt: `Son 48 saat enerji puanı (1-5): ${body.energyScore ?? 3}
Kaçırılan bloklar: ${JSON.stringify(missedList)}
Uygun boş slotlar: ${JSON.stringify(body.availableSlots ?? [])}

JSON formatı:
{
  "summary": "Kısa özet",
  "rescuedBlocks": [
    {
      "originalBlockId": 101,
      "dersAdi": "Matematik",
      "konuNotu": "Fonksiyonlar",
      "originalStartIso": "2026-12-13T16:00:00Z",
      "newStartIso": "2026-12-14T17:30:00Z",
      "durationMin": 25,
      "compressionRatio": 0.7,
      "strategy": "core_summary",
      "reason": "Düşük enerji gününe uygun sıkıştırılmış tekrar"
    }
  ]
}`,
    }) as Record<string, unknown>;

    const rawItems = Array.isArray(data?.rescuedBlocks)
      ? data.rescuedBlocks
      : Array.isArray(data?.rescued_blocks)
        ? data.rescued_blocks
        : [];

    const normalized = rawItems
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const rawOrigId = Number(rec.originalBlockId ?? rec.original_block_id);
        const match = missedList.find(
          (m) => Number(m.blockId ?? m.id) === rawOrigId
        );
        const newStartIso = String(rec.newStartIso ?? rec.new_start_iso ?? '').trim();
        if (!Number.isFinite(rawOrigId) || !newStartIso) return null;
        const origDuration = Number(match?.sureDk ?? match?.duration_min ?? 40);
        const durationMin = Math.max(
          15,
          Math.min(60, Math.round(Number(rec.durationMin ?? rec.duration_min ?? Math.round(origDuration * 0.7))))
        );
        return {
          originalBlockId: rawOrigId,
          dersAdi: String(rec.dersAdi ?? match?.dersAdi ?? match?.subject ?? 'Genel Tekrar'),
          konuNotu: String(rec.konuNotu ?? match?.konuNotu ?? match?.topic ?? 'Kurtarma Bloğu'),
          originalStartIso: String(
            rec.originalStartIso ?? match?.baslangicZamani ?? match?.start_at ?? newStartIso
          ),
          newStartIso,
          durationMin,
          compressionRatio: Number(rec.compressionRatio ?? rec.compression_ratio ?? 0.7),
          strategy: String(rec.strategy ?? '%70 Sıkıştırılmış Kurtarma'),
          reason: String(rec.reason ?? 'Günlük +60 dk bilişsel yük sınırı korunarak taşındı.'),
        };
      })
      .filter((v): v is NonNullable<typeof v> => Boolean(v));

    return jsonResponse({
      summary:
        typeof data?.summary === 'string' && data.summary.trim()
          ? data.summary.trim()
          : 'Kaçırılan bloklar %70 süreye sıkıştırılarak dengeli şekilde dağıtıldı.',
      rescuedBlocks: normalized,
      source: 'ai',
    });
  } catch (err) {
    return edgeErrorResponse(err, 'Hafta kurtarma planı oluşturulamadı.');
  }
});
