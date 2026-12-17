// src/components/RewardPoolManager.tsx
// Özellik 11: Veli tarafı Ödül Havuzu & Teslim Yönetimi (family_rewards).

import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Gift, Plus } from 'lucide-react';
import type { FamilyRewardItem } from '../types/timecoach';
import {
  V2_DATA_UPDATED_EVENT,
  createFamilyReward,
  listFamilyRewards,
  updateFamilyRewardStatus,
} from '../lib/v2Service';
import { GlassActionButton } from './GlassMotionControls';

interface RewardPoolManagerProps {
  parentId: string | number;
  studentId: string | number;
  studentName: string;
}

export function RewardPoolManager({
  parentId,
  studentId,
  studentName,
}: RewardPoolManagerProps) {
  const [rewards, setRewards] = useState<FamilyRewardItem[]>(() =>
    listFamilyRewards(studentId)
  );
  const [title, setTitle] = useState('');
  const [requiredXp, setRequiredXp] = useState(200);
  const [error, setError] = useState<string | null>(null);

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

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Lütfen ödül adını yazın (örn. Sinema bileti veya Hafta sonu piknik).');
      return;
    }
    const parsedXp = Number(requiredXp);
    if (!Number.isFinite(parsedXp) || parsedXp < 50 || parsedXp > 5000) {
      setError('Gerekli XP değeri 50 ile 5000 arasında olmalıdır.');
      return;
    }
    createFamilyReward({
      parentId,
      studentId,
      title,
      requiredXp: Math.round(parsedXp),
    });
    setRewards(listFamilyRewards(studentId));
    setTitle('');
    setRequiredXp(200);
  };

  const handleMarkFulfilled = (rewardId: string) => {
    updateFamilyRewardStatus(rewardId, 'fulfilled');
    setRewards(listFamilyRewards(studentId));
  };

  return (
    <section
      aria-label="Aile Ödül Havuzu Yönetimi"
      className="tc-glass-panel rounded-2xl p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Aile Ödül Havuzu · {studentName}
          </h2>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Öğrenci XP kazandıkça ödül talep edebilir
        </span>
      </div>

      <form
        noValidate
        onSubmit={handleCreate}
        className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12 sm:items-end dark:border-[#1f2633] dark:bg-[#07090d]"
      >
        <div className="sm:col-span-6">
          <label
            htmlFor="reward-title-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
          >
            Yeni Ödül Başlığı
          </label>
          <input
            id="reward-title-input"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Örn: Hafta Sonu Favori Yemeğin / Sinema"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[38px]"
          />
        </div>
        <div className="sm:col-span-3">
          <label
            htmlFor="reward-xp-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
          >
            Gerekli XP
          </label>
          <input
            id="reward-xp-input"
            type="number"
            min={50}
            max={5000}
            step={25}
            value={requiredXp}
            onChange={(e) => setRequiredXp(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 min-h-[38px]"
          />
        </div>
        <div className="sm:col-span-3">
          <GlassActionButton
            type="submit"
            variant="sky"
            size="md"
            fullWidth
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Ödül Ekle
          </GlassActionButton>
        </div>
        {error && (
          <p role="alert" className="sm:col-span-12 text-xs font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1f2633] dark:border-[#1f2633]">
        {rewards.map((reward) => (
          <div
            key={reward.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs dark:bg-[#07090d]"
          >
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{reward.title}</p>
              <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                Hedef: {reward.requiredXp} XP
              </p>
            </div>
            <div className="flex items-center gap-2">
              {reward.status === 'active' && (
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-[#1f2633] dark:text-slate-300">
                  Biriktiriliyor
                </span>
              )}
              {reward.status === 'claimed' && (
                <>
                  <span className="rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                    Talep Edildi
                  </span>
                  <GlassActionButton
                    type="button"
                    variant="emerald"
                    size="xs"
                    onClick={() => handleMarkFulfilled(reward.id)}
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Teslim Edildi İşaretle
                  </GlassActionButton>
                </>
              )}
              {reward.status === 'fulfilled' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Teslim Edildi
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
