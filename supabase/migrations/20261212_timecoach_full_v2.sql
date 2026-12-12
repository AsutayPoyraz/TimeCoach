-- supabase/migrations/20261212_timecoach_full_v2.sql
-- TimeCoach AI v2 Tam Veritabanı Şeması, İndeksler ve auth.uid() Tabanlı RLS Politikaları

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'parent', 'teacher', 'admin')),
  full_name TEXT NOT NULL DEFAULT 'TimeCoach Kullanıcısı',
  grade TEXT NOT NULL DEFAULT '11. Sınıf',
  exam_track TEXT NOT NULL DEFAULT 'YKS (TYT + AYT)',
  theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark', 'oled')),
  xp_total INTEGER NOT NULL DEFAULT 0,
  require_parent_focus_approval BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_xp_total ON public.profiles(xp_total DESC);

-- 2. PARENT_LINKS
CREATE TABLE IF NOT EXISTS public.parent_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  link_code TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parent_links_student ON public.parent_links(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_parent ON public.parent_links(parent_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_code ON public.parent_links(link_code);

-- 3. INSTITUTIONS & INSTITUTION_MEMBERS
CREATE TABLE IF NOT EXISTS public.institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  seat_limit INTEGER NOT NULL DEFAULT 100 CHECK (seat_limit > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.institution_members (
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (institution_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_institution_members_user ON public.institution_members(user_id);

-- 4. CLASSES & CLASS_ENROLLMENTS
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  institution_id UUID REFERENCES public.institutions(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.class_enrollments (
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_classes_teacher ON public.classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_classes_institution ON public.classes(institution_id);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student ON public.class_enrollments(student_id);

-- 5. EXAM_SCHEDULES
CREATE TABLE IF NOT EXISTS public.exam_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  exam_title TEXT NOT NULL,
  subject TEXT NOT NULL,
  exam_date TIMESTAMPTZ NOT NULL,
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence NUMERIC NOT NULL DEFAULT 1.0,
  source_file_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_schedules_student_date ON public.exam_schedules(student_id, exam_date);

-- 6. STUDY_BLOCKS
CREATE TABLE IF NOT EXISTS public.study_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  start_at TIMESTAMPTZ NOT NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 5 AND 240),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'missed', 'rescued')),
  rescheduled_from_id UUID REFERENCES public.study_blocks(id) ON DELETE SET NULL,
  compression_ratio NUMERIC NOT NULL DEFAULT 1.0,
  is_rescue_block BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_by_teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_blocks_student_start ON public.study_blocks(student_id, start_at);
CREATE INDEX IF NOT EXISTS idx_study_blocks_status ON public.study_blocks(student_id, status);

-- 7. MICRO_START_LOGS
CREATE TABLE IF NOT EXISTS public.micro_start_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id UUID NOT NULL REFERENCES public.study_blocks(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  converted_to_full_session BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_micro_start_logs_student ON public.micro_start_logs(student_id, created_at DESC);

-- 8. MISTAKE_CARDS
CREATE TABLE IF NOT EXISTS public.mistake_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  curriculum_topic_id TEXT,
  error_reason TEXT NOT NULL,
  first_hint TEXT,
  solution_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT,
  ocr_text TEXT,
  twin_question JSONB,
  ease_factor NUMERIC NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 1,
  repetition_count INTEGER NOT NULL DEFAULT 0,
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mistake_cards_student_review ON public.mistake_cards(student_id, next_review_at);

-- 9. FOCUS_SESSIONS
CREATE TABLE IF NOT EXISTS public.focus_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  block_id UUID REFERENCES public.study_blocks(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  planned_min INTEGER NOT NULL,
  actual_min INTEGER NOT NULL,
  proof_required BOOLEAN NOT NULL DEFAULT FALSE,
  quiz_score INTEGER,
  quiz_questions JSONB,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_student_created ON public.focus_sessions(student_id, created_at DESC);

-- 10. DISTRACTION_EVENTS
CREATE TABLE IF NOT EXISTS public.distraction_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.focus_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  domain TEXT NOT NULL DEFAULT 'tab_switch',
  duration_sec INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL CHECK (source IN ('extension', 'visibility_api', 'manual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_distraction_events_student ON public.distraction_events(student_id, created_at DESC);

-- 11. WEEKLY_PARENT_DIGESTS
CREATE TABLE IF NOT EXISTS public.weekly_parent_digests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  consistency_score INTEGER NOT NULL CHECK (consistency_score BETWEEN 0 AND 100),
  ai_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  conversation_starter TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, parent_id, week_start)
);

-- 12. FAMILY_REWARDS
CREATE TABLE IF NOT EXISTS public.family_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  required_xp INTEGER NOT NULL CHECK (required_xp > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'claimed', 'fulfilled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_rewards_student ON public.family_rewards(student_id, status);

-- 13. PARENT_CHEERS
CREATE TABLE IF NOT EXISTS public.parent_cheers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL,
  message TEXT NOT NULL,
  seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parent_cheers_student ON public.parent_cheers(student_id, created_at DESC);

-- 14. CURRICULUM_MASTERY
CREATE TABLE IF NOT EXISTS public.curriculum_mastery (
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic_name TEXT NOT NULL,
  mastery_score NUMERIC NOT NULL DEFAULT 0 CHECK (mastery_score BETWEEN 0 AND 100),
  mistake_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, topic_id)
);

CREATE INDEX IF NOT EXISTS idx_curriculum_mastery_subject ON public.curriculum_mastery(subject, mastery_score);

-- 15. ASSIGNMENTS
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  topic_id TEXT,
  due_at TIMESTAMPTZ,
  target_student_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  study_duration_min INTEGER NOT NULL DEFAULT 25,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assignments_class ON public.assignments(class_id, created_at DESC);

-- 16. STUDY_ROOMS, ROOM_MESSAGES, USER_XP_LEDGER, VOICE_COACH_SESSIONS
CREATE TABLE IF NOT EXISTS public.study_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  focus_min INTEGER NOT NULL DEFAULT 50,
  break_min INTEGER NOT NULL DEFAULT 10,
  timer_status TEXT NOT NULL DEFAULT 'idle' CHECK (timer_status IN ('idle', 'running', 'paused')),
  timer_phase TEXT NOT NULL DEFAULT 'focus' CHECK (timer_phase IN ('focus', 'break')),
  phase_ends_at TIMESTAMPTZ,
  remaining_sec INTEGER NOT NULL DEFAULT 3000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.study_room_members (
  room_id UUID NOT NULL REFERENCES public.study_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'muted', 'kicked')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.room_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.study_rooms(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_type TEXT NOT NULL DEFAULT 'user' CHECK (sender_type IN ('user', 'ai', 'system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_messages_room_created ON public.room_messages(room_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.user_xp_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  delta_xp INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_xp_ledger_week ON public.user_xp_ledger(week_key, user_id);

CREATE TABLE IF NOT EXISTS public.voice_coach_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  model_name TEXT NOT NULL,
  transcript JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('active', 'completed', 'error')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_coach_sessions_student ON public.voice_coach_sessions(student_id, created_at DESC);

-- ====================================================================
-- HELPER FUNCTIONS & RLS POLICIES (auth.uid() TABANLI)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.is_linked_parent(target_student_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parent_links pl
    WHERE pl.student_id = target_student_id
      AND pl.parent_id = auth.uid()
      AND pl.verified = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_student(target_student_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_enrollments ce
    JOIN public.classes c ON c.id = ce.class_id
    WHERE ce.student_id = target_student_id
      AND c.teacher_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_institution_admin(target_institution_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.institution_members im
    WHERE im.institution_id = target_institution_id
      AND im.user_id = auth.uid()
      AND im.role = 'admin'
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.micro_start_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mistake_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distraction_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_parent_digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_cheers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_xp_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_coach_sessions ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_linked_parent(id)
    OR public.is_teacher_of_student(id)
  );

DROP POLICY IF EXISTS profiles_insert_policy ON public.profiles;
CREATE POLICY profiles_insert_policy ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_policy ON public.profiles;
CREATE POLICY profiles_update_policy ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Parent Links Policies
DROP POLICY IF EXISTS parent_links_select_policy ON public.parent_links;
CREATE POLICY parent_links_select_policy ON public.parent_links
  FOR SELECT USING (student_id = auth.uid() OR parent_id = auth.uid() OR (verified = FALSE AND expires_at > NOW()));

DROP POLICY IF EXISTS parent_links_insert_policy ON public.parent_links;
CREATE POLICY parent_links_insert_policy ON public.parent_links
  FOR INSERT WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS parent_links_update_policy ON public.parent_links;
CREATE POLICY parent_links_update_policy ON public.parent_links
  FOR UPDATE USING (student_id = auth.uid() OR parent_id = auth.uid() OR (parent_id IS NULL AND expires_at > NOW()))
  WITH CHECK (student_id = auth.uid() OR parent_id = auth.uid());

DROP POLICY IF EXISTS parent_links_delete_policy ON public.parent_links;
CREATE POLICY parent_links_delete_policy ON public.parent_links
  FOR DELETE USING (student_id = auth.uid() OR parent_id = auth.uid());

-- Institutions & Members Policies
DROP POLICY IF EXISTS institutions_select_policy ON public.institutions;
CREATE POLICY institutions_select_policy ON public.institutions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.institution_members im
      WHERE im.institution_id = id AND im.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS institutions_insert_policy ON public.institutions;
CREATE POLICY institutions_insert_policy ON public.institutions
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS institution_members_select_policy ON public.institution_members;
CREATE POLICY institution_members_select_policy ON public.institution_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_institution_admin(institution_id));

DROP POLICY IF EXISTS institution_members_manage_policy ON public.institution_members;
CREATE POLICY institution_members_manage_policy ON public.institution_members
  FOR ALL USING (public.is_institution_admin(institution_id) OR user_id = auth.uid())
  WITH CHECK (public.is_institution_admin(institution_id) OR user_id = auth.uid());

-- Classes & Enrollments Policies
DROP POLICY IF EXISTS classes_select_policy ON public.classes;
CREATE POLICY classes_select_policy ON public.classes
  FOR SELECT USING (
    teacher_id = auth.uid()
    OR (institution_id IS NOT NULL AND public.is_institution_admin(institution_id))
    OR EXISTS (SELECT 1 FROM public.class_enrollments ce WHERE ce.class_id = id AND ce.student_id = auth.uid())
  );

DROP POLICY IF EXISTS classes_write_policy ON public.classes;
CREATE POLICY classes_write_policy ON public.classes
  FOR ALL USING (teacher_id = auth.uid() OR (institution_id IS NOT NULL AND public.is_institution_admin(institution_id)))
  WITH CHECK (teacher_id = auth.uid() OR (institution_id IS NOT NULL AND public.is_institution_admin(institution_id)));

DROP POLICY IF EXISTS class_enrollments_select_policy ON public.class_enrollments;
CREATE POLICY class_enrollments_select_policy ON public.class_enrollments
  FOR SELECT USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_id = auth.uid())
  );

DROP POLICY IF EXISTS class_enrollments_write_policy ON public.class_enrollments;
CREATE POLICY class_enrollments_write_policy ON public.class_enrollments
  FOR ALL USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_id = auth.uid())
  )
  WITH CHECK (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_id = auth.uid())
  );

-- Exam Schedules Policies
DROP POLICY IF EXISTS exam_schedules_policy ON public.exam_schedules;
CREATE POLICY exam_schedules_policy ON public.exam_schedules
  FOR ALL USING (student_id = auth.uid() OR public.is_linked_parent(student_id) OR public.is_teacher_of_student(student_id))
  WITH CHECK (student_id = auth.uid());

-- Study Blocks Policies
DROP POLICY IF EXISTS study_blocks_select_policy ON public.study_blocks;
CREATE POLICY study_blocks_select_policy ON public.study_blocks
  FOR SELECT USING (student_id = auth.uid() OR public.is_linked_parent(student_id) OR public.is_teacher_of_student(student_id));

DROP POLICY IF EXISTS study_blocks_write_policy ON public.study_blocks;
CREATE POLICY study_blocks_write_policy ON public.study_blocks
  FOR ALL USING (student_id = auth.uid() OR assigned_by_teacher_id = auth.uid() OR public.is_teacher_of_student(student_id))
  WITH CHECK (student_id = auth.uid() OR assigned_by_teacher_id = auth.uid() OR public.is_teacher_of_student(student_id));

-- Micro Start Logs Policies
DROP POLICY IF EXISTS micro_start_logs_policy ON public.micro_start_logs;
CREATE POLICY micro_start_logs_policy ON public.micro_start_logs
  FOR ALL USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

-- Mistake Cards Policies
DROP POLICY IF EXISTS mistake_cards_select_policy ON public.mistake_cards;
CREATE POLICY mistake_cards_select_policy ON public.mistake_cards
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_of_student(student_id));

DROP POLICY IF EXISTS mistake_cards_write_policy ON public.mistake_cards;
CREATE POLICY mistake_cards_write_policy ON public.mistake_cards
  FOR ALL USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

-- Focus Sessions & Distraction Events Policies
DROP POLICY IF EXISTS focus_sessions_select_policy ON public.focus_sessions;
CREATE POLICY focus_sessions_select_policy ON public.focus_sessions
  FOR SELECT USING (student_id = auth.uid() OR public.is_linked_parent(student_id) OR public.is_teacher_of_student(student_id));

DROP POLICY IF EXISTS focus_sessions_write_policy ON public.focus_sessions;
CREATE POLICY focus_sessions_write_policy ON public.focus_sessions
  FOR ALL USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS distraction_events_policy ON public.distraction_events;
CREATE POLICY distraction_events_policy ON public.distraction_events
  FOR ALL USING (student_id = auth.uid() OR public.is_linked_parent(student_id))
  WITH CHECK (student_id = auth.uid());

-- Weekly Parent Digests Policies
DROP POLICY IF EXISTS weekly_parent_digests_policy ON public.weekly_parent_digests;
CREATE POLICY weekly_parent_digests_policy ON public.weekly_parent_digests
  FOR ALL USING (parent_id = auth.uid() OR student_id = auth.uid())
  WITH CHECK (parent_id = auth.uid());

-- Family Rewards Policies
DROP POLICY IF EXISTS family_rewards_select_policy ON public.family_rewards;
CREATE POLICY family_rewards_select_policy ON public.family_rewards
  FOR SELECT USING (parent_id = auth.uid() OR student_id = auth.uid());

DROP POLICY IF EXISTS family_rewards_insert_policy ON public.family_rewards;
CREATE POLICY family_rewards_insert_policy ON public.family_rewards
  FOR INSERT WITH CHECK (parent_id = auth.uid() AND public.is_linked_parent(student_id));

DROP POLICY IF EXISTS family_rewards_update_policy ON public.family_rewards;
CREATE POLICY family_rewards_update_policy ON public.family_rewards
  FOR UPDATE USING (parent_id = auth.uid() OR student_id = auth.uid())
  WITH CHECK (parent_id = auth.uid() OR student_id = auth.uid());

-- Parent Cheers Policies
DROP POLICY IF EXISTS parent_cheers_select_policy ON public.parent_cheers;
CREATE POLICY parent_cheers_select_policy ON public.parent_cheers
  FOR SELECT USING (parent_id = auth.uid() OR student_id = auth.uid());

DROP POLICY IF EXISTS parent_cheers_insert_policy ON public.parent_cheers;
CREATE POLICY parent_cheers_insert_policy ON public.parent_cheers
  FOR INSERT WITH CHECK (parent_id = auth.uid() AND public.is_linked_parent(student_id));

DROP POLICY IF EXISTS parent_cheers_update_policy ON public.parent_cheers;
CREATE POLICY parent_cheers_update_policy ON public.parent_cheers
  FOR UPDATE USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

-- Curriculum Mastery Policies
DROP POLICY IF EXISTS curriculum_mastery_select_policy ON public.curriculum_mastery;
CREATE POLICY curriculum_mastery_select_policy ON public.curriculum_mastery
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_of_student(student_id) OR public.is_linked_parent(student_id));

DROP POLICY IF EXISTS curriculum_mastery_write_policy ON public.curriculum_mastery;
CREATE POLICY curriculum_mastery_write_policy ON public.curriculum_mastery
  FOR ALL USING (student_id = auth.uid() OR public.is_teacher_of_student(student_id))
  WITH CHECK (student_id = auth.uid() OR public.is_teacher_of_student(student_id));

-- Assignments Policies
DROP POLICY IF EXISTS assignments_select_policy ON public.assignments;
CREATE POLICY assignments_select_policy ON public.assignments
  FOR SELECT USING (
    teacher_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.class_enrollments ce WHERE ce.class_id = class_id AND ce.student_id = auth.uid())
  );

DROP POLICY IF EXISTS assignments_write_policy ON public.assignments;
CREATE POLICY assignments_write_policy ON public.assignments
  FOR ALL USING (teacher_id = auth.uid()) WITH CHECK (teacher_id = auth.uid());

-- Study Rooms, Members, Messages Policies
DROP POLICY IF EXISTS study_rooms_select_policy ON public.study_rooms;
CREATE POLICY study_rooms_select_policy ON public.study_rooms
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS study_rooms_write_policy ON public.study_rooms;
CREATE POLICY study_rooms_write_policy ON public.study_rooms
  FOR ALL USING (host_id = auth.uid()) WITH CHECK (host_id = auth.uid());

DROP POLICY IF EXISTS study_room_members_policy ON public.study_room_members;
CREATE POLICY study_room_members_policy ON public.study_room_members
  FOR ALL USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.study_rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.study_rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  );

DROP POLICY IF EXISTS room_messages_select_policy ON public.room_messages;
CREATE POLICY room_messages_select_policy ON public.room_messages
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.study_room_members srm WHERE srm.room_id = room_id AND srm.user_id = auth.uid() AND srm.status IN ('approved', 'muted'))
  );

