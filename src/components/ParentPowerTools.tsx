// src/components/ParentPowerTools.tsx
// Veli Paneli Yeni Özellikler (#5 Olumlu Başarı Takvimi, #6 Sınav Haftası Sessiz Ev Planı, #7 Öğretmen–Veli 15 dk Görüşme Talebi).

import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarClock,
  CheckCircle2,
  Download,
  HeartHandshake,
  Home,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  FocusSession,
  ParentStudentSummary,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach';
import {
  type ParentTeacherAppointment,
  type TeacherAvailabilitySlot,
  TURKISH_WEEKDAYS_SHORT,
  buildExamWeekHomePlan,
  buildPositiveMilestoneTimeline,
  createAppointmentIcsContent,
  getLocalDateKey,
  getNextDateForWeekday,
  readPowerJson,
  writePowerJson,
} from '../utils/powerSuite';
import {
  createSyncedAppointment,
  fetchPowerSuiteScope,
  fetchSyncedAppointments,
  fetchTeacherAvailability,
  savePowerSuiteScope,
} from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';

export const SHARED_APPOINTMENTS_KEY = 'timecoach_parent_teacher_appointments_v1';

export function downloadAppointmentIcs(appt: ParentTeacherAppointment): void {
  const ics = createAppointmentIcsContent(appt);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gorusme-${appt.date}.ics`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================
// #5: Olumlu Başarı & Dönüm Noktası Takvimi (Son 30 Gün)
// ============================================================

export function PositiveMilestoneCalendarCard({
  blocks,
  sessions,
  exams,
  streakDays,
}: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams?: TrialExamRecord[];
  streakDays?: number;
}) {
  const entries = buildPositiveMilestoneTimeline({ blocks, sessions, exams, streakDays });

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Olumlu Başarı &amp; Dönüm Noktası Takvimi (Son 30 Gün)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Yalnızca eksiklere değil, öğrencinin emeklerine ve kazanımlarına odaklanan övgü akışı.
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tamamlanan blok ve deneme verileri biriktikçe olumlu dönüm noktaları burada görünecek.
        </p>
      ) : (
        <ol className="space-y-2">
          {entries.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/55 px-3.5 py-2.5 text-xs dark:border-emerald-500/25 dark:bg-emerald-950/20"
            >
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{item.title}</span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    {item.dateLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{item.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ============================================================
// #6: Sınav Haftası Sessiz Ev Planı
// ============================================================

export function ExamWeekHomePlanCard({
  userKey,
  exams,
}: {
  userKey: string;
  exams: Array<{ title: string; date: string; subject?: string }>;
}) {
  const storageKey = `timecoach_home_plan_checks_v1_${userKey}`;
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    readPowerJson<Record<string, boolean>>(storageKey, {})
  );
  const days = buildExamWeekHomePlan(exams);

  const loadedKeyRef = useRef(storageKey);
  const hydratedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedKeyRef.current = null;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      setChecked(readPowerJson<Record<string, boolean>>(storageKey, {}));
    }
    void fetchPowerSuiteScope<Record<string, boolean>>('home_plan', storageKey, {}).then(
      (remote) => {
        if (!active) return;
        hydratedKeyRef.current = storageKey;
        if (remote && typeof remote === 'object' && Object.keys(remote).length > 0) {
          setChecked(remote);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    if (hydratedKeyRef.current === storageKey) {
      void savePowerSuiteScope('home_plan', storageKey, checked);
    } else {
      writePowerJson(storageKey, checked);
    }
  }, [checked, storageKey]);

  const toggle = (key: string) => {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-3">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Home className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Sınav Haftası Sessiz Ev Planı
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Baskı kurmadan öğrencinin zihinsel enerjisini koruyan günlük aile destek önerileri.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {days.map((day) => {
          const badgeCls =
            day.tempoLabel === 'Yüksek Destek'
              ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-sky-950/35 dark:text-sky-200'
              : day.tempoLabel === 'Hafif Tempo'
              ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200';
          return (
            <div
              key={day.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-xs font-bold leading-snug text-slate-900 dark:text-white">{day.dayLabel}</span>
                <span className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeCls}`}>
                  {day.tempoLabel}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {day.suggestion}
              </p>
              <div className="space-y-1.5 pt-1">
                {day.checklist.map((text, idx) => {
                  const key = `${day.id}-${idx}`;
                  const done = Boolean(checked[key]);
                  return (
                    <label key={key} className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggle(key)}
                        className="mt-0.5 rounded border-slate-300 accent-sky-600"
                      />
                      <span className={done ? 'line-through opacity-65' : ''}>{text}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// #7: Kısa Öğretmen–Veli 15 dk Randevu Talebi (Veli Görünümü)
// ============================================================

export function ParentAppointmentCard({
  parentName,
  studentId,
  studentName,
}: {
  parentName: string;
  studentId?: number;
  studentName: string;
}) {
  const [appointments, setAppointments] = useState<ParentTeacherAppointment[]>(() =>
    readPowerJson<ParentTeacherAppointment[]>(SHARED_APPOINTMENTS_KEY, [])
  );
  const [availability, setAvailability] = useState<TeacherAvailabilitySlot[]>([]);
  const defaultDate = getLocalDateKey(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('16:30');
  const [topic, setTopic] = useState('Haftalık çalışma ritmi ve deneme değerlendirmesi');
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const syncLocal = () =>
      setAppointments(readPowerJson<ParentTeacherAppointment[]>(SHARED_APPOINTMENTS_KEY, []));
    const loadRemote = () => {
      void fetchSyncedAppointments(SHARED_APPOINTMENTS_KEY).then((list) => {
        if (active) setAppointments(list);
      });
      void fetchTeacherAvailability().then((slots) => {
        if (active) setAvailability(slots);
      });
    };
    loadRemote();
    window.addEventListener('storage', syncLocal);
    window.addEventListener('timecoach-appointments-updated', syncLocal);
    window.addEventListener('timecoach-availability-updated', loadRemote);
    return () => {
      active = false;
      window.removeEventListener('storage', syncLocal);
      window.removeEventListener('timecoach-appointments-updated', syncLocal);
      window.removeEventListener('timecoach-availability-updated', loadRemote);
    };
  }, []);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time || !topic.trim() || submitting) return;
    setSubmitting(true);
    try {
      const saved = await createSyncedAppointment(SHARED_APPOINTMENTS_KEY, {
        studentId,
        studentName,
        parentName,
        date,
        time,
        topic: topic.trim(),
      });
      setAppointments((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
      setNotice('15 dakikalık görüşme talebiniz öğretmen paneline iletildi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HeartHandshake className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          15 Dk Öğretmen–Veli Görüşme Talebi
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Uygun tarih/saat seçerek kısa değerlendirme görüşmesi talep edin ve onaylandığında takvime ekleyin.
        </p>
      </div>

      {availability.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Öğretmenin Paylaştığı Müsait Saatler (tek tıkla seç):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {availability.map((slot) => {
              const targetDate = getNextDateForWeekday(slot.dayOfWeek);
              const selected = date === targetDate && time === slot.time;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    setDate(targetDate);
                    setTime(slot.time);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-400 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200'
                  }`}
                >
                  {TURKISH_WEEKDAYS_SHORT[slot.dayOfWeek] ?? 'Gün'} · {slot.time} ({targetDate.slice(5)})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <form onSubmit={handleRequest} className="grid gap-3 sm:grid-cols-4 items-end">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
          Tarih
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
        </label>
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
          Saat (15 dk)
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
        </label>
        <label className="sm:col-span-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          Görüşme Konusu
          <div className="mt-1 flex gap-2">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
            />
            <GlassActionButton type="submit" variant="primary" size="xs" disabled={submitting} className="shrink-0">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Gönderiliyor...' : 'Talep Et'}
            </GlassActionButton>
          </div>
        </label>
      </form>

      {appointments.length > 0 && (
        <div className="space-y-2 pt-1">
          {appointments.slice(0, 5).map((apt) => (
            <div
              key={apt.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {apt.date} · {apt.time} — {apt.studentName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {apt.topic}
                  {apt.teacherNote ? ` · Öğretmen notu: ${apt.teacherNote}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                    apt.status === 'onaylandi'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : apt.status === 'reddedildi'
                      ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {apt.status === 'onaylandi'
                    ? 'Onaylandı'
                    : apt.status === 'reddedildi'
                    ? 'Uygun Değil'
                    : 'Onay Bekliyor'}
                </span>
                {apt.status === 'onaylandi' && (
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => downloadAppointmentIcs(apt)}
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    .ics
                  </GlassActionButton>
                )}
                {apt.status === 'onaylandi' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ============================================================
// Çoklu Çocuk Yan Yana Özet Şeridi
// ============================================================

export function ParentMultiChildOverviewCard({
  students,
  activeStudentId,
  onSelectStudent,
}: {
  students: ParentStudentSummary[];
  activeStudentId: number | null;
  onSelectStudent: (studentId: number) => void;
}) {
  if (students.length < 2) return null;

  return (
    <section
      aria-label="Bağlı öğrenciler yan yana özet"
      className="tc-glass-panel rounded-2xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Çoklu Çocuk Özeti ({students.length} öğrenci)
        </h2>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Detay için karta tıklayın
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {students.map((st) => {
          const isSelected = st.ogrenciUserId === activeStudentId;
          const totalBlocks = st.tamamlananOturumSayisi + st.kacirilanOturumSayisi + st.bekleyenBlokSayisi;
          const completionPct =
            totalBlocks > 0 ? Math.round((st.tamamlananOturumSayisi / totalBlocks) * 100) : 0;
          return (
            <button
              key={st.baglantiId}
              type="button"
              onClick={() => onSelectStudent(st.ogrenciUserId)}
              className={`rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? 'border-sky-400 bg-sky-50/70 dark:border-sky-500/50 dark:bg-sky-950/25'
                  : 'border-slate-200 bg-slate-50/60 hover:border-sky-300 dark:border-[#1f2633] dark:bg-[#07090d]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {st.adSoyad}
                </span>
                <span className="shrink-0 font-mono-tabular text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  %{completionPct}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {st.sinifDuzeyi} · {st.hedefSinav}
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 font-mono-tabular text-[11px]">
                <span className="rounded bg-white px-2 py-1 text-slate-700 dark:bg-[#0d1017] dark:text-slate-200">
                  {st.toplamOdakDakika} dk
                </span>
                <span className="rounded bg-white px-2 py-1 text-emerald-700 dark:bg-[#0d1017] dark:text-emerald-300">
                  {st.tamamlananOturumSayisi} tamam
                </span>
                <span className="rounded bg-white px-2 py-1 text-sky-700 dark:bg-[#0d1017] dark:text-sky-300">
                  {st.sonDenemeOzeti ? `${st.sonDenemeOzeti.toplamNet.toFixed(1)} net` : 'Deneme —'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// Haftalık Pazar Akşamı Özet Bildirim Tercihi
// ============================================================

export function ParentWeeklyDigestToggle({
  userUid,
  studentSummaryLine,
}: {
  userUid: string;
  studentSummaryLine?: string;
}) {
  const storageKey = `timecoach_parent_sunday_digest_v1_${userUid}`;
  const [enabled, setEnabled] = useState<boolean>(() =>
    readPowerJson<boolean>(storageKey, false)
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(readPowerJson<boolean>(storageKey, false));
  }, [storageKey]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('Notification' in window)) return;
    const now = new Date();
    const isSundayEvening = now.getDay() === 0 && now.getHours() >= 18;
    const sentKey = `${storageKey}_last_sent`;
    const today = getLocalDateKey(now);
    if (
      isSundayEvening &&
      Notification.permission === 'granted' &&
      readPowerJson<string>(sentKey, '') !== today
    ) {
      try {
        new Notification('TimeCoach Haftalık Veli Özeti', {
          body:
            studentSummaryLine ||
            'Pazar akşamı haftalık çalışma ve deneme özeti incelemeye hazır.',
        });
        writePowerJson(sentKey, today);
      } catch {
        // bildirim sessizce atlanır
      }
    }
  }, [enabled, storageKey, studentSummaryLine]);

  const handleToggle = async () => {
    const next = !enabled;
    if (next && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') {
            setNotice('Tarayıcı bildirim izni verilmedi; özet tercihi uygulama içinde kaydedildi.');
          } else {
            setNotice('Haftalık Pazar akşamı (18:00+) veli özet bildirimi etkinleştirildi.');
          }
        } catch {
          setNotice('Pazar akşamı özet hatırlatıcısı uygulama içinde etkinleştirildi.');
        }
      } else if (Notification.permission === 'granted') {
        setNotice('Haftalık Pazar akşamı (18:00+) veli özet bildirimi etkinleştirildi.');
      } else {
        setNotice('Tarayıcı bildirimleri kapalı; ayarlarınızdan açabilirsiniz.');
      }
    } else if (!next) {
      setNotice('Haftalık özet hatırlatıcısı kapatıldı.');
    }
    setEnabled(next);
    writePowerJson(storageKey, next);
  };

  return (
    <div className="tc-glass-panel rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          {enabled ? (
            <Bell className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <BellOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
          Haftalık Pazar Akşamı Özet Hatırlatıcısı
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          {notice ?? 'Uygulama açıkken Pazar 18:00 sonrasında haftalık öğrenci özeti bildirimi gönderir.'}
        </p>
      </div>
      <GlassActionButton
        type="button"
        variant={enabled ? 'emerald' : 'secondary'}
        size="xs"
        onClick={() => void handleToggle()}
      >
        {enabled ? 'Aktif' : 'Etkinleştir'}
      </GlassActionButton>
    </div>
  );
}
