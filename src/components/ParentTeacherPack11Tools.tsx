// src/components/ParentTeacherPack11Tools.tsx
// Veli ve Öğretmen araçları:
// #6 Veli Duruma Özel İletişim Rehberi
// #7 Tüm Branşlar Tek Görüşme Takviminde (.ics dışa aktarım)
// #8 Öğretmen Kişiye Özel Öğrenci Görüşme Kartı (A4 yazdırılabilir)
// #9 Haftalık Anonim Sınıf Nabzı (öğretmen toplu rapor paneli)
// #10 Rutin Ödev Şablonları & Toplu Tarih Kaydırma

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  CalendarClock,
  Check,
  Download,
  HeartHandshake,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type {
  ClassGroupSummary,
  TeacherStudentDetail,
} from '../types/timecoach';
import { toYmdLocal } from '../utils/academicFeatures';
import { readPowerJson, writePowerJson } from '../utils/powerSuite';
import {
  fetchClassPulseEntries,
  fetchPowerSuiteScopeResult,
  savePowerSuiteScope,
} from '../utils/powerSuiteSync';
import {
  DEFAULT_HOMEWORK_TEMPLATES,
  PARENT_SITUATION_SCENARIOS,
  aggregateClassPulse,
  buildIndividualStudentMeetingPayload,
  buildMeetingsIcsContent,
  getIsoWeekKey,
  shiftDateYmdByDays,
  type AnonymousPulseEntry,
  type MultiBranchMeetingItem,
  type MultiBranchMeetingStatus,
  type RecurringHomeworkTemplate,
} from '../utils/featurePack11';
import { printParentMeetingOnePager } from './QualityEnhancements';
import { GlassActionButton } from './GlassMotionControls';

// ===========================================================================
// #6 Veli Duruma Özel İletişim Rehberi
// ===========================================================================

