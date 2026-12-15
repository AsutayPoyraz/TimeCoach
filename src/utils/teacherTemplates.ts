// src/utils/teacherTemplates.ts
// Öğretmen Ödev ve Mikro Müdahale (Telafi Paketi) Şablon Kütüphanesi (localStorage kalıcılığı).

import type { ProofQuizQuestionItem } from '../types/timecoach';
import type { StorageLike } from './phase3Features';

export type TeacherTemplateKind = 'assignment' | 'remedial';

export interface TeacherTemplateItem {
  id: string;
  kind: TeacherTemplateKind;
  name: string;
  title: string;
  description: string;
  subject?: string;
  topicName?: string;
  studyGuide?: string;
  studyDurationMin?: number;
  questions?: ProofQuizQuestionItem[];
  createdAt: string;
}

const STORAGE_KEY = 'tc_teacher_templates_v1';

export const DEFAULT_TEACHER_TEMPLATES: TeacherTemplateItem[] = [
  {
    id: 'tpl-assign-turev-tarama',
    kind: 'assignment',
    name: 'Türev 20 Soru Karma Tarama',
    title: 'Türev ve Ekstremum 20 Soruluk Tarama',
    description:
      'İlk 20 soruyu süre tutarak çözün; işaret tablosunda zorlandığınız soruları Yanlış Soru Kutusuna ekleyin.',
    subject: 'Matematik',
    createdAt: '2026-12-10T09:00:00.000Z',
  },
  {
    id: 'tpl-assign-paragraf-hiz',
    kind: 'assignment',
    name: 'Paragraf 30 Soru Hız Seti',
    title: 'TYT Paragraf 30 Soru Zamanlı Uygulama',
    description:
      'Maksimum 35 dakikada tamamlayın ve yanlış çıkan soru köklerini kısa notla gönderin.',
    subject: 'Türkçe',
    createdAt: '2026-12-10T09:05:00.000Z',
  },
  {
    id: 'tpl-remedial-newton-5q',
    kind: 'remedial',
    name: 'Fizik Newton Yasaları 5Q + 25 Dk Telafi',
    title: 'Newton Hareket Yasaları Mikro Telafi Paketi',
    description: 'Serbest cisim diyagramı ve sürtünme kuvveti pekiştirme paketi.',
    subject: 'Fizik',
    topicName: 'Newton Hareket Yasaları',
    studyGuide:
      'Önce her cisim için ayrı serbest cisim diyagramı çiz; net kuvvet = m·a denklemini yön işaretleriyle yazıp 5 soruyu çöz.',
    studyDurationMin: 25,
    questions: [
      {
        q: 'Sürtünmesiz yatay düzlemde 4 kg kütleli cisme 20 N yatay kuvvet etki ederse ivmesi kaç m/s² olur?',
        options: ['2', '4', '5', '8'],
        correct_index: 2,
        explanation: 'F_net = m · a => 20 = 4 · a => a = 5 m/s².',
      },
      {
        q: 'Etki-tepki kuvvet çifti ile ilgili aşağıdakilerden hangisi doğrudur?',
        options: [
          'Aynı cisme etki ederler',
          'Farklı cisimlere eşit büyüklükte ve zıt yönlü etki ederler',
          'Birbirini her zaman dengelerler',
          'Yalnızca durgun cisimlerde görülür',
        ],
        correct_index: 1,
        explanation: 'Etki ve tepki kuvvetleri farklı cisimlere etki ettiği için birbirini götürmez.',
      },
      {
        q: 'Sabit hızla hareket eden bir cisme etki eden net kuvvet için ne söylenebilir?',
        options: ['Sıfırdır', 'Sabit ve sıfırdan büyüktür', 'Zamanla artar', 'Hızla orantılıdır'],
        correct_index: 0,
        explanation: 'Eylemsizlik yasasına göre sabit hızda ivme sıfır, net kuvvet de sıfırdır.',
      },
      {
        q: 'Kütlesi 2 kg olan cisme etki eden sürtünme katsayısı k = 0,5 ise yatay yüzeydeki maksimum statik sürtünme kaç N olur? (g = 10 m/s²)',
        options: ['5 N', '10 N', '15 N', '20 N'],
        correct_index: 1,
        explanation: 'f_s = k · N = 0,5 · (2 · 10) = 10 N.',
      },
      {
        q: 'İvme-kuvvet grafiğinin eğimi aşağıdakilerden hangisini verir?',
        options: ['Kütleyi (m)', '1/Kütle (1/m)', 'Hızı (v)', 'Yolu (x)'],
        correct_index: 1,
        explanation: 'a = F/m olduğundan a-F grafiğinin eğimi a/F = 1/m verir.',
      },
    ],
    createdAt: '2026-12-10T09:10:00.000Z',
  },
];

export function loadTeacherTemplates(
  storage?: StorageLike | null
): TeacherTemplateItem[] {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return [...DEFAULT_TEACHER_TEMPLATES];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) {
      store.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_TEACHER_TEMPLATES));
      return [...DEFAULT_TEACHER_TEMPLATES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_TEACHER_TEMPLATES];
    return parsed as TeacherTemplateItem[];
  } catch {
    return [...DEFAULT_TEACHER_TEMPLATES];
  }
}

export function saveTeacherTemplates(
  templates: TeacherTemplateItem[],
  storage?: StorageLike | null
): TeacherTemplateItem[] {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (store) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(templates));
    } catch {
      // depolama kapalıysa yoksay
    }
  }
  return templates;
}

export function addTeacherTemplate(
  input: Omit<TeacherTemplateItem, 'id' | 'createdAt'>,
  storage?: StorageLike | null
): TeacherTemplateItem[] {
  const existing = loadTeacherTemplates(storage);
  const created: TeacherTemplateItem = {
    ...input,
    id: `tpl-${input.kind}-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  return saveTeacherTemplates([created, ...existing], storage);
}

export function deleteTeacherTemplate(
  id: string,
  storage?: StorageLike | null
): TeacherTemplateItem[] {
  const existing = loadTeacherTemplates(storage);
  return saveTeacherTemplates(
    existing.filter((item) => item.id !== id),
    storage
  );
}
