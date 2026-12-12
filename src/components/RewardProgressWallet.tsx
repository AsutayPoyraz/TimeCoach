// src/components/RewardProgressWallet.tsx
// Özellik 11: Öğrenci XP Cüzdanı ve Ödül Havuzu ilerleme kartı (/program & /profil).

import { useState } from 'react';
import { Award, CheckCircle2, Gift, Sparkles } from 'lucide-react';
import type { FamilyRewardItem } from '../types/timecoach';
import { listFamilyRewards, updateFamilyRewardStatus } from '../lib/v2Service';

interface RewardProgressWalletProps {
  xpTotal: number;
  compact?: boolean;
}

export function RewardProgressWallet({
  xpTotal,
  compact = false,
}: RewardProgressWalletProps) {
  const [rewards, setRewards] = useState<FamilyRewardItem[]>(() => listFamilyRewards());

  const handleClaim = (rewardId: string) => {
    const updated = updateFamilyRewardStatus(rewardId, 'claimed');
    setRewards(updated);
  };

  return (
    <section
      aria-label="XP ve Ödül Cüzdanım"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              XP &amp; Aile Ödül Cüzdanı
            </h2>
            {!compact && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Kanıtlı odak oturumları ve SM-2 tekrarlarıyla XP kazan, veli ödüllerini aç.
              </p>
            )}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 font-mono-tabular text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {xpTotal} XP
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {rewards.slice(0, compact ? 2 : 6).map((reward) => {
          const pct = Math.min(100, Math.round((xpTotal / Math.max(1, reward.requiredXp)) * 100));
          const canClaim = reward.status === 'active' && xpTotal >= reward.requiredXp;
          return (
            <div
              key={reward.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {reward.title}
                </p>
                <span className="font-mono-tabular text-[11px] font-bold text-sky-800 dark:text-sky-300 shrink-0">
                  {reward.requiredXp} XP
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                <div
                  className={`h-full transition-all duration-300 ${
                    pct >= 100
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-amber-500 dark:bg-amber-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                  %{pct} tamamlandı
                </span>
                {reward.status === 'active' ? (
                  <button
                    type="button"
                    disabled={!canClaim}
                    onClick={() => handleClaim(reward.id)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {canClaim ? 'Ödülü Talep Et' : `${reward.requiredXp - xpTotal} XP Kaldı`}
                  </button>
                ) : reward.status === 'claimed' ? (
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    Veli Onayı Bekliyor
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Teslim Edildi
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
