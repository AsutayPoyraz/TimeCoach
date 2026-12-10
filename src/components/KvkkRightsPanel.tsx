// src/components/KvkkRightsPanel.tsx
// 6698 sayılı KVKK Madde 11 kapsamında aydınlatma özeti, JSON veri dışa aktarımı ve
// iki adımlı kalıcı hesap/veri silme bileşeni (Öğrenci, Veli, Öğretmen).

import { useState } from 'react';
import { Download, FileCheck2, ShieldCheck, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types/timecoach';
import { KVKK_DISCLOSURE_ITEMS } from '../utils/security';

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
      className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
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

        <button
          type="button"
          onClick={() => setShowDisclosureDetails((v) => !v)}
          aria-expanded={showDisclosureDetails}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          {showDisclosureDetails ? 'Aydınlatma Özetini Gizle' : 'Aydınlatma Metnini Gör'}
        </button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
        <p className="font-semibold text-slate-900 dark:text-white">
          Gizlilik Durumu:{' '}
          {authMode === 'demo'
            ? 'Yerel Demo Oturumu (sunucuya kişisel veri yazılmaz)'
            : profile.kvkkOnayTarihi
            ? `KVKK açık rızası onaylı (${new Date(profile.kvkkOnayTarihi).toLocaleDateString('tr-TR')})`
            : 'Aktif hesap — KVKK Madde 11 hakları etkin'}
        </p>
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
        <button
          type="button"
          disabled={isBusy || isProcessing}
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-950 active:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 dark:focus-visible:ring-sky-400 disabled:opacity-60 min-h-[40px]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Verilerimi İndir (JSON)
        </button>

        {!confirmingDelete && (
          <button
            type="button"
            disabled={isBusy || isProcessing}
            onClick={() => setConfirmingDelete(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70 disabled:opacity-60 min-h-[40px]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Hesabımı ve Verilerimi Sil
          </button>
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
            <button
              type="button"
              disabled={isBusy || isProcessing}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-800 px-4 py-2 text-xs font-semibold text-white hover:bg-red-900 active:bg-red-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-60 min-h-[40px]"
            >
              {isProcessing ? 'Siliniyor...' : 'Evet, Kalıcı Olarak Sil'}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setConfirmingDelete(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500 min-h-[40px]"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
