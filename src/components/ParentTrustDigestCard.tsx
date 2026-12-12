// src/components/ParentTrustDigestCard.tsx
// Özellik 9: "Suçluluk Yaratmayan" Veli Güven Özeti (AI Weekly Digest) + ConversationStarterBox
// + WhatsApp'ta Paylaş (<a href="wa.me/...">) ve PDF/Karne İndir.

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HeartHandshake,
  Loader2,
  MessageCircleHeart,
  Printer,
  RefreshCw,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { ParentStudentSummary, WeeklyParentDigest } from '../types/timecoach';
import {
  callParentDigestAi,
  getCachedParentDigest,
  saveCachedParentDigest,
} from '../lib/v2Service';
import { toYmdLocal } from '../utils/academicFeatures';

interface ParentTrustDigestCardProps {
  student: ParentStudentSummary;
  preferEdge?: boolean;
}

export function ConversationStarterBox({ starter }: { starter: string }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4 space-y-1.5 dark:border-amber-500/35 dark:bg-amber-950/20">
      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
        <MessageCircleHeart className="h-4 w-4" aria-hidden="true" />
        Akşam Yemeği Sohbet Başlatıcısı
      </p>
      <p className="text-xs italic leading-relaxed text-amber-950 dark:text-amber-100">
        &ldquo;{starter}&rdquo;
      </p>
    </div>
  );
}

export function ParentTrustDigestCard({
  student,
  preferEdge = false,
}: ParentTrustDigestCardProps) {
  const [digest, setDigest] = useState<WeeklyParentDigest | null>(() => {
    const cached = getCachedParentDigest();
    if (cached && String(cached.studentId) === String(student.ogrenciUserId)) {
      return cached;
    }
    return null;
  });
  const [source, setSource] = useState<'ai' | 'fallback'>('ai');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadDigest = async () => {
    setLoading(true);
    const res = await callParentDigestAi({
      studentName: student.adSoyad,
      completedSessions: student.tamamlananOturumSayisi,
      totalMinutes: student.toplamOdakDakika,
      topSubject: student.haftalikBloklar[0]?.dersAdi ?? 'Matematik',
      energySummary:
        student.dikkatTrendi === 'iyilesiyor'
          ? 'Odak istikrarı yükseliyor'
          : 'Dengeli çalışma temposu',
      preferEdge,
    });
    const nextDigest: WeeklyParentDigest = {
      id: `digest-${student.ogrenciUserId}-${Date.now()}`,
      studentId: student.ogrenciUserId,
      weekStart: toYmdLocal(new Date()),
      consistencyScore: res.consistencyScore,
      highlights: res.highlights,
      energyNote: res.energyNote,
      conversationStarter: res.conversationStarter,
      createdAt: new Date().toISOString(),
    };
    setDigest(nextDigest);
    setSource(res.source);
    saveCachedParentDigest(nextDigest);
    setLoading(false);
  };

  useEffect(() => {
    const cached = getCachedParentDigest();
    if (!cached || String(cached.studentId) !== String(student.ogrenciUserId)) {
      void loadDigest();
    } else {
      setDigest(cached);
    }
  }, [student.ogrenciUserId]);

  const shareText = digest
    ? `TimeCoach Haftalık Güven Özeti (${student.adSoyad})\nİstikrar Skoru: %${digest.consistencyScore}\nÖne Çıkanlar:\n- ${digest.highlights.join('\n- ')}\nDuygu & Enerji: ${digest.energyNote}`
    : '';
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyText = async () => {
    if (!shareText) return;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // yoksay
    }
  };

  const handleDownloadPrintable = () => {
    if (!digest) return;
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${student.adSoyad} Güven Özeti</title><style>body{font-family:system-ui,sans-serif;padding:32px;max-width:720px;margin:auto;color:#0f172a}h1{font-size:20px}li{margin:6px 0}.box{background:#f8fafc;border:1px solid #cbd5e1;padding:16px;border-radius:10px;margin-top:16px}</style></head><body><h1>${student.adSoyad} · Haftalık Güven Özeti</h1><p><strong>İstikrar Skoru:</strong> %${digest.consistencyScore} · <strong>Tarih:</strong> ${digest.weekStart}</p><ul>${digest.highlights.map((h) => `<li>${h}</li>`).join('')}</ul><div class="box"><strong>Enerji &amp; Denge:</strong><p>${digest.energyNote}</p></div><div class="box"><strong>Sohbet Başlatıcısı:</strong><p>“${digest.conversationStarter}”</p></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecoach-guven-ozeti-${digest.weekStart}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Veli Haftalık Güven Özeti"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#11161f]"
    >
      <div className="h-[2px] w-full bg-emerald-500" aria-hidden="true" />
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              Suçluluk Yaratmayan Veli Güven Özeti
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
              {student.adSoyad} · Haftalık Çaba ve İlerleme Özeti
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadDigest()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Özeti Yenile
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp&apos;ta Paylaş
            </a>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPrintable}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Rapor İndir
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              PDF / Yazdır
            </button>
          </div>
        </div>

        {loading || !digest ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
            <span>Haftalık pozitif özet hazırlanıyor...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-12">
              <div className="md:col-span-4 rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 flex flex-col justify-center dark:border-emerald-500/35 dark:bg-emerald-950/20">
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Haftalık İstikrar Skoru
                </p>
                <p className="mt-1 font-mono-tabular text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                  %{digest.consistencyScore}
                </p>
                <p className="mt-1 text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
                  {source === 'fallback' ? 'Yerel Güven Analizi' : 'AI Koç Haftalık Sentezi'}
                </p>
              </div>

              <div className="md:col-span-8 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  Bu Haftanın Çaba Başlıkları
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                  {digest.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    Enerji &amp; Denge Notu:
                  </strong>{' '}
                  {digest.energyNote}
                </p>
              </div>
            </div>

            <ConversationStarterBox starter={digest.conversationStarter} />
          </div>
        )}
      </div>
    </section>
  );
}
