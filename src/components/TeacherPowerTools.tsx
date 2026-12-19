// src/components/TeacherPowerTools.tsx
// Öğretmen Paneli Yeni Özellikler (#7 Veli Görüşme Onayları, #8 Yoklama & Ödev Checklist, #9 Sınav Kağıdı / Konu Dağılımı Şablonu, #10 Bireysel Gözlem Notu & Müdahale Geçmişi).

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  Check,
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  NotebookPen,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ClassGroupSummary,
  TeacherPilotStats,
  TeacherStudentDetail,
} from '../types/timecoach';
import {
  type AttendanceStatus,
  type ClassAttendanceEntry,
  type ExamBlueprintQuestion,
  type ExamBlueprintTemplate,
  type ParentTeacherAppointment,
  type RemedialImpactEntry,
  type TeacherAvailabilitySlot,
  type TeacherStudentNote,
  TURKISH_WEEKDAYS_SHORT,
  analyzeBlueprintErrors,
  buildClassComparisonMetrics,
  buildCsvDocument,
  getLocalDateKey,
  parseStudentRosterCsv,
  readPowerJson,
  summarizeAttendance,
  summarizeRemedialImpact,
  writePowerJson,
} from '../utils/powerSuite';
import {
  buildClassInviteBatchCsv,
  buildClassInviteMessageText,
} from '../utils/advancedSuite';
import {
  fetchPowerSuiteScope,
  fetchPowerSuiteScopeResult,
  fetchSyncedAppointments,
  fetchTeacherAvailability,
  savePowerSuiteScope,
  saveTeacherAvailability,
  updateSyncedAppointmentStatus,
} from '../utils/powerSuiteSync';
import { GlassActionButton } from './GlassMotionControls';
import { SHARED_APPOINTMENTS_KEY, downloadAppointmentIcs } from './ParentPowerTools';

