// src/utils/teacherTemplates.ts
// Öğretmen Ödev ve Mikro Müdahale (Telafi Paketi) Şablon Kütüphanesi (localStorage kalıcılığı).

import type {
  ProofQuizQuestionItem,
  StudyRecipeBlockDraft,
} from '../types/timecoach';
import type { StorageLike } from './phase3Features';

export type TeacherTemplateKind = 'assignment' | 'remedial' | 'study_recipe';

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
  recipeBlocks?: StudyRecipeBlockDraft[];
  shareCode?: string | null;
  authorName?: string | null;
  syncedToCloud?: boolean;
  createdAt: string;
}

const STORAGE_KEY = 'tc_teacher_templates_v1';
const ZUMRE_SHARE_STORAGE_KEY = 'tc_teacher_zumre_shares_v1';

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
  {
    id: 'tpl-recipe-turev-kamp',
    kind: 'study_recipe',
    name: 'Türev 3 Günlük Hızlı Kamp',
    title: 'Türev & Ekstremum 3 Günlük Reçete',
    description: 'Kavram özeti, işaret tablosu ve karma soru çözümü için 3 günlük ardışık çalışma reçetesi.',
    subject: 'Matematik',
    recipeBlocks: [
      { dayOffset: 0, time: '17:30', dersAdi: 'Matematik', konuNotu: 'Türev alma kuralları & teğet eğimi (1. Gün)', sureDk: 40 },
      { dayOffset: 1, time: '18:00', dersAdi: 'Matematik', konuNotu: 'Artan-azalan & ekstremum işaret tablosu (2. Gün)', sureDk: 45 },
      { dayOffset: 2, time: '17:30', dersAdi: 'Matematik', konuNotu: 'Karma türev taraması + yanlış kontrolü (3. Gün)', sureDk: 40 },
    ],
    createdAt: '2026-12-10T09:15:00.000Z',
  },
  {
    id: 'tpl-recipe-tyt-toparlama',
    kind: 'study_recipe',
    name: 'TYT Deneme Sonrası Toparlama Reçetesi',
    title: 'Deneme Analizi + Hedef Telafi Reçetesi',
    description: 'Deneme sonrası yanlış soru ayrıştırma, Türkçe paragraf ve Matematik problem pekiştirmesi.',
    subject: 'Genel',
    recipeBlocks: [
      { dayOffset: 0, time: '19:00', dersAdi: 'Türkçe', konuNotu: 'Deneme yanlışları + 20 soru paragraf analizi', sureDk: 35 },
      { dayOffset: 1, time: '17:30', dersAdi: 'Matematik', konuNotu: 'Denemede kaçan problem tipleri pekiştirmesi', sureDk: 45 },
      { dayOffset: 2, time: '18:30', dersAdi: 'Fizik', konuNotu: 'Temel kavram & birim kontrol tekrarı', sureDk: 35 },
    ],
    createdAt: '2026-12-10T09:20:00.000Z',
  },
  {
    id: 'tpl-recipe-paragraf-problem',
    kind: 'study_recipe',
    name: 'Paragraf + Problem Rutin Haftası',
    title: 'Günlük 35 Dk Paragraf & Problem Rutini',
    description: 'Sınav temposunu korumak için 3 gün aralıklarla Paragraf ve Problem blokları atar.',
    subject: 'Türkçe',
    recipeBlocks: [
      { dayOffset: 0, time: '17:00', dersAdi: 'Türkçe', konuNotu: 'Süreli 20 soru paragraf rutini', sureDk: 30 },
      { dayOffset: 1, time: '17:00', dersAdi: 'Matematik', konuNotu: 'Süreli 15 soru sayı-kesir problemi', sureDk: 35 },
      { dayOffset: 3, time: '17:00', dersAdi: 'Türkçe', konuNotu: 'Anlam bilgisi & hız testi', sureDk: 30 },
    ],
    createdAt: '2026-12-10T09:25:00.000Z',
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
    const items = parsed as TeacherTemplateItem[];
    // Eski kurulumlarda study_recipe şablonları eksikse otomatik ekle
    const existingIds = new Set(items.map((i) => i.id));
    const missingRecipes = DEFAULT_TEACHER_TEMPLATES.filter(
      (d) => d.kind === 'study_recipe' && !existingIds.has(d.id)
    );
    if (missingRecipes.length > 0) {
      const merged = [...items, ...missingRecipes];
      store.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
    return items;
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

export function mergeCloudTeacherTemplates(
  localItems: TeacherTemplateItem[],
  cloudItems: TeacherTemplateItem[]
): TeacherTemplateItem[] {
  const byId = new Map<string, TeacherTemplateItem>();
  for (const item of localItems) {
    byId.set(item.id, item);
  }
  for (const item of cloudItems) {
    byId.set(item.id, { ...item, syncedToCloud: true });
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function generateLocalZumreCode(seedName = ''): string {
  const clean = seedName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2);
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `ZMR-${(clean + rand + '8472').slice(0, 6)}`;
}

export function shareLocalZumreTemplate(
  template: TeacherTemplateItem,
  authorName: string = 'Zümre Öğretmeni',
  storage?: StorageLike | null
): { shareCode: string; templates: TeacherTemplateItem[] } {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const shareCode = template.shareCode || generateLocalZumreCode(template.subject || template.name);
  const updatedTemplate: TeacherTemplateItem = {
    ...template,
    shareCode,
    authorName,
    syncedToCloud: true,
  };
  const nextTemplates = saveTeacherTemplates(
    loadTeacherTemplates(store).map((t) => (t.id === template.id ? updatedTemplate : t)),
    store
  );
  if (store) {
    try {
      const rawMap = store.getItem(ZUMRE_SHARE_STORAGE_KEY);
      const map = rawMap ? (JSON.parse(rawMap) as Record<string, TeacherTemplateItem>) : {};
      map[shareCode] = updatedTemplate;
      store.setItem(ZUMRE_SHARE_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // yoksay
    }
  }
  return { shareCode, templates: nextTemplates };
}

export function importLocalZumreTemplate(
  code: string,
  storage?: StorageLike | null
): { ok: true; imported: TeacherTemplateItem; templates: TeacherTemplateItem[] } | { ok: false; error: string } {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) {
    return { ok: false, error: 'Lütfen geçerli bir zümre paylaşım kodu girin (örn. ZMR-MAT101).' };
  }
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  let shared: TeacherTemplateItem | undefined;

  if (store) {
    try {
      const rawMap = store.getItem(ZUMRE_SHARE_STORAGE_KEY);
      if (rawMap) {
        const map = JSON.parse(rawMap) as Record<string, TeacherTemplateItem>;
        shared = map[cleanCode];
      }
    } catch {
      // yoksay
    }
  }

  // Varsayılan şablonlardan veya yerleşik demo kodlarından biriyle de eşleşebilir
  if (!shared) {
    shared = loadTeacherTemplates(store).find((t) => t.shareCode?.toUpperCase() === cleanCode);
  }
  if (!shared && cleanCode === 'ZMR-TUREV3') {
    shared = DEFAULT_TEACHER_TEMPLATES.find((t) => t.id === 'tpl-recipe-turev-kamp');
  }
  if (!shared && cleanCode === 'ZMR-NEWTON5') {
    shared = DEFAULT_TEACHER_TEMPLATES.find((t) => t.id === 'tpl-remedial-newton-5q');
  }

  if (!shared) {
    return { ok: false, error: `"${cleanCode}" koduna ait paylaşılan bir zümre şablonu bulunamadı.` };
  }

  const imported: TeacherTemplateItem = {
    ...shared,
    id: `tpl-zumre-${Date.now()}`,
    name: `${shared.name} (Zümre)`,
    shareCode: cleanCode,
    syncedToCloud: true,
    createdAt: new Date().toISOString(),
  };

  const existing = loadTeacherTemplates(store);
  const nextTemplates = saveTeacherTemplates([imported, ...existing], store);
  return { ok: true, imported, templates: nextTemplates };
}
