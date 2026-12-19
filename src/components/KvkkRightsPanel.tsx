// src/components/KvkkRightsPanel.tsx
// 6698 sayılı KVKK Madde 11 kapsamında aydınlatma özeti, JSON veri dışa aktarımı,
// doğrulanmış yedekten geri yükleme (JSON Import) ve iki adımlı kalıcı hesap silme bileşeni.

import { useRef, useState, type ChangeEvent } from 'react';
import { Download, FileCheck2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import type { UserProfile } from '../types/timecoach';
import { validateBackupImportPayload, type ValidatedBackupImport } from '../utils/advancedSuite';
import {
  BACKUP_IMPORTED_EVENT,
  getPowerSuiteAuthHeaders,
  resolvePowerSuiteLocalKey,
} from '../utils/powerSuiteSync';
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
  const [pendingImport, setPendingImport] = useState<{
    raw: unknown;
    summary: ValidatedBackupImport;
  } | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handlePickImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setImportError(null);
    setImportNotice(null);
    setPendingImport(null);
    if (!file) return;

    if (file.size > 2_000_000) {
      setImportError('Yedek dosyası en fazla 2 MB olabilir.');
      return;
    }
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const checked = validateBackupImportPayload(parsed);
      if (!checked.ok) {
        setImportError(checked.error);
        return;
      }
      setPendingImport({ raw: parsed, summary: checked });
    } catch {
      setImportError('Seçilen dosya geçerli bir JSON yedeği değil.');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setIsProcessing(true);
    setImportError(null);
    setImportNotice(null);
    try {
      if (authMode === 'supabase') {
        const headers = await getPowerSuiteAuthHeaders();
        if (!headers) {
          setImportError('Oturum doğrulaması alınamadı. Lütfen yeniden giriş yapıp tekrar deneyin.');
          return;
        }
        const res = await fetch('/api/me/import', {
          method: 'POST',
          headers,
          body: JSON.stringify({ backup: pendingImport.raw }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setImportError(typeof data?.error === 'string' ? data.error : 'Yedek geri yüklenemedi.');
          return;
        }
        const truncatedNote =
          typeof data.truncatedBlocksCount === 'number' && data.truncatedBlocksCount > 0
            ? ` (${data.truncatedBlocksCount} blok tek seferlik 60 blok sınırı nedeniyle atlandı.)`
            : '';
        const dupNote =
          typeof data.skippedDuplicateBlocksCount === 'number' && data.skippedDuplicateBlocksCount > 0
            ? ` (${data.skippedDuplicateBlocksCount} yinelenen blok atlandı.)`
            : '';
        setImportNotice(
          `Yedek geri yüklendi: ${data.restoredBlocksCount ?? 0} çalışma bloğu, ${data.restoredScopesCount ?? 0} araç alanı${
            data.updatedPrefs ? ' ve profil tercihleri' : ''
          } güncellendi.${dupNote}${truncatedNote}`
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(BACKUP_IMPORTED_EVENT));
        }
      } else {
        let localRestoredCount = 0;
        const userSuffix = profile.uid || String(profile.id);
        for (const [scope, data] of Object.entries(pendingImport.summary.powerSuiteScopes)) {
          try {
            window.localStorage.setItem(
              resolvePowerSuiteLocalKey(scope, userSuffix),
              JSON.stringify(data)
            );
            localRestoredCount += 1;
          } catch {
            // depolama kotası doluysa yoksay
          }
        }
        setImportNotice(
          `Demo modda ${localRestoredCount} araç alanı yerel olarak geri yüklendi (${pendingImport.summary.summaryText}).`
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(BACKUP_IMPORTED_EVENT));
        }
      }
      setPendingImport(null);
    } catch {
      setImportError('Geri yükleme isteği sırasında bir bağlantı hatası oluştu.');
    } finally {
      setIsProcessing(false);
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
            indirebilir, önceki JSON yedeğinizi geri yükleyebilir veya hesabınızı kalıcı olarak silebilirsiniz.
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

      {importError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/35 dark:text-red-200">
          {importError}
        </p>
      )}

      {importNotice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {importNotice}
        </p>
      )}

      {pendingImport && (
        <div className="rounded-xl border border-sky-300 bg-sky-50/80 p-4 space-y-2.5 text-xs dark:border-sky-500/40 dark:bg-sky-950/30">
          <p className="font-semibold text-sky-950 dark:text-sky-100">
            Geri Yükleme Önizlemesi: {pendingImport.summary.summaryText}
          </p>
          {pendingImport.summary.droppedFieldsCount > 0 && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Güvenlik gereği {pendingImport.summary.droppedFieldsCount} hesap/yetki alanı yok sayıldı.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <GlassActionButton
              variant="emerald"
              size="sm"
              disabled={isBusy || isProcessing}
              onClick={() => void handleConfirmImport()}
            >
              {isProcessing ? 'Geri Yükleniyor...' : 'Onayla ve Geri Yükle'}
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              size="sm"
              disabled={isProcessing}
              onClick={() => setPendingImport(null)}
            >
              Vazgeç
            </GlassActionButton>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        onChange={(e) => void handlePickImportFile(e)}
      />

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

        <GlassActionButton
          variant="secondary"
          size="md"
          disabled={isBusy || isProcessing}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Yedekten Geri Yükle (JSON)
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
