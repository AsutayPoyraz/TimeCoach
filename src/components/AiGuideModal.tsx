// src/components/AiGuideModal.tsx
// "AI Rehber" doğal dil takvim düzenleme sohbet penceresi.

import { useEffect, useState, type FormEvent } from 'react';
import { Send, Settings, X } from 'lucide-react';
import type { ApiConnectionInfo, GuideMessage } from '../types/timecoach';
import { AI_PROVIDER_CATALOG } from '../utils/aiCatalog';

interface AiGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeAiConnection: ApiConnectionInfo | null;
  messages: GuideMessage[];
  isBusy: boolean;
  onSendMessage: (message: string) => Promise<void>;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  'Salı günlerini biraz hafiflet',
  'Matematik bloklarını sabaha al',
  'Bugüne 30 dk Fizik tekrarı ekle',
];

export function AiGuideModal({
  isOpen,
  onClose,
  activeAiConnection,
  messages,
  isBusy,
  onSendMessage,
  onOpenSettings,
}: AiGuideModalProps) {
  const [input, setInput] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeAiConnection || !input.trim() || isBusy) return;
    const text = input.trim();
    setInput('');
    await onSendMessage(text);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-guide-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-sky-500" />
        {/* Başlık */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div>
            <h2
              id="ai-guide-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              AI Rehber
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {activeAiConnection
                ? `Bağlı sağlayıcı: ${AI_PROVIDER_CATALOG[activeAiConnection.saglayici].name} (${activeAiConnection.maskeliAnahtar})`
                : 'Doğal dille haftalık takvimini doğrudan düzenle'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="AI Rehber penceresini kapat"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 min-h-[40px] min-w-[40px] text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sağlayıcı bağlı değilse nazik devre dışı uyarısı */}
        {!activeAiConnection ? (
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-950/25">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200/80">
                AI Rehber ile programını doğal dil komutlarıyla düzenleyebilmek için Profilim ekranındaki &ldquo;AI Sağlayıcı Bağlantısı&rdquo; bölümünden Gemini, Groq veya NVIDIA Build anahtarını ekleyebilirsin.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-950 active:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:bg-sky-800 dark:hover:bg-sky-900 dark:active:bg-sky-950 dark:focus-visible:ring-sky-400"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                Ayarlara Git
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mesaj alanı */}
            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-5 py-4 dark:bg-[#07090d]">
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Takviminde yapmak istediğin değişikliği yaz veya aşağıdaki örneklerden birini seç:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={isBusy}
                        onClick={() => onSendMessage(prompt)}
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-sky-500/60 disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'ml-4 sm:ml-8 bg-sky-800 text-white'
                        : 'mr-4 sm:mr-8 border border-slate-200 bg-white text-slate-800 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-200'
                    }`}
                  >
                    <p className="leading-relaxed">{msg.text}</p>
                    {msg.appliedSummary && (
                      <p className="mt-2 border-t border-slate-100 pt-2 text-xs font-medium text-emerald-700 dark:border-[#1f2633] dark:text-emerald-400">
                        Takvim güncellendi: {msg.appliedSummary}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Komut formu */}
            <form
              noValidate
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-[#1f2633] dark:bg-[#11161f]"
            >
              <label htmlFor="ai-guide-input" className="sr-only">
                Takvim düzenleme komutu
              </label>
              <input
                id="ai-guide-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isBusy}
                placeholder="Örn: Salı günlerini biraz hafiflet"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:disabled:bg-[#0a0d12]"
              />
              <button
                type="submit"
                disabled={isBusy || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 disabled:opacity-50 min-h-[40px]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {isBusy ? 'Uygulanıyor...' : 'Uygula'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
