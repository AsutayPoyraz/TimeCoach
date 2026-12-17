-- supabase/schema.sql
-- TimeCoach AI sunucu/Drizzle ORM (src/db/schema.ts) ile birebir hizalanmış PostgreSQL şeması.
-- Supabase SQL Editor üzerinden çalıştırarak tüm tabloları ve sütunları oluşturabilirsiniz.

CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE, -- Supabase Auth user.id (UUID)
  email TEXT NOT NULL,
  ad_soyad TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'ogrenci',
  telefon TEXT,
  sinif_duzeyi TEXT NOT NULL DEFAULT '11. Sınıf',
  hedef_sinav TEXT NOT NULL DEFAULT 'YKS (TYT + AYT)',
  gunluk_hedef_dk INTEGER NOT NULL DEFAULT 150,
  oturum_suresi_dk INTEGER NOT NULL DEFAULT 50,
  mola_suresi_dk INTEGER NOT NULL DEFAULT 10,
  odak_sesi_tercihi TEXT NOT NULL DEFAULT 'yagmur',
  abonelik_tipi TEXT NOT NULL DEFAULT 'standart',
  haftalik_musaitlik JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.study_blocks (
  block_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ders_adi TEXT NOT NULL,
  konu_notu TEXT,
  baslangic_zamani TIMESTAMPTZ NOT NULL,
  sure_dk INTEGER NOT NULL,
  mola_dk INTEGER NOT NULL DEFAULT 10,
  durum TEXT NOT NULL DEFAULT 'bekliyor',
  kaynak TEXT NOT NULL DEFAULT 'kural_motoru',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.focus_sessions (
  session_id SERIAL PRIMARY KEY,
  block_id INTEGER NOT NULL REFERENCES public.study_blocks(block_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  hedef_sure_dk INTEGER NOT NULL,
  gerceklesen_sure INTEGER NOT NULL,
  gerceklesen_saniye INTEGER NOT NULL DEFAULT 0,
  mola_verilen_dk INTEGER NOT NULL DEFAULT 0,
  engellenen_uygulama_sayisi INTEGER NOT NULL DEFAULT 0,
  kesinti_nedeni TEXT,
  veli_onay_durumu TEXT NOT NULL DEFAULT 'onaylandi',
  baslangic_zamani TIMESTAMPTZ DEFAULT NOW(),
  bitis_zamani TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.odak_onay_istekleri (
  istek_id SERIAL PRIMARY KEY,
  ogrenci_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES public.study_blocks(block_id) ON DELETE CASCADE,
  hedef_sure_dk INTEGER NOT NULL,
  gerceklesen_sure INTEGER NOT NULL,
  gerceklesen_saniye INTEGER NOT NULL DEFAULT 0,
  mola_verilen_dk INTEGER NOT NULL DEFAULT 0,
  engellenen_uygulama_sayisi INTEGER NOT NULL DEFAULT 0,
  kesinti_nedeni TEXT,
  mark_completed BOOLEAN NOT NULL DEFAULT TRUE,
  durum TEXT NOT NULL DEFAULT 'bekliyor',
  veli_notu TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  yanitlanma_zamani TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.coach_logs (
  log_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tetikleyici_durum TEXT NOT NULL,
  uretilen_mesaj TEXT NOT NULL,
  onerilen_sure_dk INTEGER,
  onerilen_ders TEXT,
  kullanici_tepkisi TEXT,
  olusturulma_zamani TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.veli_ogrenci_baglantilari (
  baglanti_id SERIAL PRIMARY KEY,
  veli_user_id INTEGER REFERENCES public.users(id) ON DELETE CASCADE,
  ogrenci_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  davet_kodu TEXT,
  kod_son_gecerlilik TIMESTAMPTZ,
  onay_durumu TEXT NOT NULL DEFAULT 'bekliyor',
  olusturulma_tarihi TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.api_baglantilari (
  baglanti_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  saglayici TEXT NOT NULL,
  secili_model TEXT,
  sifreli_api_anahtari TEXT NOT NULL,
  anahtar_son_4 TEXT NOT NULL,
  aktif_mi BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hazir_mesajlar (
  mesaj_id SERIAL PRIMARY KEY,
  baslik TEXT NOT NULL,
  cevap_metni TEXT NOT NULL,
  kategori TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.odak_odalari (
  oda_id SERIAL PRIMARY KEY,
  kurucu_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  oda_adi TEXT NOT NULL,
  davet_kodu TEXT NOT NULL UNIQUE,
  durum TEXT NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.oda_uyeleri (
  id SERIAL PRIMARY KEY,
  oda_id INTEGER NOT NULL REFERENCES public.odak_odalari(oda_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rol TEXT NOT NULL DEFAULT 'uye',
  onay_durumu TEXT NOT NULL DEFAULT 'bekliyor',
  susturuldu_mu BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.oda_mesajlari (
  mesaj_id SERIAL PRIMARY KEY,
  oda_id INTEGER NOT NULL REFERENCES public.odak_odalari(oda_id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  gonderen_tipi TEXT NOT NULL DEFAULT 'kullanici',
  gonderen_ad TEXT NOT NULL,
  icerik TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.oda_sikayetleri (
  sikayet_id SERIAL PRIMARY KEY,
  oda_id INTEGER NOT NULL REFERENCES public.odak_odalari(oda_id) ON DELETE CASCADE,
  sikayet_eden_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  hedef_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  neden TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sinif_gruplari (
  grup_id SERIAL PRIMARY KEY,
  ogretmen_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  grup_adi TEXT NOT NULL,
  davet_kodu TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.grup_uyeleri (
  id SERIAL PRIMARY KEY,
  grup_id INTEGER NOT NULL REFERENCES public.sinif_gruplari(grup_id) ON DELETE CASCADE,
  ogrenci_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.odevler (
  odev_id SERIAL PRIMARY KEY,
  grup_id INTEGER NOT NULL REFERENCES public.sinif_gruplari(grup_id) ON DELETE CASCADE,
  baslik TEXT NOT NULL,
  aciklama TEXT,
  dosya_url TEXT,
  dosya_adi TEXT,
  son_tarih TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.odev_cevaplari (
  cevap_id SERIAL PRIMARY KEY,
  odev_id INTEGER NOT NULL REFERENCES public.odevler(odev_id) ON DELETE CASCADE,
  ogrenci_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  cevap_metni TEXT,
  cevap_dosya_url TEXT,
  cevap_dosya_adi TEXT,
  not_puan TEXT,
  ogretmen_geri_bildirimi TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academic_toolkits (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.room_timer_states (
  oda_id INTEGER PRIMARY KEY REFERENCES public.odak_odalari(oda_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'idle',
  phase TEXT NOT NULL DEFAULT 'odak',
  focus_minutes INTEGER NOT NULL DEFAULT 50,
  break_minutes INTEGER NOT NULL DEFAULT 10,
  remaining_seconds_on_pause INTEGER NOT NULL DEFAULT 3000,
  phase_ends_at TEXT,
  started_by_name TEXT,
  active_participant_count INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.sinif_duyurulari (
  duyuru_id SERIAL PRIMARY KEY,
  grup_id INTEGER NOT NULL REFERENCES public.sinif_gruplari(grup_id) ON DELETE CASCADE,
  yazar_ad_soyad TEXT NOT NULL,
  baslik TEXT NOT NULL,
  icerik TEXT NOT NULL,
  oncelik TEXT NOT NULL DEFAULT 'normal',
  pinned BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.veli_hedef_sozlesmeleri (
  sozlesme_id SERIAL PRIMARY KEY,
  ogrenci_user_id INTEGER NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  veli_user_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  haftalik_odak_hedef_dk INTEGER NOT NULL DEFAULT 600,
  haftalik_blok_hedef INTEGER NOT NULL DEFAULT 10,
  ogrenci_notu TEXT NOT NULL DEFAULT '',
  veli_notu TEXT NOT NULL DEFAULT '',
  ogrenci_onayi BOOLEAN NOT NULL DEFAULT FALSE,
  veli_onayi BOOLEAN NOT NULL DEFAULT FALSE,
  odul_hedefi TEXT,
  odul_teslim_edildi BOOLEAN NOT NULL DEFAULT FALSE,
  odul_teslim_tarihi TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.veli_ogretmen_mesajlari (
  mesaj_id SERIAL PRIMARY KEY,
  gonderen_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gonderen_rol TEXT NOT NULL,
  gonderen_ad_soyad TEXT NOT NULL,
  ogrenci_user_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  ogrenci_ad_soyad TEXT,
  baslik TEXT,
  icerik TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