function downloadCsvFile(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================
// #7: Öğretmen–Veli 15 dk Görüşme Talepleri (Öğretmen Görünümü)
// ============================================================

export function TeacherAppointmentsCard() {
  const [appointments, setAppointments] = useState<ParentTeacherAppointment[]>(() =>
    readPowerJson<ParentTeacherAppointment[]>(SHARED_APPOINTMENTS_KEY, [])
  );
  const [availability, setAvailability] = useState<TeacherAvailabilitySlot[]>([]);
  const [slotDay, setSlotDay] = useState(0);
  const [slotTime, setSlotTime] = useState('16:30');
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const syncLocal = () =>
      setAppointments(readPowerJson<ParentTeacherAppointment[]>(SHARED_APPOINTMENTS_KEY, []));
    void fetchSyncedAppointments(SHARED_APPOINTMENTS_KEY).then((list) => {
      if (active) setAppointments(list);
    });
    void fetchTeacherAvailability().then((slots) => {
      if (active) setAvailability(slots);
    });
    window.addEventListener('storage', syncLocal);
    window.addEventListener('timecoach-appointments-updated', syncLocal);
    return () => {
      active = false;
      window.removeEventListener('storage', syncLocal);
      window.removeEventListener('timecoach-appointments-updated', syncLocal);
    };
  }, []);

  const updateStatus = async (id: string, status: 'onaylandi' | 'reddedildi') => {
    const next = await updateSyncedAppointmentStatus(SHARED_APPOINTMENTS_KEY, id, status);
    setAppointments(next);
  };

  const handleAddSlot = () => {
    if (!slotTime) return;
    const exists = availability.some((s) => s.dayOfWeek === slotDay && s.time === slotTime);
    if (exists) return;
    const next = [
      ...availability,
      { id: `slot-${Date.now()}`, dayOfWeek: slotDay, time: slotTime },
    ].sort((a, b) => (a.dayOfWeek !== b.dayOfWeek ? a.dayOfWeek - b.dayOfWeek : a.time.localeCompare(b.time)));
    setAvailability(next);
    void saveTeacherAvailability(next);
    setSlotNotice('Müsaitlik saati veli randevu ekranına yansıtıldı.');
  };

  const handleRemoveSlot = (id: string) => {
    const next = availability.filter((s) => s.id !== id);
    setAvailability(next);
    void saveTeacherAvailability(next);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Veli 15 Dk Görüşme Talepleri &amp; Müsaitlik Saatleri
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Haftalık müsait saatlerinizi yayınlayın; velilerden gelen görüşme taleplerini onaylayın veya .ics indirin.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Haftalık Görüşme Müsaitliği (15 dk Slotlar)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Müsait gün"
              value={slotDay}
              onChange={(e) => setSlotDay(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
            >
              {TURKISH_WEEKDAYS_SHORT.map((lbl, idx) => (
                <option key={lbl} value={idx}>{lbl}</option>
              ))}
            </select>
            <input
              type="time"
              aria-label="Müsait saat"
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
            />
            <GlassActionButton type="button" variant="primary" size="xs" onClick={handleAddSlot}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              Slot Ekle
            </GlassActionButton>
          </div>
        </div>
        {slotNotice && (
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">{slotNotice}</p>
        )}
        {availability.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Henüz müsaitlik slotu eklenmedi. Eklediğiniz saatler velilere hızlı seçim olarak görünür.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {availability.map((slot) => (
              <span
                key={slot.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:border-sky-500/35 dark:bg-[#0d1017] dark:text-slate-200"
              >
                {TURKISH_WEEKDAYS_SHORT[slot.dayOfWeek] ?? 'Gün'} · {slot.time}
                <button
                  type="button"
                  onClick={() => handleRemoveSlot(slot.id)}
                  aria-label="Müsaitlik slotunu sil"
                  className="text-slate-400 hover:text-red-500"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {appointments.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bekleyen veli görüşme talebi bulunmuyor.
        </p>
      ) : (
        <div className="space-y-2">
          {appointments.map((apt) => (
            <div
              key={apt.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {apt.parentName} ({apt.studentName}) · {apt.date} {apt.time}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{apt.topic}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {apt.status === 'bekliyor' ? (
                  <>
                    <GlassActionButton type="button" variant="emerald" size="xs" onClick={() => void updateStatus(apt.id, 'onaylandi')}>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Onayla
                    </GlassActionButton>
                    <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => void updateStatus(apt.id, 'reddedildi')}>
                      <X className="h-3 w-3" aria-hidden="true" />
                      Uygun Değil
                    </GlassActionButton>
                  </>
                ) : (
                  <span
                    className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                      apt.status === 'onaylandi'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                    }`}
                  >
                    {apt.status === 'onaylandi' ? 'Onaylandı' : 'Uygun Değil'}
                  </span>
                )}
                {apt.status === 'onaylandi' && (
                  <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => downloadAppointmentIcs(apt)}>
                    <Download className="h-3 w-3" aria-hidden="true" />
                    .ics
                  </GlassActionButton>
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
// #8: Sınıf İçi Anlık Yoklama / Katılım & Ödev Checklist
// ============================================================

export function ClassAttendancePanel({
  classGroups,
  onSendMissingReminderBlocks,
}: {
  classGroups: ClassGroupSummary[];
  onSendMissingReminderBlocks?: (payload: {
    grupId: number;
    studentIds: number[];
    subject: string;
  }) => Promise<void>;
}) {
  const [selectedGroupId, setSelectedGroupId] = useState<number>(classGroups[0]?.grupId ?? 0);
  const activeGroup =
    classGroups.find((g) => g.grupId === selectedGroupId) ?? classGroups[0] ?? null;
  const dateKey = getLocalDateKey();
  const storageKey = `timecoach_attendance_v1_${activeGroup?.grupId ?? 0}_${dateKey}`;
  const syncMapKey = 'timecoach_attendance_all_v1';

  const activeGroupId = activeGroup?.grupId ?? 0;
  const activeGroupRef = useRef(activeGroup);
  activeGroupRef.current = activeGroup;
  const dirtyBucketsRef = useRef<Set<string>>(new Set());

  const [records, setRecords] = useState<Record<number, ClassAttendanceEntry>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const rosterPreview = useMemo(() => parseStudentRosterCsv(csvText), [csvText]);

  useEffect(() => {
    const group = activeGroupRef.current;
    if (!group || !activeGroupId) return;
    let active = true;
    const bucketKey = `${activeGroupId}_${dateKey}`;
    const saved = readPowerJson<Record<number, ClassAttendanceEntry>>(storageKey, {});
    const initFrom = (source: Record<number, ClassAttendanceEntry>) => {
      const initialized: Record<number, ClassAttendanceEntry> = {};
      for (const m of activeGroupRef.current?.uyeler ?? []) {
        initialized[m.userId] = source[m.userId] ?? {
          studentId: m.userId,
          status: 'katildi',
          homeworkDone: true,
        };
      }
      return initialized;
    };
    setRecords(initFrom(saved));

    void fetchPowerSuiteScope<Record<string, Record<number, ClassAttendanceEntry>>>(
      'attendance',
      syncMapKey,
      {}
    ).then((remoteMap) => {
      if (!active || !remoteMap || !remoteMap[bucketKey]) return;
      if (dirtyBucketsRef.current.has(bucketKey)) return;
      writePowerJson(storageKey, remoteMap[bucketKey]);
      setRecords(initFrom(remoteMap[bucketKey]));
    });
    return () => {
      active = false;
    };
  }, [activeGroupId, dateKey, storageKey]);

  const updateEntry = (studentId: number, patch: Partial<ClassAttendanceEntry>) => {
    const group = activeGroupRef.current;
    if (!group) return;
    const bucketKey = `${group.grupId}_${dateKey}`;
    dirtyBucketsRef.current.add(bucketKey);
    setRecords((prev) => {
      const next = {
        ...prev,
        [studentId]: {
          ...(prev[studentId] ?? { studentId, status: 'katildi', homeworkDone: true }),
          ...patch,
        },
      };
      writePowerJson(storageKey, next);
      const latestMap = readPowerJson<Record<string, Record<number, ClassAttendanceEntry>>>(
        syncMapKey,
        {}
      );
      void savePowerSuiteScope('attendance', syncMapKey, {
        ...latestMap,
        [bucketKey]: next,
      });
      return next;
    });
  };

  const summary = useMemo(() => summarizeAttendance(Object.values(records)), [records]);

  const handleExportAttendanceCsv = () => {
    if (!activeGroup) return;
    const rows = (activeGroup.uyeler ?? []).map((m) => {
      const rec = records[m.userId] ?? { studentId: m.userId, status: 'katildi', homeworkDone: true };
      const statusLabel = rec.status === 'katildi' ? 'Katıldı' : rec.status === 'gec' ? 'Geç' : 'Yok';
      return [activeGroup.grupAdi, dateKey, m.adSoyad, statusLabel, rec.homeworkDone ? 'Tam' : 'Eksik'];
    });
    const csv = buildCsvDocument(['Sınıf', 'Tarih', 'Öğrenci', 'Yoklama', 'Ödev Durumu'], rows);
    downloadCsvFile(`yoklama-${activeGroup.grupId}-${dateKey}.csv`, csv);
    setNotice('Yoklama ve ödev tablosu CSV olarak indirildi.');
  };

  const handleBulkReminder = async () => {
    if (!activeGroup || summary.missingHomeworkStudentIds.length === 0) return;
    if (onSendMissingReminderBlocks) {
      await onSendMissingReminderBlocks({
        grupId: activeGroup.grupId,
        studentIds: summary.missingHomeworkStudentIds,
        subject: 'Ödev Tamamlama',
      });
    }
    setNotice(
      `Eksik ödevi olan ${summary.missingHomeworkStudentIds.length} öğrenciye 30 dk hatırlatma bloğu atandı.`
    );
  };

  if (!activeGroup) return null;

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Sınıf İçi Anlık Yoklama &amp; Ödev Checklist ({dateKey})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Katıldı: {summary.presentCount} · Geç: {summary.lateCount} · Yok: {summary.absentCount} · Ödev Tam: {summary.homeworkDoneCount}/{summary.total}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeGroup.grupId}
            onChange={(e) => setSelectedGroupId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          >
            {classGroups.map((g) => (
              <option key={g.grupId} value={g.grupId}>{g.grupAdi}</option>
            ))}
          </select>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={handleExportAttendanceCsv}>
            <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
            Yoklama CSV İndir
          </GlassActionButton>
          <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => setShowCsvImport((v) => !v)}>
            <Upload className="h-3 w-3" aria-hidden="true" />
            CSV Liste Önizle
          </GlassActionButton>
          <GlassActionButton
            type="button"
            variant="primary"
            size="xs"
            disabled={summary.missingHomeworkStudentIds.length === 0}
            onClick={() => void handleBulkReminder()}
          >
            <Send className="h-3 w-3" aria-hidden="true" />
            Eksiklere Hatırlatma ({summary.missingHomeworkStudentIds.length})
          </GlassActionButton>
        </div>
      </div>

      {showCsvImport && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            CSV Öğrenci Listesi Yapıştır (Ad Soyad, E-posta)
          </p>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Ad Soyad,E-posta\nDeniz Yılmaz,deniz@ornek.com\nEge Demir,ege@ornek.com'}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
          {rosterPreview.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {rosterPreview.length} öğrenci satırı doğrulandı (Davet kodu: {activeGroup.davetKodu}):
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      const inviteCsv = buildClassInviteBatchCsv({
                        grupAdi: activeGroup.grupAdi,
                        davetKodu: activeGroup.davetKodu,
                        roster: rosterPreview,
                      });
                      downloadCsvFile(`davet-listesi-${activeGroup.grupId}-${dateKey}.csv`, inviteCsv);
                      setNotice(`${rosterPreview.length} öğrenci için davet kodlu CSV indirildi.`);
                    }}
                  >
                    <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
                    Davet CSV İndir
                  </GlassActionButton>
                  <GlassActionButton
                    type="button"
                    variant="primary"
                    size="xs"
                    onClick={() => {
                      const message = buildClassInviteMessageText({
                        grupAdi: activeGroup.grupAdi,
                        davetKodu: activeGroup.davetKodu,
                        count: rosterPreview.length,
                      });
                      navigator.clipboard?.writeText(message).catch(() => undefined);
                      setNotice(`Sınıf davet mesajı panoya kopyalandı (${activeGroup.davetKodu}).`);
                    }}
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    Davet Mesajı Kopyala
                  </GlassActionButton>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rosterPreview.slice(0, 12).map((row, idx) => (
                  <span
                    key={`${row.adSoyad}-${idx}`}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-200"
                  >
                    {row.adSoyad}
                    {row.email ? ` (${row.email})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(activeGroup.uyeler ?? []).map((m) => {
          const rec = records[m.userId] ?? {
            studentId: m.userId,
            status: 'katildi' as AttendanceStatus,
            homeworkDone: true,
          };
          return (
            <div
              key={m.userId}
              className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {m.adSoyad}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={rec.homeworkDone}
                    onChange={(e) =>
                      updateEntry(m.userId, { homeworkDone: e.target.checked })
                    }
                    className="rounded border-slate-300 accent-emerald-600"
                  />
                  Ödev Tam
                </label>
              </div>
              <div className="flex items-center gap-1">
                {(['katildi', 'gec', 'yok'] as AttendanceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateEntry(m.userId, { status: st })}
                    className={`flex-1 rounded-md border px-2 py-1 text-[10.5px] font-semibold transition ${
                      rec.status === st
                        ? st === 'katildi'
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : st === 'gec'
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-red-500 bg-red-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-300'
                    }`}
                  >
                    {st === 'katildi' ? 'Katıldı' : st === 'gec' ? 'Geç' : 'Yok'}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// #9: Sınav Kağıdı / Konu Dağılımı Şablonu
// ============================================================

export function ExamBlueprintPanel({ teacherUid }: { teacherUid: string }) {
  const storageKey = `timecoach_exam_blueprints_v1_${teacherUid}`;
  const [templates, setTemplates] = useState<ExamBlueprintTemplate[]>(() =>
    readPowerJson<ExamBlueprintTemplate[]>(storageKey, [
      {
        id: 'bp-1',
        title: '11-A Matematik 2. Yazılı Şablonu',
        createdAt: new Date().toISOString(),
        questions: [
          { number: 1, dersAdi: 'Matematik', topic: 'Fonksiyonlar', wrongCount: 4, totalStudents: 20 },
          { number: 2, dersAdi: 'Matematik', topic: 'Türev', wrongCount: 13, totalStudents: 20 },
          { number: 3, dersAdi: 'Matematik', topic: 'Ekstremum', wrongCount: 15, totalStudents: 20 },
          { number: 4, dersAdi: 'Matematik', topic: 'Parabol', wrongCount: 6, totalStudents: 20 },
        ],
      },
    ])
  );
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newWrong, setNewWrong] = useState(5);
  const [newTotal, setNewTotal] = useState(20);

  const loadedKeyRef = useRef(storageKey);
  const hydratedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedKeyRef.current = null;
    if (loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      const next = readPowerJson<ExamBlueprintTemplate[]>(storageKey, []);
      setTemplates(next);
      setSelectedId(next[0]?.id ?? '');
    }
    void fetchPowerSuiteScopeResult<ExamBlueprintTemplate[]>('blueprints', storageKey, []).then(
      (result) => {
        if (!active) return;
        hydratedKeyRef.current = storageKey;
        if (result.found && Array.isArray(result.data)) {
          setTemplates(result.data);
          setSelectedId(result.data[0]?.id ?? '');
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
      void savePowerSuiteScope('blueprints', storageKey, templates);
    } else {
      writePowerJson(storageKey, templates);
    }
  }, [templates, storageKey]);

  const active = templates.find((t) => t.id === selectedId) ?? templates[0] ?? null;
  const analysis = useMemo(
    () => analyzeBlueprintErrors(active?.questions ?? []),
    [active]
  );

  const handleCreateTemplate = () => {
    if (!newTitle.trim()) return;
    const item: ExamBlueprintTemplate = {
      id: `bp-${Date.now()}`,
      title: newTitle.trim(),
      createdAt: new Date().toISOString(),
      questions: [],
    };
    setTemplates((prev) => [item, ...prev]);
    setSelectedId(item.id);
    setNewTitle('');
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !newTopic.trim()) return;
    const totalStudents = Math.max(1, Number(newTotal) || 20);
    const wrongCount = Math.min(totalStudents, Math.max(0, Number(newWrong) || 0));
    const q: ExamBlueprintQuestion = {
      number: active.questions.length + 1,
      dersAdi: 'Genel',
      topic: newTopic.trim(),
      wrongCount,
      totalStudents,
    };
    setTemplates((prev) =>
      prev.map((t) => (t.id === active.id ? { ...t, questions: [...t.questions, q] } : t))
    );
    setNewTopic('');
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Sınav Kağıdı &amp; Konu Dağılımı Şablonu
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Soru–kazanım eşleşmelerini kaydedin ve sınıf genelinde en çok hata yapılan soruları tek grafikte görün.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Yeni şablon adı"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
          />
          <GlassActionButton type="button" variant="primary" size="xs" onClick={handleCreateTemplate}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            Şablon Oluştur
          </GlassActionButton>
          {active && active.questions.length > 0 && (
            <GlassActionButton
              type="button"
              variant="secondary"
              size="xs"
              onClick={() => {
                const csv = buildCsvDocument(
                  ['Şablon', 'Soru No', 'Konu', 'Yanlış Sayısı', 'Sınıf Mevcudu', 'Hata %'],
                  analysis.ranked.map((q) => [
                    active.title,
                    q.number,
                    q.topic,
                    q.wrongCount,
                    q.totalStudents,
                    q.errorPct,
                  ])
                );
                downloadCsvFile(`sinav-analiz-${active.id}.csv`, csv);
              }}
            >
              <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
              Analiz CSV İndir
            </GlassActionButton>
          )}
        </div>
      </div>

      {templates.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active?.id === t.id
                  ? 'border-sky-400 bg-sky-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-slate-200'
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>
      )}

      {active && (
        <div className="space-y-4">
          <form onSubmit={handleAddQuestion} className="grid gap-2 sm:grid-cols-4 items-end rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
            <label className="sm:col-span-2 text-xs text-slate-700 dark:text-slate-300">
              Soru #{active.questions.length + 1} Kazanım / Konu
              <input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Örn: İntegral Alan Hesabı"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
              />
            </label>
            <label className="text-xs text-slate-700 dark:text-slate-300">
              Yanlış / Sınıf
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={newWrong}
                  onChange={(e) => setNewWrong(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={newTotal}
                  onChange={(e) => setNewTotal(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                />
              </div>
            </label>
            <GlassActionButton type="submit" variant="emerald" size="xs">
              Soru Ekle
            </GlassActionButton>
          </form>

          <div className="space-y-2">
            {analysis.ranked.map((q) => (
              <div key={q.number} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Soru {q.number} · {q.topic}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {q.wrongCount}/{q.totalStudents} yanlış (%{q.errorPct})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
                  <div
                    className={`h-full transition-all ${
                      q.errorPct >= 60 ? 'bg-red-500' : q.errorPct >= 35 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${q.errorPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================
// #10: Bireysel Öğrenci Gelişim Notu & Müdahale Geçmişi
// ============================================================

export function TeacherStudentNotesCard({
  classGroups,
}: {
  classGroups: ClassGroupSummary[];
}) {
  const students = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of classGroups) {
      for (const u of g.uyeler ?? []) {
        if (!map.has(u.userId)) map.set(u.userId, u.adSoyad);
      }
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classGroups]);

  const [selectedStudentId, setSelectedStudentId] = useState<number>(students[0]?.id ?? 0);
  const notesKey = 'timecoach_teacher_private_notes_v1';
  const impactKey = 'timecoach_teacher_remedial_impact_v1';

  const [notes, setNotes] = useState<TeacherStudentNote[]>(() =>
    readPowerJson<TeacherStudentNote[]>(notesKey, [])
  );
  const [impacts, setImpacts] = useState<RemedialImpactEntry[]>(() =>
    readPowerJson<RemedialImpactEntry[]>(impactKey, [
      {
        id: 'imp-1',
        studentId: students[0]?.id ?? 0,
        topic: 'Türev ve Ekstremum',
        assignedDate: '2026-12-10',
        beforePct: 39,
        afterPct: 68,
      },
    ])
  );
  const [text, setText] = useState('');
  const [showImpactForm, setShowImpactForm] = useState(false);
  const [impactTopic, setImpactTopic] = useState('');
  const [impactBefore, setImpactBefore] = useState(40);
  const [impactAfter, setImpactAfter] = useState(70);
  const hydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    hydratedRef.current = false;
    Promise.all([
      fetchPowerSuiteScopeResult<TeacherStudentNote[]>('private_notes', notesKey, []),
      fetchPowerSuiteScopeResult<RemedialImpactEntry[]>('remedial_impacts', impactKey, []),
    ]).then(([remoteNotes, remoteImpacts]) => {
      if (!active) return;
      hydratedRef.current = true;
      if (remoteNotes.found && Array.isArray(remoteNotes.data)) setNotes(remoteNotes.data);
      if (remoteImpacts.found && Array.isArray(remoteImpacts.data)) setImpacts(remoteImpacts.data);
    });
    return () => {
      active = false;
    };
  }, [notesKey, impactKey]);

  useEffect(() => {
    if (hydratedRef.current) {
      void savePowerSuiteScope('private_notes', notesKey, notes);
    } else {
      writePowerJson(notesKey, notes);
    }
  }, [notes, notesKey]);

  useEffect(() => {
    if (hydratedRef.current) {
      void savePowerSuiteScope('remedial_impacts', impactKey, impacts);
    } else {
      writePowerJson(impactKey, impacts);
    }
  }, [impacts, impactKey]);

  if (students.length === 0) return null;
  const activeId = students.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : students[0].id;
  const studentNotes = notes.filter((n) => n.studentId === activeId);
  const studentImpacts = impacts.filter((i) => i.studentId === activeId);
  const impactSummary = summarizeRemedialImpact(studentImpacts);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setNotes((prev) => [
      {
        id: `tn-${Date.now()}`,
        studentId: activeId,
        text: text.trim(),
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setText('');
  };

  const handleSaveImpact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!impactTopic.trim()) return;
    const beforePct = Math.max(0, Math.min(100, Math.round(Number(impactBefore) || 0)));
    const afterPct = Math.max(0, Math.min(100, Math.round(Number(impactAfter) || 0)));
    setImpacts((prev) => [
      {
        id: `imp-${Date.now()}`,
        studentId: activeId,
        topic: impactTopic.trim(),
        assignedDate: getLocalDateKey(),
        beforePct,
        afterPct,
      },
      ...prev,
    ]);
    setImpactTopic('');
    setShowImpactForm(false);
  };

  return (
    <section className="tc-glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Bireysel Gözlem Notları &amp; Müdahale Geçmişi (Yalnızca Öğretmen)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Özel gözlem notları öğrenci ve veliye görünmez; telafi paketlerinin öncesi/sonrası etkisi özetlenir.
          </p>
        </div>

        <select
          value={activeId}
          onChange={(e) => setSelectedStudentId(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
        >
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <form onSubmit={handleAddNote} className="space-y-2">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Özel gözlem notu ekle (ör. Şekil sorularında süre uzuyor)..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-white"
            />
            <GlassActionButton type="submit" variant="primary" size="xs">
              <FileText className="h-3 w-3" aria-hidden="true" />
              Gözlem Notu Kaydet
            </GlassActionButton>
          </form>

          <div className="space-y-1.5">
            {studentNotes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Bu öğrenci için henüz özel not yok.</p>
            ) : (
              studentNotes.map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]">
                  <div>
                    <p className="text-slate-800 dark:text-slate-200">{n.text}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(n.createdAt).toLocaleDateString('tr-TR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                    className="text-slate-400 hover:text-red-500"
                    aria-label="Gözlem notunu sil"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Telafi Etkisi ({impactSummary.count} kayıt · Ort. {impactSummary.avgDeltaPct >= 0 ? `+${impactSummary.avgDeltaPct}` : impactSummary.avgDeltaPct}%)
            </span>
            <GlassActionButton type="button" variant="secondary" size="xs" onClick={() => setShowImpactForm((v) => !v)}>
              {showImpactForm ? 'Vazgeç' : '+ Sonuç Kaydet'}
            </GlassActionButton>
          </div>
          {showImpactForm && (
            <form
              onSubmit={handleSaveImpact}
              className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]"
            >
              <input
                value={impactTopic}
                onChange={(e) => setImpactTopic(e.target.value)}
                placeholder="Konu adı (ör. İntegral Alan)"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-slate-600 dark:text-slate-300">
                  Önceki %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={impactBefore}
                    onChange={(e) => setImpactBefore(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-600 dark:text-slate-300">
                  Sonraki %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={impactAfter}
                    onChange={(e) => setImpactAfter(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-[#252d3d] dark:bg-[#0d1017] dark:text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <GlassActionButton type="submit" variant="emerald" size="xs">
                  Kaydet
                </GlassActionButton>
              </div>
            </form>
          )}
          {studentImpacts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Bu öğrenci için henüz telafi karşılaştırması eklenmedi.</p>
          ) : (
            studentImpacts.map((imp) => (
              <div key={imp.id} className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-xs dark:border-emerald-500/25 dark:bg-emerald-950/20">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{imp.topic}</span>
                  <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-300">
                    %{imp.beforePct} → %{imp.afterPct} ({imp.afterPct - imp.beforePct >= 0 ? `+${imp.afterPct - imp.beforePct}` : imp.afterPct - imp.beforePct}%)
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">{imp.assignedDate}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// Çoklu Şube / Sınıf Karşılaştırma Kartı
// ============================================================

export function ClassComparisonCard({
  classGroups,
  studentDetailsById,
  stats,
}: {
  classGroups: ClassGroupSummary[];
  studentDetailsById: Record<number, TeacherStudentDetail | undefined>;
  stats?: TeacherPilotStats | null;
}) {
  const metrics = useMemo(() => {
    const groups = classGroups.map((g) => ({
      grupId: g.grupId,
      grupAdi: g.grupAdi,
      studentIds: (g.uyeler ?? []).map((u) => u.userId),
    }));
    const studentStats: Record<
      number,
      { weeklyFocusMin: number; completionPct: number; warningCount: number }
    > = {};
    for (const [idStr, detail] of Object.entries(studentDetailsById)) {
      if (!detail) continue;
      const totalBlocks = detail.tamamlananBlokSayisi + detail.bekleyenBlokSayisi;
      const completionPct =
        totalBlocks > 0 ? Math.round((detail.tamamlananBlokSayisi / totalBlocks) * 100) : 0;
      studentStats[Number(idStr)] = {
        weeklyFocusMin: detail.toplamOdakDakika,
        completionPct,
        warningCount: 0,
      };
    }
    const computed = buildClassComparisonMetrics({ groups, studentStats });
    const perGroup = stats?.sinifBazliIstatistikler;
    return computed.map((item) => {
      const serverGroup = perGroup?.[item.grupId];
      if (serverGroup) {
        return {
          ...item,
          avgFocusMin: Math.round(serverGroup.ortalamaHaftalikOdakDk),
          avgCompletionPct: Math.round(serverGroup.ortalamaTamamlanmaOrani),
          avgWarnings: Number((serverGroup.ortalamaDikkatUyarisi ?? 0).toFixed(1)),
        };
      }
      return item;
    });
  }, [classGroups, studentDetailsById, stats]);

  if (metrics.length < 2) return null;

  return (
    <section
      aria-label="Şube ve sınıf karşılaştırması"
      className="tc-glass-panel rounded-2xl p-5 space-y-3"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          Şubeler / Sınıflar Arası Karşılaştırma
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Birden fazla sınıf grubunuzdaki ortalama odak süresi ve program tamamlanma oranlarını yan yana karşılaştırın.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((m) => (
          <div
            key={m.grupId}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white truncate">{m.grupAdi}</span>
              <span className="font-mono-tabular text-[11px] text-slate-500">{m.studentCount} öğrenci</span>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono-tabular text-[11px]">
              <div className="rounded-lg bg-white px-2.5 py-1.5 dark:bg-[#0d1017]">
                <p className="text-slate-500">Ort. Odak</p>
                <p className="font-bold text-sky-700 dark:text-sky-300">{m.avgFocusMin} dk</p>
              </div>
              <div className="rounded-lg bg-white px-2.5 py-1.5 dark:bg-[#0d1017]">
                <p className="text-slate-500">Tamamlanma</p>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">%{m.avgCompletionPct}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