DROP POLICY IF EXISTS room_messages_insert_policy ON public.room_messages;
CREATE POLICY room_messages_insert_policy ON public.room_messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.study_room_members srm WHERE srm.room_id = room_id AND srm.user_id = auth.uid() AND srm.status = 'approved')
  );

-- XP Ledger & Voice Coach Sessions Policies
DROP POLICY IF EXISTS user_xp_ledger_select_policy ON public.user_xp_ledger;
CREATE POLICY user_xp_ledger_select_policy ON public.user_xp_ledger
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS user_xp_ledger_insert_policy ON public.user_xp_ledger;
CREATE POLICY user_xp_ledger_insert_policy ON public.user_xp_ledger
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS voice_coach_sessions_policy ON public.voice_coach_sessions;
CREATE POLICY voice_coach_sessions_policy ON public.voice_coach_sessions
  FOR ALL USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

-- Storage bucket for mistake card images (OCR)
INSERT INTO storage.buckets (id, name, public)
VALUES ('mistake-images', 'mistake-images', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS mistake_images_owner_policy ON storage.objects;
CREATE POLICY mistake_images_owner_policy ON storage.objects
  FOR ALL USING (bucket_id = 'mistake-images' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'mistake-images' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage bucket for exam schedule images & PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('exam-schedules', 'exam-schedules', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS exam_schedules_owner_policy ON storage.objects;
CREATE POLICY exam_schedules_owner_policy ON storage.objects
  FOR ALL USING (bucket_id = 'exam-schedules' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'exam-schedules' AND auth.uid()::text = (storage.foldername(name))[1]);

