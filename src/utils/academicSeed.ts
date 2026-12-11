// src/utils/academicSeed.ts
// İlk giriş ve demo modu için başlangıç deneme sınavları, yanlış soru kartları,
// müfredat durumu, sınav takvimi, senkron oda zamanlayıcısı ve sınıf duyuruları.

import type {
  AcademicToolkitState,
  ClassAnnouncement,
  RoomTimerState,
} from '../types/timecoach.ts';
import { addDaysYmd, buildTrialExamRecord, toYmdLocal } from './academicFeatures.ts';

export function buildDemoAcademicState(now: Date = new Date()): AcademicToolkitState {
  const today = toYmdLocal(now);

  const exam1 = buildTrialExamRecord({
    id: 'demo-exam-1',
    sinavAdi: 'TYT Genel Deneme #1',
    sinavTipi: 'TYT',
    tarih: addDaysYmd(today, -12),
    rows: [
      { dersAdi: 'Türkçe', dogru: 28, yanlis: 8, bos: 4 },
      { dersAdi: 'Matematik', dogru: 22, yanlis: 6, bos: 12 },
      { dersAdi: 'Fizik', dogru: 4, yanlis: 2, bos: 1 },
      { dersAdi: 'Kimya', dogru: 5, yanlis: 1, bos: 1 },
    ],
  });

  const exam2 = buildTrialExamRecord({
    id: 'demo-exam-2',
    sinavAdi: 'TYT Genel Deneme #2',
    sinavTipi: 'TYT',
    tarih: addDaysYmd(today, -4),
    rows: [
      { dersAdi: 'Türkçe', dogru: 31, yanlis: 5, bos: 4 },
      { dersAdi: 'Matematik', dogru: 25, yanlis: 4, bos: 11 },
      { dersAdi: 'Fizik', dogru: 5, yanlis: 1, bos: 1 },
      { dersAdi: 'Kimya', dogru: 6, yanlis: 1, bos: 0 },
    ],
  });

  return {
    trialExams: [exam1, exam2],
    mistakeCards: [
      {
        id: 'mistake-demo-1',
        dersAdi: 'Matematik',
        konu: 'Türev — Ekstremum Noktaları',
        hataNedeni: 'dikkat_hatasi',
        notMetni: 'f\'(x)=0 kökünde işaret tablosunu tersten aldığım için yerel minimumu maksimum seçtim.',
        gorselUrl: null,
        stage: 0,
        nextReviewDate: today, // Bugün tekrarı gelmiş kart
        createdAt: addDaysYmd(today, -3) + 'T17:00:00.000Z',
        lastReviewedAt: null,
      },
      {
        id: 'mistake-demo-2',
        dersAdi: 'Fizik',
        konu: 'Optik — İnce Kenarlı Mercek',
        hataNedeni: 'bilgi_eksigi',
        notMetni: 'Cisim odak ile mercek arasındayken oluşan sanal görüntünün büyüklüğünü karıştırdım.',
        gorselUrl: null,
        stage: 1,
        nextReviewDate: addDaysYmd(today, 4),
        createdAt: addDaysYmd(today, -7) + 'T18:00:00.000Z',
        lastReviewedAt: addDaysYmd(today, -3) + 'T18:00:00.000Z',
      },
    ],
    curriculumStatus: {
      'mat-tyt-1': 'tamamlandi',
      'mat-tyt-2': 'tamamlandi',
      'mat-ayt-1': 'calisiliyor',
      'mat-ayt-3': 'tekrar_gerekli',
      'fiz-tyt-1': 'tamamlandi',
      'fiz-tyt-2': 'tekrar_gerekli',
      'tur-tyt-1': 'tamamlandi',
    },
    examEvents: [
      {
        id: 'exam-ev-demo-1',
        baslik: 'Matematik 2. Dönem Yazılısı',
        dersAdi: 'Matematik',
        tarih: addDaysYmd(today, 5),
        tur: 'okul_yazilisi',
        not: 'Türev ve İntegral başlangıç konuları dahil',
      },
      {
        id: 'exam-ev-demo-2',
        baslik: 'Kurum TYT Türkiye Geneli',
        dersAdi: 'Genel',
        tarih: addDaysYmd(today, 11),
        tur: 'deneme',
        not: 'Saat 10:00 · A Salonu',
      },
    ],
    hedefNet: 85,
  };
}

export function buildDemoRoomTimer(odaId: number): RoomTimerState {
  return {
    odaId,
    status: 'idle',
    phase: 'odak',
    focusMinutes: 50,
    breakMinutes: 10,
    remainingSecondsOnPause: 50 * 60,
    phaseEndsAt: null,
    startedByName: 'Deniz Yılmaz',
    activeParticipantCount: 3,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDemoClassAnnouncements(grupId: number): ClassAnnouncement[] {
  return [
    {
      duyuruId: 801,
      grupId,
      yazarAdSoyad: 'Ahmet Kaya',
      baslik: 'Cuma Günü Türev Değerlendirme Quiz Hatırlatması',
      icerik:
        'Cuma dersi öncesinde ödev bölümündeki 20 soruluk Türev karma testini yüklemenizi bekliyorum. Zorlandığınız adımları Yanlış Soru Kutunuza eklemeyi unutmayın.',
      oncelik: 'sinav_hatirlatma',
      pinned: true,
      createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
    },
  ];
}
