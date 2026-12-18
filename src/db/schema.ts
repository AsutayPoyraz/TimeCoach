// src/db/schema.ts
// TimeCoach AI veritabanı şeması (PostgreSQL + Drizzle ORM).
// Tüm roller, veli onaylı odak oturumları, çoklu AI sağlayıcı + model seçimi,
// 25 hazır mesaj, sosyal odak odaları ve sınıf/dershane grupları dahil edilmiştir.

import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  AcademicToolkitState,
  InteractiveQuizAttempt,
  RecurringFixedSlot,
  StructuredQuizPayload,
} from '../types/timecoach.ts';

// Öğrencinin haftalık müsaitlik ve ders tercihleri JSON yapısı
export interface WeeklyAvailability {
  musaitGunler: number[]; // 0 = Pazartesi ... 6 = Pazar
  baslangicSaati: string; // Örn: "16:00"
  bitisSaati: string; // Örn: "21:30"
  dersler: Array<{
    dersAdi: string;
    haftalikSaatHedefi: number;
    oncelik: 'yuksek' | 'orta' | 'normal';
  }>;
  dikkatDagiticiSiteler: string[];
  sabitBloklar?: RecurringFixedSlot[];
}

// 1. Users Tablosu: Öğrenci (1-12 + Mezun), veli veya öğretmen profili + odak sesi tercihi
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Supabase Auth UID (UUID)
  email: text('email').notNull(),
  adSoyad: text('ad_soyad').notNull(),
  rol: text('rol').notNull().default('ogrenci'), // 'ogrenci' | 'veli' | 'ogretmen'
  telefon: text('telefon'),
  sinifDuzeyi: text('sinif_duzeyi').notNull().default('11. Sınıf'), // 1. Sınıf .. 12. Sınıf + Mezun
  hedefSinav: text('hedef_sinav').notNull().default('YKS (TYT + AYT)'),
  gunlukHedefDk: integer('gunluk_hedef_dk').notNull().default(150),
  oturumSuresiDk: integer('oturum_suresi_dk').notNull().default(50),
  molaSuresiDk: integer('mola_suresi_dk').notNull().default(10),
  odakSesiTercihi: text('odak_sesi_tercihi').notNull().default('yagmur'), // 'sessiz' | 'yagmur' | 'kafe' | 'sinav_ortami'
  abonelikTipi: text('abonelik_tipi').notNull().default('standart'),
  haftalikMusaitlik: jsonb('haftalik_musaitlik').$type<WeeklyAvailability>(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Study_Blocks Tablosu: Haftalık programa yerleştirilen ders çalışma blokları
export const studyBlocks = pgTable('study_blocks', {
  blockId: serial('block_id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  dersAdi: text('ders_adi').notNull(),
  konuNotu: text('konu_notu'),
  baslangicZamani: timestamp('baslangic_zamani').notNull(),
  sureDk: integer('sure_dk').notNull(),
  molaDk: integer('mola_dk').notNull().default(10),
  durum: text('durum').notNull().default('bekliyor'), // 'bekliyor' | 'tamamlandi' | 'atlandi'
  kaynak: text('kaynak').notNull().default('kural_motoru'), // 'kural_motoru' | 'ai_oneri' | 'manuel' | 'ogretmen'
  createdAt: timestamp('created_at').defaultNow(),
});

// 3. Focus_Sessions Tablosu: Tamamlanan veya kesintiye uğrayan odak oturumları + veli onay durumu
export const focusSessions = pgTable('focus_sessions', {
  sessionId: serial('session_id').primaryKey(),
  blockId: integer('block_id')
    .references(() => studyBlocks.blockId, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  hedefSureDk: integer('hedef_sure_dk').notNull(),
  gerceklesenSure: integer('gerceklesen_sure').notNull(),
  gerceklesenSaniye: integer('gerceklesen_saniye').notNull().default(0),
  molaVerilenDk: integer('mola_verilen_dk').notNull().default(0),
  engellenenUygulamaSayisi: integer('engellenen_uygulama_sayisi').notNull().default(0),
  kesintiNedeni: text('kesinti_nedeni'),
  veliOnayDurumu: text('veli_onay_durumu').notNull().default('onaylandi'), // 'bekliyor' | 'onaylandi' | 'reddedildi' | 'onay_gerekmiyor'
  baslangicZamani: timestamp('baslangic_zamani').defaultNow(),
  bitisZamani: timestamp('bitis_zamani').defaultNow(),
});

// 3b. Odak_Onay_Istekleri Tablosu: Öğrenci "Oturumu Kapat" dediğinde veliye giden canlı onay isteği
export const odakOnayIstekleri = pgTable('odak_onay_istekleri', {
  istekId: serial('istek_id').primaryKey(),
  ogrenciUserId: integer('ogrenci_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  blockId: integer('block_id')
    .references(() => studyBlocks.blockId, { onDelete: 'cascade' })
    .notNull(),
  hedefSureDk: integer('hedef_sure_dk').notNull(),
  gerceklesenSure: integer('gerceklesen_sure').notNull(),
  gerceklesenSaniye: integer('gerceklesen_saniye').notNull().default(0),
  molaVerilenDk: integer('mola_verilen_dk').notNull().default(0),
  engellenenUygulamaSayisi: integer('engellenen_uygulama_sayisi').notNull().default(0),
  kesintiNedeni: text('kesinti_nedeni'),
  markCompleted: boolean('mark_completed').notNull().default(true),
  durum: text('durum').notNull().default('bekliyor'), // 'bekliyor' | 'onaylandi' | 'reddedildi'
  veliNotu: text('veli_notu'),
  createdAt: timestamp('created_at').defaultNow(),
  yanitlanmaZamani: timestamp('yanitlanma_zamani'),
});

// 4. Coach_Logs Tablosu: AI Koç tarafından üretilen empatik mesajlar ve öğrenci tepkileri
export const coachLogs = pgTable('coach_logs', {
  logId: serial('log_id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tetikleyiciDurum: text('tetikleyici_durum').notNull(),
  uretilenMesaj: text('uretilen_mesaj').notNull(),
  onerilenSureDk: integer('onerilen_sure_dk'),
  onerilenDers: text('onerilen_ders'),
  kullaniciTepkisi: text('kullanici_tepkisi'),
  olusturulmaZamani: timestamp('olusturulma_zamani').defaultNow(),
});

// 5. Veli_Ogrenci_Baglantilari Tablosu
export const veliOgrenciBaglantilari = pgTable('veli_ogrenci_baglantilari', {
  baglantiId: serial('baglanti_id').primaryKey(),
  veliUserId: integer('veli_user_id').references(() => users.id, { onDelete: 'cascade' }),
  ogrenciUserId: integer('ogrenci_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  davetKodu: text('davet_kodu'),
  kodSonGecerlilik: timestamp('kod_son_gecerlilik'),
  onayDurumu: text('onay_durumu').notNull().default('bekliyor'),
  olusturulmaTarihi: timestamp('olusturulma_tarihi').defaultNow(),
});

// 6. Api_Baglantilari Tablosu: 'nvidia' | 'gemini' | 'groq' | 'evren' + seciliModel
export const apiBaglantilari = pgTable('api_baglantilari', {
  baglantiId: serial('baglanti_id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  saglayici: text('saglayici').notNull(),
  seciliModel: text('secili_model'),
  sifreliApiAnahtari: text('sifreli_api_anahtari').notNull(),
  anahtarSon4: text('anahtar_son_4').notNull(),
  aktifMi: boolean('aktif_mi').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// 7. Hazir_Mesajlar Tablosu: API anahtarı olmadan çalışan 25 hazır eğitim/motivasyon cevabı
export const hazirMesajlar = pgTable('hazir_mesajlar', {
  mesajId: serial('mesaj_id').primaryKey(),
  baslik: text('baslik').notNull(),
  cevapMetni: text('cevap_metni').notNull(),
  kategori: text('kategori').notNull(), // 'motivasyon' | 'program' | 'kaygi' | 'odak' | 'sinav_strateji'
});

// 8. Sosyal Odak Odaları (Odak_Odalari, Oda_Uyeleri, Oda_Mesajlari, Oda_Sikayetleri)
export const odakOdalari = pgTable('odak_odalari', {
  odaId: serial('oda_id').primaryKey(),
  kurucuUserId: integer('kurucu_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  odaAdi: text('oda_adi').notNull(),
  davetKodu: text('davet_kodu').notNull().unique(),
  durum: text('durum').notNull().default('aktif'), // 'aktif' | 'kapali'
  createdAt: timestamp('created_at').defaultNow(),
});

export const odaUyeleri = pgTable('oda_uyeleri', {
  id: serial('id').primaryKey(),
  odaId: integer('oda_id')
    .references(() => odakOdalari.odaId, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  rol: text('rol').notNull().default('uye'), // 'kurucu' | 'uye'
  onayDurumu: text('onay_durumu').notNull().default('bekliyor'), // 'bekliyor' | 'onaylandi' | 'engellendi'
  susturulduMu: boolean('susturuldu_mu').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const odaMesajlari = pgTable('oda_mesajlari', {
  mesajId: serial('mesaj_id').primaryKey(),
  odaId: integer('oda_id')
    .references(() => odakOdalari.odaId, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  gonderenTipi: text('gonderen_tipi').notNull().default('kullanici'), // 'kullanici' | 'ai' | 'sistem'
  gonderenAd: text('gonderen_ad').notNull(),
  icerik: text('icerik').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const odaSikayetleri = pgTable('oda_sikayetleri', {
  sikayetId: serial('sikayet_id').primaryKey(),
  odaId: integer('oda_id')
    .references(() => odakOdalari.odaId, { onDelete: 'cascade' })
    .notNull(),
  sikayetEdenUserId: integer('sikayet_eden_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  hedefUserId: integer('hedef_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  neden: text('neden').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 9. Sınıf / Dershane Grupları ve Ödevler (Sinif_Gruplari, Grup_Uyeleri, Odevler, Odev_Cevaplari)
export const sinifGruplari = pgTable('sinif_gruplari', {
  grupId: serial('grup_id').primaryKey(),
  ogretmenUserId: integer('ogretmen_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  grupAdi: text('grup_adi').notNull(),
  davetKodu: text('davet_kodu').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const grupUyeleri = pgTable('grup_uyeleri', {
  id: serial('id').primaryKey(),
  grupId: integer('grup_id')
    .references(() => sinifGruplari.grupId, { onDelete: 'cascade' })
    .notNull(),
  ogrenciUserId: integer('ogrenci_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const odevler = pgTable('odevler', {
  odevId: serial('odev_id').primaryKey(),
  grupId: integer('grup_id')
    .references(() => sinifGruplari.grupId, { onDelete: 'cascade' })
    .notNull(),
  baslik: text('baslik').notNull(),
  aciklama: text('aciklama'),
  dosyaUrl: text('dosya_url'),
  dosyaAdi: text('dosya_adi'),
  sonTarih: timestamp('son_tarih'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const odevCevaplari = pgTable('odev_cevaplari', {
  cevapId: serial('cevap_id').primaryKey(),
  odevId: integer('odev_id')
    .references(() => odevler.odevId, { onDelete: 'cascade' })
    .notNull(),
  ogrenciUserId: integer('ogrenci_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  cevapMetni: text('cevap_metni'),
  cevapDosyaUrl: text('cevap_dosya_url'),
  cevapDosyaAdi: text('cevap_dosya_adi'),
  notPuan: text('not_puan'),
  ogretmenGeriBildirimi: text('ogretmen_geri_bildirimi'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 10. Öğrenci Akademik Araç Takımı (Deneme Netleri, Yanlış Kutusu, Müfredat İlerlemesi, Sınav Takvimi, Hedef Net)
export const academicToolkits = pgTable('academic_toolkits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  payload: jsonb('payload').$type<AcademicToolkitState>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 11. Sosyal Odak Odası Senkron Zamanlayıcı Durumu
export const roomTimerStates = pgTable('room_timer_states', {
  odaId: integer('oda_id')
    .references(() => odakOdalari.odaId, { onDelete: 'cascade' })
    .primaryKey(),
  status: text('status').notNull().default('idle'),
  phase: text('phase').notNull().default('odak'),
  focusMinutes: integer('focus_minutes').notNull().default(50),
  breakMinutes: integer('break_minutes').notNull().default(10),
  remainingSecondsOnPause: integer('remaining_seconds_on_pause').notNull().default(3000),
  phaseEndsAt: text('phase_ends_at'),
  startedByName: text('started_by_name'),
  activeParticipantCount: integer('active_participant_count').notNull().default(1),
  updatedAt: text('updated_at').notNull(),
});

// 12. Sınıf Duyuruları
export const sinifDuyurulari = pgTable('sinif_duyurulari', {
  duyuruId: serial('duyuru_id').primaryKey(),
  grupId: integer('grup_id')
    .references(() => sinifGruplari.grupId, { onDelete: 'cascade' })
    .notNull(),
  yazarAdSoyad: text('yazar_ad_soyad').notNull(),
  baslik: text('baslik').notNull(),
  icerik: text('icerik').notNull(),
  oncelik: text('oncelik').notNull().default('normal'),
  pinned: boolean('pinned').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// 13. Veli–Öğrenci Haftalık Hedef Sözleşmesi
export const veliHedefSozlesmeleri = pgTable('veli_hedef_sozlesmeleri', {
  sozlesmeId: serial('sozlesme_id').primaryKey(),
  ogrenciUserId: integer('ogrenci_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  veliUserId: integer('veli_user_id').references(() => users.id, { onDelete: 'set null' }),
  haftalikOdakHedefDk: integer('haftalik_odak_hedef_dk').notNull().default(600),
  haftalikBlokHedef: integer('haftalik_blok_hedef').notNull().default(10),
  ogrenciNotu: text('ogrenci_notu').notNull().default(''),
  veliNotu: text('veli_notu').notNull().default(''),
  ogrenciOnayi: boolean('ogrenci_onayi').notNull().default(false),
  veliOnayi: boolean('veli_onayi').notNull().default(false),
  odulHedefi: text('odul_hedefi'),
  odulTeslimEdildi: boolean('odul_teslim_edildi').notNull().default(false),
  odulTeslimTarihi: timestamp('odul_teslim_tarihi'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 14. Veli–Öğretmen Mesajlaşma / Bildirim Kutusu
export const veliOgretmenMesajlari = pgTable('veli_ogretmen_mesajlari', {
  mesajId: serial('mesaj_id').primaryKey(),
  gonderenUserId: integer('gonderen_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  gonderenRol: text('gonderen_rol').notNull(), // 'veli' | 'ogretmen'
  gonderenAdSoyad: text('gonderen_ad_soyad').notNull(),
  ogrenciUserId: integer('ogrenci_user_id').references(() => users.id, { onDelete: 'set null' }),
  ogrenciAdSoyad: text('ogrenci_ad_soyad'),
  baslik: text('baslik'),
  icerik: text('icerik').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 15. Ödev İnteraktif Test Yapısı (Çıkış Testi / Telafi Paketi / Özel Quiz)
export const assignmentQuizMeta = pgTable('assignment_quiz_meta', {
  id: serial('id').primaryKey(),
  odevId: integer('odev_id')
    .references(() => odevler.odevId, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  structuredQuizJson: jsonb('structured_quiz_json').$type<StructuredQuizPayload>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 16. Öğrenci İnteraktif Test Yanıtı
export const submissionQuizAttempts = pgTable('submission_quiz_attempts', {
  id: serial('id').primaryKey(),
  cevapId: integer('cevap_id')
    .references(() => odevCevaplari.cevapId, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  attemptJson: jsonb('attempt_json').$type<InteractiveQuizAttempt>().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 17. Öğretmen Bulut Şablon Kütüphanesi & Zümre Paylaşımı
export const teacherTemplates = pgTable('teacher_templates', {
  id: serial('id').primaryKey(),
  ogretmenUserId: integer('ogretmen_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  templateId: text('template_id').notNull().unique(),
  shareCode: text('share_code'),
  kind: text('kind').notNull(),
  name: text('name').notNull(),
  authorName: text('author_name'),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull(),
  isShared: boolean('is_shared').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 18. Power Suite Çoklu Cihaz Senkronizasyon Durumu (Flashcard, Kaynaklar, Formül Notları, Yoklama, Şablonlar, Gözlem Notları)
export const powerSuiteStates = pgTable(
  'power_suite_states',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    scope: text('scope').notNull(),
    dataJson: jsonb('data_json').$type<unknown>().notNull(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [uniqueIndex('power_suite_states_user_scope_idx').on(table.userId, table.scope)]
);

// 19. Veli–Öğretmen 15 dk Randevu Talepleri (Çoklu Cihaz Senkronize)
export const parentTeacherAppointments = pgTable('parent_teacher_appointments', {
  id: serial('id').primaryKey(),
  appointmentId: text('appointment_id').notNull().unique(),
  studentUserId: integer('student_user_id').references(() => users.id, { onDelete: 'set null' }),
  studentName: text('student_name').notNull(),
  parentUserId: integer('parent_user_id').references(() => users.id, { onDelete: 'cascade' }),
  parentName: text('parent_name').notNull(),
  teacherUserId: integer('teacher_user_id').references(() => users.id, { onDelete: 'set null' }),
  date: text('date').notNull(),
  time: text('time').notNull(),
  topic: text('topic').notNull(),
  status: text('status').notNull().default('bekliyor'),
  teacherNote: text('teacher_note'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Drizzle ilişkileri (Relations)
export const usersRelations = relations(users, ({ many }) => ({
  studyBlocks: many(studyBlocks),
  focusSessions: many(focusSessions),
  coachLogs: many(coachLogs),
  apiBaglantilari: many(apiBaglantilari),
}));

export const studyBlocksRelations = relations(studyBlocks, ({ one, many }) => ({
  user: one(users, {
    fields: [studyBlocks.userId],
    references: [users.id],
  }),
  focusSessions: many(focusSessions),
}));

export const focusSessionsRelations = relations(focusSessions, ({ one }) => ({
  studyBlock: one(studyBlocks, {
    fields: [focusSessions.blockId],
    references: [studyBlocks.blockId],
  }),
  user: one(users, {
    fields: [focusSessions.userId],
    references: [users.id],
  }),
}));

export const coachLogsRelations = relations(coachLogs, ({ one }) => ({
  user: one(users, {
    fields: [coachLogs.userId],
    references: [users.id],
  }),
}));

export const veliOgrenciBaglantilariRelations = relations(
  veliOgrenciBaglantilari,
  ({ one }) => ({
    veli: one(users, {
      fields: [veliOgrenciBaglantilari.veliUserId],
      references: [users.id],
    }),
    ogrenci: one(users, {
      fields: [veliOgrenciBaglantilari.ogrenciUserId],
      references: [users.id],
    }),
  })
);

export const apiBaglantilariRelations = relations(apiBaglantilari, ({ one }) => ({
  user: one(users, {
    fields: [apiBaglantilari.userId],
    references: [users.id],
  }),
}));
