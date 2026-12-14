// src/components/KvkkRightsPanel.tsx
// 6698 sayılı KVKK Madde 11 kapsamında aydınlatma özeti, JSON veri dışa aktarımı ve
// iki adımlı kalıcı hesap/veri silme bileşeni (Öğrenci, Veli, Öğretmen).

import { useState } from 'react';
import { Download, FileCheck2, ShieldCheck, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types/timecoach';
import { KVKK_DISCLOSURE_ITEMS } from '../utils/security';
import { GlassActionButton } from './GlassMotionControls';

interface KvkkRightsPanelProps {
  profile: UserProfile;
  authMode: 'supabase' | 'demo';
  isBusy: boolean;
  onExportData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export function KvkkRightsPanel({
  profile,
  authMode,
  isBusy,
  onExportData,
  onDeleteAccount,
}: KvkkRightsPanelProps) {
  const [showDisclosureDetails, setShowDisclosureDetails] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleExport = async () => {
    setIsProcessing(true);
    try {
      await onExportData();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsProcessing(true);
    try {
      await onDeleteAccount();
    } finally {
      setIsProcessing(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <section
      aria-label="KVKK ve Veri Hakları"
      className="tc-glass-panel rounded-2xl p-6 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-4 w-4 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              KVKK Aydınlatma ve Veri Haklarınız (Madde 11)
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Kişisel verilerinizin nasıl işlendiğini inceleyebilir, tüm çalışma verilerinizi
            indirebilir veya hesabınızı kalıcı olarak silebilirsiniz.
          </p>
        </div>

        <GlassActionButton
          variant="secondary"
          size="md"
          onClick={() => setShowDisclosureDetails((v) => !v)}
          aria-expanded={showDisclosureDetails}
        >
          <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          {showDisclosureDetails ? 'Aydınlatma Özetini Gizle' : 'Aydınlatma Metnini Gör'}
        </GlassActionButton>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300 space-y-1">
        <p className="font-semibold text-slate-900 dark:text-white">
          Hesap ve Veri Durumu:{' '}
          {authMode === 'demo'
            ? 'Demo Oturumu (otomatik sunucu eşitlemesi ve çevrimdışı yedekleme aktif)'
            : profile.kvkkOnayTarihi
            ? `KVKK açık rızası onaylı (${new Date(profile.kvkkOnayTarihi).toLocaleDateString('tr-TR')})`
            : 'Bulut Hesabı — KVKK Madde 11 hakları etkin'}
        </p>
        {authMode === 'demo' && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            Kişisel özel hesabınız için E-posta veya Google ile giriş yapabilir, mevcut verilerinizi ise aşağıdan JSON olarak indirebilirsiniz.
          </p>
        )}
      </div>

      {showDisclosureDetails && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {KVKK_DISCLOSURE_ITEMS.map((item) => (
            <div
              key={item.title}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <GlassActionButton
          variant="primary"
          size="md"
          disabled={isBusy || isProcessing}
          onClick={handleExport}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Verilerimi İndir (JSON)
        </GlassActionButton>

        {!confirmingDelete && (
          <GlassActionButton
            variant="danger"
            size="md"
            disabled={isBusy || isProcessing}
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Hesabımı ve Verilerimi Sil
          </GlassActionButton>
        )}
      </div>

      {confirmingDelete && (
        <div
          role="alertdialog"
          aria-labelledby="kvkk-delete-title"
          className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-3 dark:border-red-800/80 dark:bg-red-950/35"
        >
          <p
            id="kvkk-delete-title"
            className="text-xs font-semibold text-red-950 dark:text-red-100"
          >
            {authMode === 'demo'
              ? 'Demo verilerini temizleyip çıkış yapmak istediğinize emin misiniz?'
              : 'Hesabınızı, çalışma bloklarınızı, odak geçmişinizi ve bağlı anahtarlarınızı kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <GlassActionButton
              variant="danger"
              size="md"
              disabled={isBusy || isProcessing}
              onClick={handleConfirmDelete}
            >
              {isProcessing ? 'Siliniyor...' : 'Evet, Kalıcı Olarak Sil'}
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              size="md"
              disabled={isProcessing}
              onClick={() => setConfirmingDelete(false)}
            >
              Vazgeç
            </GlassActionButton>
          </div>
        </div>
      )}
    </section>
  );
}