export function ParentSituationGuideCard({ userKey }: { userKey: string }) {
  const [selectedId, setSelectedId] = useState(PARENT_SITUATION_SCENARIOS[0].id);
  const noteKey = `timecoach_parent_guide_notes_v1_${userKey}`;
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    readPowerJson<Record<string, string>>(noteKey, {})
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNotes(readPowerJson<Record<string, string>>(noteKey, {}));
    setSavedNotice(false);
  }, [noteKey]);

  const scenario =
    PARENT_SITUATION_SCENARIOS.find((s) => s.id === selectedId) ??
    PARENT_SITUATION_SCENARIOS[0];

  return (
    <section
      aria-label="Duruma özel veli iletişim rehberi"
      data-testid="parent-situation-guide-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HeartHandshake className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Duruma Özel İletişim Rehberi
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Zor anlarda baskı kurmadan destekleyici cümleler kurmak için senaryoyu seç.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PARENT_SITUATION_SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            onClick={() => {
              setSelectedId(sc.id);
              setSavedNotice(false);
            }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              sc.id === scenario.id
                ? 'border-sky-500 bg-sky-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300'
            }`}
          >
            {sc.title}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/25 dark:text-sky-200">
        <strong>Duygu İpucu:</strong> {scenario.emotionHint}
      </div>

      <div className="grid gap-3 md:grid-cols-2 text-xs">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5 dark:border-emerald-500/35 dark:bg-emerald-950/25">
          <p className="font-bold text-emerald-900 dark:text-emerald-200">Ne Demeli ✓</p>
          <ul className="list-disc pl-4 space-y-1 text-emerald-950 dark:text-emerald-100">
            {scenario.sayThis.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5 dark:border-rose-500/35 dark:bg-rose-950/25">
          <p className="font-bold text-rose-900 dark:text-rose-200">Kaçınılması Gerekenler</p>
          <ul className="list-disc pl-4 space-y-1 text-rose-950 dark:text-rose-100">
            {scenario.avoidThis.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="text-xs space-y-2">
        <p className="text-slate-700 dark:text-slate-300">
          <strong>Önerilen Küçük Adım:</strong> {scenario.actionTip}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={notes[scenario.id] ?? ''}
            onChange={(e) => {
              setSavedNotice(false);
              setNotes((prev) => ({ ...prev, [scenario.id]: e.target.value }));
            }}
            placeholder="Kendi aile notunuz (ör. 'Bu cümle bizde çok iyi işe yaradı')"
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
          <GlassActionButton
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              writePowerJson(noteKey, notes);
              setSavedNotice(true);
            }}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Notu Kaydet
          </GlassActionButton>
        </div>
        {savedNotice && (
          <p role="status" className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Not bu cihazda güvenle kaydedildi.
          </p>
        )}
      </div>
    </section>
  );
}

// ===========================================================================
// #7 Tüm Branşlar Tek Görüşme Takviminde (.ics)
// ===========================================================================

const BRANCH_OPTIONS = [
  'Matematik',
  'Türkçe / Edebiyat',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Tarih / Sosyal',
  'İngilizce',
  'Rehberlik',
];

export function UnifiedTeacherMeetingsCard({ userKey }: { userKey: string }) {
  const storageKey = `timecoach_teacher_meetings_v1_${userKey}`;
  const [meetings, setMeetings] = useState<MultiBranchMeetingItem[]>(() =>
    readPowerJson<MultiBranchMeetingItem[]>(storageKey, [])
  );
  const [branch, setBranch] = useState(BRANCH_OPTIONS[0]);
  const [teacherName, setTeacherName] = useState('');
  const [date, setDate] = useState(() => shiftDateYmdByDays(toYmdLocal(new Date()), 2));
  const [time, setTime] = useState('16:00');
  const [topic, setTopic] = useState('');
  const [actionItems, setActionItems] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMeetings(readPowerJson<MultiBranchMeetingItem[]>(storageKey, []));
    setNotice(null);
    let active = true;
    void fetchPowerSuiteScopeResult<MultiBranchMeetingItem[]>(
      'teacher_meetings',
      storageKey,
      []
    ).then((res) => {
      if (active && res.found && Array.isArray(res.data)) setMeetings(res.data);
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: MultiBranchMeetingItem[]) => {
    setMeetings(next);
    void savePowerSuiteScope('teacher_meetings', storageKey, next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim() || !topic.trim()) return;
    const item: MultiBranchMeetingItem = {
      id: `mtg-${Date.now()}`,
      branch,
      teacherName: teacherName.trim().slice(0, 60),
      date,
      time,
      topic: topic.trim().slice(0, 120),
      actionItems: actionItems.trim().slice(0, 200),
      status: 'planlandi',
      createdAt: new Date().toISOString(),
    };
    persist([item, ...meetings].slice(0, 80));
    setTeacherName('');
    setTopic('');
    setActionItems('');
    setNotice('Görüşme ortak takvime eklendi.');
  };

  const handleExportIcs = () => {
    const ics = buildMeetingsIcsContent(meetings);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veli-ogretmen-gorusmeleri-${toYmdLocal(new Date())}.ics`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Görüşme takvimi (.ics) indirildi.');
  };

  return (
    <section
      aria-label="Tüm branşlar tek görüşme takviminde"
      data-testid="unified-teacher-meetings-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Tüm Branşlar Tek Görüşme Takviminde
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Farklı branş öğretmenleriyle yapılan tüm görüşmeleri, tarihleri ve alınan kararları tek yerde takip et.
          </p>
        </div>
        {meetings.length > 0 && (
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleExportIcs}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Takvime Aktar (.ics)
          </GlassActionButton>
        )}
      </div>

      <form onSubmit={handleAdd} className="grid gap-2.5 sm:grid-cols-6 text-xs">
        <select
          aria-label="Branş"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        >
          {BRANCH_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <input
          type="text"
          required
          value={teacherName}
          onChange={(e) => setTeacherName(e.target.value)}
          placeholder="Öğretmen adı"
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="time"
          required
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="text"
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Görüşme konusu (ör. Deneme hız analizi)"
          className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="text"
          value={actionItems}
          onChange={(e) => setActionItems(e.target.value)}
          placeholder="Alınan karar / aksiyon notu (isteğe bağlı)"
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton type="submit" variant="primary" size="xs">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ekle
        </GlassActionButton>
      </form>

      {notice && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {meetings.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Henüz kayıtlı branş görüşmesi yok. Yukarıdan ekleyip takviminize aktarabilirsiniz.
        </p>
      ) : (
        <div className="space-y-2 text-xs">
          {meetings.map((m) => (
            <article
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {m.branch} · {m.teacherName}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {m.date} {m.time} — {m.topic}
                </p>
                {m.actionItems && (
                  <p className="text-[11px] text-sky-700 dark:text-sky-300">
                    Karar: {m.actionItems}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label={`${m.teacherName} görüşme durumu`}
                  value={m.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as MultiBranchMeetingStatus;
                    persist(
                      meetings.map((item) =>
                        item.id === m.id ? { ...item, status: nextStatus } : item
                      )
                    );
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-white"
                >
                  <option value="planlandi">Planlandı</option>
                  <option value="tamamlandi">Tamamlandı</option>
                  <option value="ertelendi">Ertelendi</option>
                </select>
                <button
                  type="button"
                  aria-label={`${m.teacherName} görüşmesini sil`}
                  onClick={() => persist(meetings.filter((item) => item.id !== m.id))}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/35"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #8 Öğretmen Kişiye Özel Öğrenci Görüşme Kartı (A4)
// ===========================================================================

export function IndividualStudentMeetingCardSection({
  students,
  classGroups,
  studentDetailsById,
  onFetchStudentDetail,
}: {
  students: Array<{ userId: number; adSoyad: string }>;
  classGroups: ClassGroupSummary[];
  studentDetailsById: Record<number, TeacherStudentDetail | null | undefined>;
  onFetchStudentDetail?: (ogrenciUserId: number) => Promise<TeacherStudentDetail | null>;
}) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() =>
    students[0] ? String(students[0].userId) : ''
  );
  const [teacherNote, setTeacherNote] = useState('');
  const [printing, setPrinting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (students.length === 0) return null;

  const currentStudent =
    students.find((s) => String(s.userId) === selectedStudentId) ?? students[0];
  const groupName =
    classGroups.find((g) => (g.uyeler ?? []).some((u) => u.userId === currentStudent.userId))
      ?.grupAdi ?? 'Sınıf';

  const handlePrint = async () => {
    setErrorMsg(null);
    let detail = studentDetailsById[currentStudent.userId] ?? null;
    if (!detail && onFetchStudentDetail) {
      setPrinting(true);
      try {
        detail = await onFetchStudentDetail(currentStudent.userId);
      } catch {
        setErrorMsg('Öğrenci detayları şu an alınamadı; mevcut özetle tekrar deneyin.');
      } finally {
        setPrinting(false);
      }
    }
    const payload = buildIndividualStudentMeetingPayload({
      studentName: currentStudent.adSoyad,
      className: groupName,
      detail,
      teacherNote,
    });
    printParentMeetingOnePager(payload);
  };

  return (
    <section
      aria-label="Kişiye özel öğrenci görüşme kartı"
      data-testid="individual-student-meeting-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Printer className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Kişiye Özel Öğrenci Görüşme Kartı (A4)
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          Seçilen öğrencinin bireysel çalışma ritmi, güçlü/gelişim alanları ve özel öğretmen notuyla tek sayfalık kart hazırla.
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-6 text-xs items-end">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Öğrenci</span>
          <select
            value={String(currentStudent.userId)}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {students.map((s) => (
              <option key={s.userId} value={String(s.userId)}>
                {s.adSoyad}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-3 space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Özel Görüşme Notu</span>
          <input
            type="text"
            value={teacherNote}
            onChange={(e) => setTeacherNote(e.target.value)}
            placeholder="Veliyle paylaşılacak destekleyici kısa not..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          />
        </label>
        <GlassActionButton
          type="button"
          variant="primary"
          size="xs"
          disabled={printing}
          onClick={() => void handlePrint()}
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          {printing ? 'Hazırlanıyor...' : 'Kartı Yazdır'}
        </GlassActionButton>
      </div>
      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </p>
      )}
    </section>
  );
}

// ===========================================================================
// #9 Haftalık Anonim Sınıf Nabzı (Öğretmen Raporu)
// ===========================================================================

export function TeacherClassPulsePanel({ classKey }: { classKey: string }) {
  const storageKey = `timecoach_class_pulse_polls_v1_${classKey}`;
  const weekKey = getIsoWeekKey();
  const [entries, setEntries] = useState<AnonymousPulseEntry[]>(() =>
    readPowerJson<AnonymousPulseEntry[]>(storageKey, [])
  );

  useEffect(() => {
    setEntries(readPowerJson<AnonymousPulseEntry[]>(storageKey, []));
    let active = true;
    void fetchClassPulseEntries<AnonymousPulseEntry>(classKey, storageKey).then((list) => {
      if (active && Array.isArray(list)) setEntries(list);
    });
    return () => {
      active = false;
    };
  }, [classKey, storageKey]);

  const agg = useMemo(() => aggregateClassPulse(entries, weekKey), [entries, weekKey]);

  const signalBadge =
    agg.signal === 'mudahale'
      ? { label: 'Yük Dengeleme Önerilir', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200' }
      : agg.signal === 'izle'
        ? { label: 'Yakından İzle', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200' }
        : { label: 'Dengeli', cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200' };

  return (
    <section
      aria-label="Haftalık anonim sınıf nabzı raporu"
      data-testid="teacher-class-pulse-panel"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Haftalık Anonim Sınıf Nabzı ({weekKey})
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Öğrenci kimlikleri saklanmadan sınıfın anlama, ödev yükü ve kaygı ortalamasını gösterir.
          </p>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${signalBadge.cls}`}>
          {signalBadge.label}
        </span>
      </div>

      {agg.responseCount === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bu hafta henüz anonim öğrenci yanıtı yok. Öğrenciler “Odalar &amp; Sınıf” ekranından yanıt verebilir.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Anonim Yanıt</p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                {agg.responseCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Konu Anlama</p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">
                {agg.avgUnderstanding} / 5
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Ödev Yükü</p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-amber-700 dark:text-amber-300">
                {agg.avgWorkload} / 5
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Sınav Kaygısı</p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-rose-700 dark:text-rose-300">
                {agg.avgStress} / 5
              </p>
            </div>
          </div>
          {agg.comments.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                İsimsiz Notlar
              </p>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {agg.comments.slice(0, 6).map((c, idx) => (
                  <li
                    key={`${idx}-${c.slice(0, 12)}`}
                    className="rounded-lg border border-slate-200 bg-white/70 px-3 py-1.5 dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    “{c}”
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ===========================================================================
// #10 Rutin Ödev Şablonları & Toplu Tarih Kaydırma
// ===========================================================================

export function RecurringHomeworkTemplateCard({
  teacherUid,
  classGroups,
  onCreateAssignment,
  onUpdateAssignment,
}: {
  teacherUid: string;
  classGroups: ClassGroupSummary[];
  onCreateAssignment: (params: {
    grupId: number;
    baslik: string;
    aciklama?: string;
    sonTarih?: string | null;
  }) => Promise<void>;
  onUpdateAssignment?: (params: {
    odevId: number;
    baslik: string;
    aciklama?: string;
    sonTarih?: string | null;
  }) => Promise<void>;
}) {
  const storageKey = `timecoach_homework_templates_v1_${teacherUid}`;
  const [templates, setTemplates] = useState<RecurringHomeworkTemplate[]>(() =>
    readPowerJson<RecurringHomeworkTemplate[]>(storageKey, DEFAULT_HOMEWORK_TEMPLATES)
  );
  const [selectedGroupId, setSelectedGroupId] = useState<number>(
    () => classGroups[0]?.grupId ?? 0
  );
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [shiftDays, setShiftDays] = useState(2);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');

  useEffect(() => {
    if (!selectedGroupId && classGroups[0]?.grupId) {
      setSelectedGroupId(classGroups[0].grupId);
    }
  }, [classGroups, selectedGroupId]);

  useEffect(() => {
    setTemplates(
      readPowerJson<RecurringHomeworkTemplate[]>(storageKey, DEFAULT_HOMEWORK_TEMPLATES)
    );
    let active = true;
    void fetchPowerSuiteScopeResult<RecurringHomeworkTemplate[]>(
      'homework_templates',
      storageKey,
      DEFAULT_HOMEWORK_TEMPLATES
    ).then((res) => {
      if (active && res.found && Array.isArray(res.data) && res.data.length > 0) {
        setTemplates(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = (next: RecurringHomeworkTemplate[]) => {
    setTemplates(next);
    void savePowerSuiteScope('homework_templates', storageKey, next);
  };

  const activeGroup =
    classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0] ?? null;

  const handleApplyTemplate = async (tpl: RecurringHomeworkTemplate) => {
    if (!activeGroup) return;
    setBusy(true);
    setNotice(null);
    try {
      const due = shiftDateYmdByDays(toYmdLocal(new Date()), 7);
      await onCreateAssignment({
        grupId: activeGroup.grupId,
        baslik: tpl.title,
        aciklama: tpl.description,
        sonTarih: due,
      });
      setNoticeTone('success');
      setNotice(`“${tpl.title}” şablonu ${activeGroup.grupAdi} sınıfına (${due}) atandı.`);
    } catch (err) {
      setNoticeTone('error');
      setNotice(
        err instanceof Error && err.message
          ? `Şablon atanamadı: ${err.message}`
          : 'Şablon atanırken bir hata oluştu. Lütfen tekrar deneyin.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBulkShift = async () => {
    if (!activeGroup || !onUpdateAssignment) return;
    const rawDays = Number(shiftDays);
    if (!Number.isFinite(rawDays) || Math.round(rawDays) === 0) {
      setNoticeTone('error');
      setNotice('Lütfen 0 dışında geçerli bir gün sayısı girin (-30 ile +30 arası).');
      return;
    }
    const clampedDays = Math.max(-30, Math.min(30, Math.round(rawDays)));
    if (clampedDays !== shiftDays) {
      setShiftDays(clampedDays);
    }
    const targets = (activeGroup.assignments ?? []).filter((o) => Boolean(o.sonTarih));
    if (targets.length === 0) {
      setNoticeTone('success');
      setNotice('Bu sınıfta son tarihi olan ödev bulunamadı.');
      return;
    }
    setBusy(true);
    setNotice(null);
    let updated = 0;
    try {
      for (const odev of targets) {
        const nextDate = shiftDateYmdByDays(String(odev.sonTarih), clampedDays);
        await onUpdateAssignment({
          odevId: odev.odevId,
          baslik: odev.baslik,
          aciklama: odev.aciklama ?? undefined,
          sonTarih: nextDate,
        });
        updated += 1;
      }
      setNoticeTone('success');
      setNotice(
        `${updated} ödevin son tarihi ${clampedDays > 0 ? `+${clampedDays}` : clampedDays} gün kaydırıldı.`
      );
    } catch {
      setNoticeTone('error');
      setNotice(
        updated > 0
          ? `${updated}/${targets.length} ödev kaydırıldı; kalanlar güncellenemedi. Lütfen tekrar deneyin.`
          : 'Ödev tarihleri güncellenemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Rutin ödev şablonları ve toplu tarih kaydırma"
      data-testid="recurring-homework-templates-card"
      className="tc-glass-panel rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Rutin Ödev Şablonları &amp; Toplu Tarih Kaydırma
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Haftalık tekrarlayan ödevleri tek tıkla ata veya tatil/sınav haftasında tüm son tarihleri topluca kaydır.
          </p>
        </div>
        {classGroups.length > 0 && (
          <select
            aria-label="Hedef sınıf"
            value={activeGroup?.grupId ?? ''}
            onChange={(e) => setSelectedGroupId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
          >
            {classGroups.map((g) => (
              <option key={g.grupId} value={g.grupId}>
                {g.grupAdi}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
        {templates.map((tpl) => (
          <article
            key={tpl.id}
            className="rounded-xl border border-slate-200 bg-white/80 p-3 flex flex-col justify-between gap-2 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div>
              <strong className="text-slate-900 dark:text-white">{tpl.title}</strong>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                {tpl.description}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="xs"
                disabled={busy || !activeGroup}
                onClick={() => void handleApplyTemplate(tpl)}
              >
                Bu Haftaya Ata
              </GlassActionButton>
              <button
                type="button"
                aria-label={`${tpl.title} şablonunu sil`}
                onClick={() => persist(templates.filter((t) => t.id !== tpl.id))}
                className="rounded p-1 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-6 text-xs">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Yeni rutin ödev başlığı"
          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <input
          type="text"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Kısa açıklama"
          className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
        />
        <GlassActionButton
          type="button"
          variant="primary"
          size="xs"
          onClick={() => {
            if (!newTitle.trim()) return;
            persist([
              ...templates,
              {
                id: `hw-${Date.now()}`,
                title: newTitle.trim().slice(0, 80),
                description: newDesc.trim().slice(0, 180) || 'Haftalık rutin çalışma.',
                dersAdi: 'Genel',
                defaultDayOfWeek: 1,
                defaultDurationMin: 35,
              },
            ]);
            setNewTitle('');
            setNewDesc('');
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Şablon Ekle
        </GlassActionButton>
      </div>

      {onUpdateAssignment && activeGroup && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Toplu Ödev Tarihi Kaydır ({activeGroup.grupAdi}):
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={-30}
              max={30}
              value={shiftDays}
              onChange={(e) => setShiftDays(Number(e.target.value))}
              aria-label="Kaydırılacak gün sayısı"
              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-slate-900 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-white"
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400">gün</span>
            <GlassActionButton
              type="button"
              variant="secondary"
              size="xs"
              disabled={busy}
              onClick={() => void handleBulkShift()}
            >
              Toplu Kaydır
            </GlassActionButton>
          </div>
        </div>
      )}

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
