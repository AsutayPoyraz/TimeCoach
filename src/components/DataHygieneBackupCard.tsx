// src/components/DataHygieneBackupCard.tsx
// #8 Veri Temizliği (Mükerrer Kayıtlar) & Otomatik Yedek Hatırlatıcısı

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import type { StudyBlock, TrialExamRecord } from '../types/timecoach';
import {
  computeBackupFreshness,
  findDuplicateBlocks,
  findDuplicateExams,
} from '../utils/featurePack8';
import { GlassActionButton } from './GlassMotionControls';

export function DataHygieneAndBackupCard({
  userKey,
  blocks = [],
  exams = [],
  onDeleteBlock,
  onDeleteExam,
  onExportBackup,
}: {
  userKey: string;
  blocks?: StudyBlock[];
  exams?: TrialExamRecord[];
  onDeleteBlock?: (blockId: number) => Promise<void>;
  onDeleteExam?: (examId: string) => void;
  onExportBackup?: () => Promise<void>;
}) {
  const backupKey = `timecoach_last_backup_at_v1_${userKey}`;
  const [lastBackupIso, setLastBackupIso] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(backupKey);
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const backupEventFiredRef = useRef(false);

  useEffect(() => {
    const refresh = () => {
      backupEventFiredRef.current = true;
      try {
        setLastBackupIso(window.localStorage.getItem(backupKey));
      } catch {
        setLastBackupIso(null);
      }
    };
    try {
      setLastBackupIso(window.localStorage.getItem(backupKey));
    } catch {
      setLastBackupIso(null);
    }
    window.addEventListener('timecoach-backup-exported', refresh);
    return () => window.removeEventListener('timecoach-backup-exported', refresh);
  }, [backupKey]);

  const dupExams = useMemo(() => findDuplicateExams(exams), [exams]);
  const dupBlocks = useMemo(() => findDuplicateBlocks(blocks), [blocks]);
  const freshness = useMemo(
    () => computeBackupFreshness(lastBackupIso),
    [lastBackupIso]
  );

  const totalDupCount = dupExams.length + dupBlocks.length;

  const handleCleanupDuplicates = async () => {
    if (totalDupCount === 0) return;
    setBusy(true);
    setNotice(null);
    let removedBlocks = 0;
    let removedExams = 0;
    try {
      if (onDeleteBlock) {
        for (const b of dupBlocks) {
          await onDeleteBlock(b.blockId);
          removedBlocks += 1;
        }
      }
      if (onDeleteExam) {
        for (const ex of dupExams) {
          onDeleteExam(ex.id);
          removedExams += 1;
        }
      }
      setNoticeTone('success');
      setNotice(
        `${removedBlocks} mükerrer blok ve ${removedExams} mükerrer deneme kaydı güvenle temizlendi.`
      );
    } catch {
      setNoticeTone('error');
      setNotice('Bazı mükerrer kayıtlar silinemedi; sayfayı yenileyip tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickBackup = async () => {
    if (!onExportBackup) return;
    setBusy(true);
    setNotice(null);
    backupEventFiredRef.current = false;
    try {
      await onExportBackup();
      if (!backupEventFiredRef.current) {
        setNoticeTone('error');
        setNotice('Yedek dosyası oluşturulamadı.');
        return;
      }
      setNoticeTone('success');
      setNotice('Tam veri yedeğin JSON olarak indirildi ve yedekleme tarihi güncellendi.');
    } catch {
      setNoticeTone('error');
      setNotice('Yedek dosyası oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const freshnessBadgeCls =
    freshness.status === 'guncel'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
      : freshness.status === 'yaklasiyor'
        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
        : 'bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200';

  return (
    <section
      aria-label="Veri temizliği ve yedek hatırlatıcısı"
      data-testid="data-hygiene-backup-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Veri Sağlığı &amp; Yedek Hatırlatıcısı
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Mükerrer blok/deneme kayıtlarını temizler ve düzenli JSON yedeklemeni hatırlatır.
          </p>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${freshnessBadgeCls}`}>
          {freshness.status === 'guncel'
            ? 'Yedek Güncel'
            : freshness.status === 'gecikmis'
              ? 'Yedek Önerilir'
              : 'Yedek Durumu'}
        </span>
      </div>

      <div className={`grid gap-3 ${onDeleteBlock || onDeleteExam ? 'sm:grid-cols-2' : ''} text-xs`}>
        {(onDeleteBlock || onDeleteExam) && (
          <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 flex flex-col justify-between gap-2.5 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div>
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                Mükerrer Kayıt Taraması
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {totalDupCount === 0
                  ? 'Tüm çalışma blokların ve denemelerin temiz; mükerrer kayıt bulunmadı.'
                  : `${dupBlocks.length} mükerrer çalışma bloğu ve ${dupExams.length} mükerrer deneme tespit edildi.`}
              </p>
            </div>
            {totalDupCount > 0 && (
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                disabled={busy}
                onClick={() => void handleCleanupDuplicates()}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Temizleniyor...' : `Mükerrerleri Temizle (${totalDupCount})`}
              </GlassActionButton>
            )}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 flex flex-col justify-between gap-2.5 dark:border-[#1f2633] dark:bg-[#07090d]">
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              Düzenli Yedek Durumu
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{freshness.label}</p>
          </div>
          {onExportBackup && (
            <GlassActionButton
              type="button"
              variant="primary"
              size="xs"
              disabled={busy}
              onClick={() => void handleQuickBackup()}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Hazırlanıyor...' : 'Hemen Yedek Al (.json)'}
            </GlassActionButton>
          )}
        </div>
      </div>

      {notice && (
        <p
          role={noticeTone === 'error' ? 'alert' : 'status'}
          className={`text-xs font-semibold ${
            noticeTone === 'error'
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice}
        </p>
      )}
    </section>
  );
}
