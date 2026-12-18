// src/components/RewardProgressWallet.tsx
// Özellik 11: Öğrenci XP Cüzdanı ve Ödül Havuzu ilerleme kartı (/program & /profil).

import { useEffect, useState } from 'react';
import { Award, CheckCircle2, ChevronDown, ChevronUp, Gift, Sparkles } from 'lucide-react';
import type { FamilyRewardItem } from '../types/timecoach';
import {
  V2_DATA_UPDATED_EVENT,
  listFamilyRewards,
  updateFamilyRewardStatus,
} from '../lib/v2Service';
import { GlassActionButton } from './GlassMotionControls';

interface RewardProgressWalletProps {
  xpTotal: number;
  studentId?: string | number;
  celebratedMilestoneIds?: string[];
  compact?: boolean;
}

export function RewardProgressWallet({
  xpTotal,
  studentId,
  celebratedMilestoneIds = [],
  compact = false,
}: RewardProgressWalletProps) {
  const [rewards, setRewards] = useState<FamilyRewardItem[]>(() =>
    listFamilyRewards(studentId)
  );
  const [expanded, setExpanded] = useState(!compact);

  useEffect(() => {
    setRewards(listFamilyRewards(studentId));
    const syncRewards = () => setRewards(listFamilyRewards(studentId));
    window.addEventListener(V2_DATA_UPDATED_EVENT, syncRewards);
    window.addEventListener('storage', syncRewards);
    return () => {
      window.removeEventListener(V2_DATA_UPDATED_EVENT, syncRewards);
      window.removeEventListener('storage', syncRewards);
    };
  }, [studentId]);

  const handleClaim = (rewardId: string) => {
    updateFamilyRewardStatus(rewardId, 'claimed');
    setRewards(listFamilyRewards(studentId));
  };

  const nextReward =
    rewards.find((r) => r.status === 'active') ?? rewards[0] ?? null;
  const nextPct = nextReward
    ? Math.min(100, Math.round((xpTotal / Math.max(1, nextReward.requiredXp)) * 100))
    : 0;
  const canClaimNext =
    Boolean(nextReward) &&
    nextReward?.status === 'active' &&
    xpTotal >= (nextReward?.requiredXp ?? 0);

  return (
    <section
      aria-label="XP ve Ödül Cüzdanım"
      className="tc-glass-panel rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <Gift className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            XP &amp; Aile Ödül Cüzdanı
          </h2>
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono-tabular text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {xpTotal} XP
          </span>
          {celebratedMilestoneIds.length > 0 && (
            <span className="font-mono-tabular text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              · {celebratedMilestoneIds.length} Veli Kutlaması
            </span>
          )}
          {compact && nextReward && !expanded && (
            <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
              Sonraki: <strong className="font-semibold text-slate-900 dark:text-white">{nextReward.title}</strong> ({nextPct}%)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {compact && nextReward && !expanded && canClaimNext && (
            <GlassActionButton
              type="button"
              variant="emerald"
              size="xs"
              onClick={() => handleClaim(nextReward.id)}
            >
              <Award className="h-3 w-3" aria-hidden="true" />
              Ödülü Talep Et
            </GlassActionButton>
          )}
          {compact && (
            <GlassActionButton
              type="button"
              variant="secondary"
              size="xs"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  Daralt
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  Ödülleri Gör ({rewards.length})
                </>
              )}
            </GlassActionButton>
          )}
        </div>
      </div>

      {!compact && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Kanıtlı odak oturumları ve SM-2 tekrarlarıyla XP kazan, veli ödüllerini aç.
        </p>
      )}

      {expanded && (
      <div className="grid gap-3 sm:grid-cols-2">
        {rewards.slice(0, compact ? 4 : 6).map((reward) => {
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
                  <GlassActionButton
                    type="button"
                    variant="emerald"
                    size="xs"
                    disabled={!canClaim}
                    onClick={() => handleClaim(reward.id)}
                  >
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {canClaim ? 'Ödülü Talep Et' : `${reward.requiredXp - xpTotal} XP Kaldı`}
                  </GlassActionButton>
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
      )}
    </section>
  );
}
