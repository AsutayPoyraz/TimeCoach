// src/components/ParentTeacherExpansionNextTools.tsx
// Veli, Öğretmen ve Ortak Çevrimdışı Senkronizasyon araçları (yeni 12 özellik paketinden):
// #6 ParentExamPrepChecklistCard: Sınav Hazırlık & Ev Desteği Kontrol Listesi
// #7 TermReflectionCard: Dönem Sonu Ortak Değerlendirme Kartı
// #8 AssignmentRubricBuilderCard: Ödev Rubriği & Hızlı Geri Bildirim Şablonları
// #9 CoachingPrescriptionCard: Öğrenciye / Sınıfa Koçluk Reçetesi Atama
// #10 BalancedStudyGroupsCard: Dengeli Etüt / Çalışma Grubu Oluşturucu
// #11 OfflineSyncStatusPill: Çevrimdışı Senkronizasyon Göstergesi & Tekrar Dene Kontrolü

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  CheckSquare,
  ClipboardCheck,
  Copy,
  FileHeart,
  RefreshCw,
  Users2,
  WifiOff,
} from 'lucide-react';
import type { ClassGroupSummary, TeacherStudentDetail } from '../types/timecoach';
import {
  COACHING_PRESCRIPTION_PACKS,
  DEFAULT_EXAM_PREP_CHECKLIST,
  RUBRIC_FEEDBACK_TEMPLATES,
  type ExamPrepCheckItem,
  type RubricScores,
  type TermReflectionEntry,
  buildBalancedStudyGroups,
  buildPrescriptionSchedule,
  computeChecklistProgress,
  computeRubricScore,
  formatRubricFeedbackText,
  summarizeOfflineSyncStatus,
  summarizeTermReflections,
} from '../utils/expansionSuiteNext12';
import {
  OFFLINE_QUEUE_CHANGED_EVENT,
  readOfflineQueue,
  removeOfflineMutation,
} from '../utils/offlineSyncQueue';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import {
  fetchPowerSuiteScopeResult,
  getPowerSuiteAuthHeaders,
  savePowerSuiteScope,
} from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// #6 Veli Sınav Hazırlık & Ev Desteği Kontrol Listesi
// ===========================================================================

