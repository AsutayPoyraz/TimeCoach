// src/components/ParentTrustDigestCard.tsx
// Özellik 9: "Suçluluk Yaratmayan" Veli Güven Özeti (AI Weekly Digest) + ConversationStarterBox
// + WhatsApp'ta Paylaş (<a href="wa.me/...">) ve PDF/Karne İndir.

import { useEffect, useRef, useState } from 'react';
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
  V2_DATA_UPDATED_EVENT,
} from '../lib/v2Service';
import { escapeHtml, toYmdLocal } from '../utils/academicFeatures';
import { GlassActionButton } from './GlassMotionControls';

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
  const [digestError, setDigestError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const requestSeqRef = useRef(0);

  const loadDigest = async () => {
    const reqId = ++requestSeqRef.current;
    const targetStudentId = student.ogrenciUserId;
    setLoading(true);
    setDigestError(null);
    try {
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
      if (requestSeqRef.current !== reqId) return;
      const nextDigest: WeeklyParentDigest = {
        id: `digest-${targetStudentId}-${Date.now()}`,
        studentId: targetStudentId,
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
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      setDigestError(
        err instanceof Error ? err.message : 'Haftalık güven özeti yüklenemedi.'
      );
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const cached = getCachedParentDigest();
    if (!cached || String(cached.studentId) !== String(student.ogrenciUserId)) {
      void loadDigest();
    } else {
      requestSeqRef.current += 1;
      setDigest(cached);
      setDigestError(null);
      setLoading(false);
    }

    const onV2Updated = () => {
      const nextCached = getCachedParentDigest();
      if (nextCached && String(nextCached.studentId) === String(student.ogrenciUserId)) {
        setDigest(nextCached);
      }
    };
    window.addEventListener(V2_DATA_UPDATED_EVENT, onV2Updated);
    return () => window.removeEventListener(V2_DATA_UPDATED_EVENT, onV2Updated);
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
    const safeName = escapeHtml(student.adSoyad);
    const safeDate = escapeHtml(digest.weekStart);
    const safeHighlights = digest.highlights
      .map((h) => `<li>${escapeHtml(h)}</li>`)
      .join('');
    const safeEnergy = escapeHtml(digest.energyNote);
    const safeStarter = escapeHtml(digest.conversationStarter);
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${safeName} Güven Özeti</title><style>body{font-family:system-ui,sans-serif;padding:32px;max-width:720px;margin:auto;color:#0f172a}h1{font-size:20px}li{margin:6px 0}.box{background:#f8fafc;border:1px solid #cbd5e1;padding:16px;border-radius:10px;margin-top:16px}</style></head><body><h1>${safeName} · Haftalık Güven Özeti</h1><p><strong>İstikrar Skoru:</strong> %${digest.consistencyScore} · <strong>Tarih:</strong> ${safeDate}</p><ul>${safeHighlights}</ul><div class="box"><strong>Enerji &amp; Denge:</strong><p>${safeEnergy}</p></div><div class="box"><strong>Sohbet Başlatıcısı:</strong><p>“${safeStarter}”</p></div></body></html>`;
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
      className="tc-glass-panel overflow-hidden rounded-2xl"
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
            <GlassActionButton
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void loadDigest()}
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Özeti Yenile
            </GlassActionButton>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="tc-glass-btn tc-glass-btn-emerald tc-glass-sheen inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp&apos;ta Paylaş
            </a>
            <GlassActionButton
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyText()}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              size="sm"
              onClick={handleDownloadPrintable}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Rapor İndir
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              PDF / Yazdır
            </GlassActionButton>
          </div>
        </div>

        {digestError && (
          <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
            {digestError}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
            <span>Haftalık pozitif özet hazırlanıyor...</span>
          </div>
        ) : !digest ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Özet henüz oluşturulamadı. &ldquo;Özeti Yenile&rdquo; ile tekrar deneyebilirsiniz.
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