export function ParentExamPrepChecklistCard({ userKey }: { userKey: string }) {
  const storageKey = `timecoach_exam_prep_checklist_v1_${userKey}`;
  const [items, setItems] = useState<ExamPrepCheckItem[]>(() =>
    readPowerJson<ExamPrepCheckItem[]>(storageKey, DEFAULT_EXAM_PREP_CHECKLIST)
  );
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setItems(readPowerJson<ExamPrepCheckItem[]>(storageKey, DEFAULT_EXAM_PREP_CHECKLIST));
    void fetchPowerSuiteScopeResult<ExamPrepCheckItem[]>(
      'exam_prep_checklist',
      storageKey,
      DEFAULT_EXAM_PREP_CHECKLIST
    ).then((result) => {
      if (
        !active ||
        userMutatedRef.current ||
        !result.found ||
        !Array.isArray(result.data) ||
        result.data.length === 0
      ) {
        return;
      }
      writePowerJson(storageKey, result.data);
      setItems(result.data);
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const progress = useMemo(() => computeChecklistProgress(items), [items]);

  const toggle = (id: string) => {
    const next = items.map((i) => (i.id === id ? { ...i, done: !i.done } : i));
    userMutatedRef.current = true;
    setItems(next);
    void savePowerSuiteScope('exam_prep_checklist', storageKey, next);
  };

  return (
    <section
      aria-label="Sınav hazırlık ve ev desteği kontrol listesi"
      data-testid="parent-exam-prep-checklist"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Sınav Hazırlık &amp; Ev Desteği Listesi
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Belge, uyku, beslenme ve destekleyici iletişim adımlarını birlikte işaretleyin.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
          {progress.doneCount}/{progress.totalCount} (%{progress.pct})
        </span>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${progress.pct}%` }}
        />
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggle(item.id)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span
                className={
                  item.done
                    ? 'line-through text-slate-400 dark:text-slate-500'
                    : 'text-slate-800 dark:text-slate-200'
                }
              >
                {item.label}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ===========================================================================
// #7 Dönem Sonu Ortak Değerlendirme Kartı
// ===========================================================================

export function TermReflectionCard({ userKey }: { userKey: string }) {
  const storageKey = `timecoach_term_reflections_v1_${userKey}`;
  const [entries, setEntries] = useState<TermReflectionEntry[]>(() =>
    readPowerJson<TermReflectionEntry[]>(storageKey, [])
  );
  const [donemAdi, setDonemAdi] = useState('1. Dönem Sonu');
  const [iyiGiden, setIyiGiden] = useState('');
  const [zorlanilan, setZorlanilan] = useState('');
  const [gelecekHedef, setGelecekHedef] = useState('');
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setEntries(readPowerJson<TermReflectionEntry[]>(storageKey, []));
    void fetchPowerSuiteScopeResult<TermReflectionEntry[]>('term_reflections', storageKey, []).then(
      (result) => {
        if (!active || userMutatedRef.current || !result.found || !Array.isArray(result.data)) return;
        writePowerJson(storageKey, result.data);
        setEntries(result.data);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const summary = useMemo(() => summarizeTermReflections(entries), [entries]);

  const persist = (next: TermReflectionEntry[]) => {
    userMutatedRef.current = true;
    setEntries(next);
    void savePowerSuiteScope('term_reflections', storageKey, next);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!iyiGiden.trim() && !gelecekHedef.trim()) return;
    persist([
      {
        id: `ref-${Date.now()}`,
        donemAdi: donemAdi.trim() || 'Dönem Değerlendirmesi',
        iyiGiden: iyiGiden.trim(),
        zorlanilan: zorlanilan.trim(),
        gelecekHedef: gelecekHedef.trim(),
        studentSigned: false,
        parentSigned: true,
        updatedAt: new Date().toISOString(),
      },
      ...entries,
    ]);
    setIyiGiden('');
    setZorlanilan('');
    setGelecekHedef('');
  };

  return (
    <section
      aria-label="Dönem sonu ortak değerlendirme kartı"
      data-testid="term-reflection-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileHeart className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Dönem Sonu Ortak Değerlendirme
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Veli ve öğrenci birlikte iyi giden alışkanlıkları ve yeni dönem hedefini kaydedin.
          </p>
        </div>
        <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
          {summary.total} kayıt · {summary.bothSignedCount} ortak onaylı
        </span>
      </div>

      <form onSubmit={handleSave} className="grid gap-2.5 sm:grid-cols-2 text-xs">
        <input
          value={donemAdi}
          onChange={(e) => setDonemAdi(e.target.value)}
          placeholder="Dönem adı (ör. 1. Ara Tatil)"
          aria-label="Dönem adı"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={iyiGiden}
          onChange={(e) => setIyiGiden(e.target.value)}
          placeholder="En iyi giden alışkanlık..."
          aria-label="En iyi giden alışkanlık"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={zorlanilan}
          onChange={(e) => setZorlanilan(e.target.value)}
          placeholder="Zorlanılan an / ders..."
          aria-label="Zorlanılan an"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          value={gelecekHedef}
          onChange={(e) => setGelecekHedef(e.target.value)}
          placeholder="Gelecek dönem tek hedef..."
          aria-label="Gelecek dönem tek hedef"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <div className="sm:col-span-2 flex justify-end">
          <GlassActionButton type="submit" variant="primary" size="xs">
            Değerlendirmeyi Kaydet
          </GlassActionButton>
        </div>
      </form>

      {entries.length > 0 && (
        <div className="space-y-2">
          {entries.slice(0, 3).map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-white/75 p-3 text-xs space-y-1 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-slate-900 dark:text-white">{entry.donemAdi}</strong>
                <button
                  type="button"
                  onClick={() =>
                    persist(
                      entries.map((it) =>
                        it.id === entry.id ? { ...it, studentSigned: !it.studentSigned } : it
                      )
                    )
                  }
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    entry.studentSigned
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'bg-slate-100 text-slate-700 hover:bg-sky-50 dark:bg-[#1a2230] dark:text-slate-300'
                  }`}
                >
                  {entry.studentSigned ? 'Öğrenci Onayladı ✓' : 'Öğrenci Onayını İşaretle'}
                </button>
              </div>
              {entry.iyiGiden && <p className="text-slate-600 dark:text-slate-300">İyi giden: {entry.iyiGiden}</p>}
              {entry.zorlanilan && <p className="text-slate-600 dark:text-slate-300">Zorlanılan: {entry.zorlanilan}</p>}
              {entry.gelecekHedef && <p className="font-medium text-sky-800 dark:text-sky-300">Hedef: {entry.gelecekHedef}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #8 Ödev Rubriği & Hızlı Geri Bildirim Şablonları
// ===========================================================================

export function AssignmentRubricBuilderCard({ teacherUid }: { teacherUid: string }) {
  const storageKey = `timecoach_assignment_rubrics_v1_${teacherUid}`;
  const defaultScores: RubricScores = { dogruluk: 3, cozumYolu: 3, duzen: 4 };
  const [scores, setScores] = useState<RubricScores>(() =>
    readPowerJson<RubricScores>(storageKey, defaultScores)
  );
  const [templateIdx, setTemplateIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const userMutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    userMutatedRef.current = false;
    setScores(readPowerJson<RubricScores>(storageKey, defaultScores));
    void fetchPowerSuiteScopeResult<RubricScores>('assignment_rubrics', storageKey, defaultScores).then(
      (result) => {
        const remote = result.data;
        if (
          !active ||
          userMutatedRef.current ||
          !result.found ||
          !remote ||
          typeof remote.dogruluk !== 'number' ||
          typeof remote.cozumYolu !== 'number' ||
          typeof remote.duzen !== 'number'
        ) {
          return;
        }
        writePowerJson(storageKey, remote);
        setScores(remote);
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  const result = useMemo(() => computeRubricScore(scores), [scores]);
  const feedbackText = useMemo(
    () => formatRubricFeedbackText(scores, RUBRIC_FEEDBACK_TEMPLATES[templateIdx]),
    [scores, templateIdx]
  );

  const updateScore = (key: keyof RubricScores, val: number) => {
    userMutatedRef.current = true;
    const next = { ...scores, [key]: val };
    setScores(next);
    void savePowerSuiteScope('assignment_rubrics', storageKey, next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedbackText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // pano izni yoksa sessiz geç
    }
  };

  const rows: Array<{ key: keyof RubricScores; label: string }> = [
    { key: 'dogruluk', label: 'Doğruluk' },
    { key: 'cozumYolu', label: 'Çözüm Yolu' },
    { key: 'duzen', label: 'Düzen' },
  ];

  return (
    <section
      aria-label="Ödev rubriği ve hızlı geri bildirim oluşturucu"
      data-testid="assignment-rubric-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Ödev Rubriği &amp; Hızlı Geri Bildirim
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Kriterleri 0–4 arası seç, hazır yapıcı geri bildirim metnini kopyalayıp ödeve yapıştır.
          </p>
        </div>
        <span className="font-mono-tabular rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
          {result.score100}/100 · {result.levelLabel}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.key} className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {r.label} ({scores[r.key]}/4)
            </span>
            <div className="flex gap-1">
              {[0, 1, 2, 3, 4].map((val) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={scores[r.key] === val}
                  onClick={() => updateScore(r.key, val)}
                  className={`h-7 flex-1 rounded-lg border font-mono-tabular text-xs font-bold transition ${
                    scores[r.key] === val
                      ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-sky-50 dark:border-[#252d3d] dark:bg-[#0d1118] dark:text-white dark:hover:bg-sky-950/60'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <select
        aria-label="Hazır geri bildirim şablonu"
        value={templateIdx}
        onChange={(e) => setTemplateIdx(Number(e.target.value))}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
      >
        {RUBRIC_FEEDBACK_TEMPLATES.map((tpl, idx) => (
          <option key={tpl} value={idx}>
            {tpl}
          </option>
        ))}
      </select>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
        <span className="text-slate-700 dark:text-slate-300">{feedbackText}</span>
        <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => void handleCopy()}>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {copied ? 'Kopyalandı ✓' : 'Metni Kopyala'}
        </GlassActionButton>
      </div>
    </section>
  );
}

// ===========================================================================
// #9 Bireysel / Sınıf Çalışma Programı (Koçluk Reçetesi) Atama
// ===========================================================================

export function CoachingPrescriptionCard({
  classGroups,
  onAssignStudyBlocks,
}: {
  classGroups: ClassGroupSummary[];
  onAssignStudyBlocks?: (params: {
    grupId: number;
    targetStudentUserId?: number | null;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }) => Promise<number>;
}) {
  const [groupId, setGroupId] = useState<number>(classGroups[0]?.grupId ?? 0);
  const [studentId, setStudentId] = useState<string>('all');
  const [packId, setPackId] = useState(COACHING_PRESCRIPTION_PACKS[0].id);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (classGroups.length === 0) return;
    if (!classGroups.some((g) => g.grupId === groupId)) {
      setGroupId(classGroups[0].grupId);
      setStudentId('all');
    }
  }, [classGroups, groupId]);

  const activeGroup = classGroups.find((g) => g.grupId === groupId) ?? classGroups[0] ?? null;

  if (!activeGroup || !onAssignStudyBlocks) return null;

  const handleAssign = async () => {
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    let assignedBlocksCount = 0;
    let totalAssigned = 0;
    let totalBlocks = 0;
    try {
      const blocks = buildPrescriptionSchedule(packId, new Date().toISOString());
      totalBlocks = blocks.length;
      for (const blk of blocks) {
        totalAssigned += await onAssignStudyBlocks({
          grupId: activeGroup.grupId,
          targetStudentUserId: studentId === 'all' ? null : Number(studentId),
          dersAdi: blk.dersAdi,
          konuNotu: blk.konuNotu,
          baslangicZamani: blk.baslangicZamani,
          sureDk: blk.sureDk,
          molaDk: 10,
        });
        assignedBlocksCount += 1;
      }
      setNotice(`${totalBlocks} blokluk koçluk reçetesi başarıyla atandı (toplam ${totalAssigned} plan kaydı).`);
    } catch (err) {
      const reason =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Koçluk reçetesi atanırken bir sorun oluştu. Lütfen tekrar deneyin.';
      if (assignedBlocksCount > 0) {
        setErrorMsg(
          `${totalBlocks} bloktan ${assignedBlocksCount} tanesi atandı (${totalAssigned} kayıt); kalan bloklar eklenirken hata oluştu: ${reason}`
        );
      } else {
        setErrorMsg(reason);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Koçluk reçetesi atama"
      data-testid="coaching-prescription-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CalendarPlus className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Bireysel / Sınıf Koçluk Reçetesi Gönder
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Tek tıkla seçili öğrenciye veya tüm sınıfa 3 günlük dengeli çalışma bloğu seti tanımlayın.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-4 text-xs">
        <select
          aria-label="Reçete sınıfı"
          value={activeGroup.grupId}
          onChange={(e) => {
            setGroupId(Number(e.target.value));
            setStudentId('all');
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {classGroups.map((g) => (
            <option key={g.grupId} value={g.grupId}>{g.grupAdi}</option>
          ))}
        </select>

        <select
          aria-label="Hedef öğrenci veya tüm sınıf"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          <option value="all">Tüm Sınıf ({activeGroup.uyeler?.length ?? 0})</option>
          {(activeGroup.uyeler ?? []).map((m) => (
            <option key={m.userId} value={String(m.userId)}>{m.adSoyad}</option>
          ))}
        </select>

        <select
          aria-label="Koçluk reçetesi paketi"
          value={packId}
          onChange={(e) => setPackId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {COACHING_PRESCRIPTION_PACKS.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>

        <GlassActionButton type="button" variant="primary" size="xs" disabled={busy} onClick={() => void handleAssign()}>
          {busy ? 'Atanıyor...' : 'Reçeteyi Ata'}
        </GlassActionButton>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
          {errorMsg}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}
    </section>
  );
}

// ===========================================================================
// #10 Dengeli Etüt / Çalışma Grubu Oluşturucu
// ===========================================================================

export function BalancedStudyGroupsCard({
  classGroups,
  studentDetailsById = {},
}: {
  classGroups: ClassGroupSummary[];
  studentDetailsById?: Record<number, TeacherStudentDetail | undefined>;
}) {
  const [groupId, setGroupId] = useState<number>(classGroups[0]?.grupId ?? 0);
  const [bucketCount, setBucketCount] = useState<number>(2);

  useEffect(() => {
    if (classGroups.length === 0) return;
    if (!classGroups.some((g) => g.grupId === groupId)) {
      setGroupId(classGroups[0].grupId);
    }
  }, [classGroups, groupId]);

  const activeGroup = classGroups.find((g) => g.grupId === groupId) ?? classGroups[0] ?? null;

  const balanced = useMemo(() => {
    if (!activeGroup) return [];
    const scores: Record<number, number> = {};
    for (const m of activeGroup.uyeler ?? []) {
      scores[m.userId] = studentDetailsById[m.userId]?.toplamOdakDakika ?? 0;
    }
    return buildBalancedStudyGroups(activeGroup.uyeler ?? [], scores, bucketCount);
  }, [activeGroup, bucketCount, studentDetailsById]);

  if (!activeGroup) return null;

  return (
    <section
      aria-label="Dengeli çalışma grubu oluşturucu"
      data-testid="balanced-study-groups-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users2 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Dengeli Etüt / Çalışma Grubu Oluşturucu
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Öğrencileri haftalık odak ritmine göre yılan dağıtım yöntemiyle dengeli gruplara ayırır.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <select
            aria-label="Gruplanacak sınıf"
            value={activeGroup.grupId}
            onChange={(e) => setGroupId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {classGroups.map((g) => (
              <option key={g.grupId} value={g.grupId}>{g.grupAdi}</option>
            ))}
          </select>
          <select
            aria-label="Grup sayısı"
            value={bucketCount}
            onChange={(e) => setBucketCount(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {[2, 3, 4].map((n) => (
              <option key={n} value={n}>{n} Grup</option>
            ))}
          </select>
        </div>
      </div>

      {balanced.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bu sınıfta henüz öğrenci bulunmuyor.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {balanced.map((grp) => (
            <div
              key={grp.groupLabel}
              className="rounded-xl border border-slate-200 bg-white/80 p-3.5 text-xs space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-center justify-between">
                <strong className="text-slate-900 dark:text-white">{grp.groupLabel}</strong>
                <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  Ort. {grp.avgScore} dk
                </span>
              </div>
              <ul className="space-y-1">
                {grp.members.map((m) => (
                  <li key={m.userId} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>{m.adSoyad}</span>
                    <span className="font-mono-tabular text-[11px] text-slate-500">{m.score} dk</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #11 Çevrimdışı Senkronizasyon Göstergesi & Tekrar Dene Kontrolü
// ===========================================================================

export function OfflineSyncStatusPill() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(() =>
    typeof window !== 'undefined' ? readOfflineQueue().length : 0
  );

  useEffect(() => {
    const syncQueue = () => setPendingCount(readOfflineQueue().length);
    const onOnline = () => {
      setIsOnline(true);
      syncQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      syncQueue();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(OFFLINE_QUEUE_CHANGED_EVENT, syncQueue);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(OFFLINE_QUEUE_CHANGED_EVENT, syncQueue);
    };
  }, []);

  const [isChecking, setIsChecking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const status = useMemo(
    () => summarizeOfflineSyncStatus({ isOnline, pendingCount }),
    [isOnline, pendingCount]
  );

  if (!status.visible && !feedback) return null;

  const triggerRetry = async () => {
    setIsChecking(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/health', { method: 'GET' });
      const onlineNow = res.ok;
      setIsOnline(onlineNow);
      if (!onlineNow) {
        setFeedback('Sunucuya ulaşılamadı.');
        return;
      }

      const headers = await getPowerSuiteAuthHeaders();
      if (!headers) {
        setFeedback('Bağlantı hazır; oturum açıldığında bekleyen kayıtlar eşitlenir.');
        return;
      }

      const queue = readOfflineQueue();
      let succeeded = 0;
      let failed = 0;
      let unsupported = 0;

      for (const item of queue) {
        if (item.kind === 'complete_session' || item.kind === 'focus_session_complete') {
          try {
            const postRes = await fetch('/api/sessions', {
              method: 'POST',
              headers: {
                ...headers,
                'X-Idempotency-Key': item.idempotencyKey,
              },
              body: JSON.stringify(item.payload),
            });
            if (!postRes.ok) {
              failed += 1;
              continue;
            }
            removeOfflineMutation(item.id);
            succeeded += 1;
          } catch {
            failed += 1;
          }
        } else {
          unsupported += 1;
        }
      }

      const remaining = failed + unsupported;
      if (succeeded > 0 && remaining === 0) {
        setFeedback(`${succeeded} bekleyen kayıt eşitlendi.`);
      } else if (succeeded > 0) {
        setFeedback(`${succeeded} kayıt eşitlendi, ${remaining} kayıt bekliyor.`);
      } else if (failed > 0) {
        setFeedback(`${failed} oturum kaydı eşitlenemedi.`);
      } else if (unsupported > 0) {
        setFeedback(`${unsupported} kayıt bu sekmede otomatik eşitlenemiyor.`);
      } else {
        setFeedback('Bağlantı doğrulandı.');
      }
    } catch {
      setIsOnline(false);
      setFeedback('Bağlantı kurulamadı.');
    } finally {
      setPendingCount(readOfflineQueue().length);
      setIsChecking(false);
      window.setTimeout(() => setFeedback(null), 3200);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-sync-status-pill"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-full border border-amber-300 bg-amber-50/95 px-3.5 py-2 text-xs font-semibold text-amber-950 shadow-lg backdrop-blur dark:border-amber-500/45 dark:bg-amber-950/90 dark:text-amber-100"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{feedback ?? status.label}</span>
      {status.canRetry && (
        <button
          type="button"
          disabled={isChecking}
          onClick={() => void triggerRetry()}
          className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 hover:bg-amber-300 disabled:opacity-60 dark:bg-amber-800 dark:text-white"
        >
          <RefreshCw className={`h-3 w-3 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isChecking ? 'Kontrol...' : 'Şimdi Eşitle'}
        </button>
      )}
    </div>
  );
}
