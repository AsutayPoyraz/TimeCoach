import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEACHER_TEMPLATES,
  addTeacherTemplate,
  deleteTeacherTemplate,
  loadTeacherTemplates,
} from './teacherTemplates';

test('teacher template library seeds defaults and supports add + delete persistence', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };

  const initial = loadTeacherTemplates(mockStorage);
  assert.equal(initial.length, DEFAULT_TEACHER_TEMPLATES.length);

  const afterAdd = addTeacherTemplate(
    {
      kind: 'assignment',
      name: 'Özel Kimya Gazlar Ödevi',
      title: 'Gazlar 15 Soru',
      description: 'İdeal gaz denkleminden 15 soru çözün.',
    },
    mockStorage
  );
  assert.equal(afterAdd.length, DEFAULT_TEACHER_TEMPLATES.length + 1);
  assert.equal(afterAdd[0].name, 'Özel Kimya Gazlar Ödevi');

  const addedId = afterAdd[0].id;
  const afterDelete = deleteTeacherTemplate(addedId, mockStorage);
  assert.equal(afterDelete.length, DEFAULT_TEACHER_TEMPLATES.length);
  assert.equal(
    loadTeacherTemplates(mockStorage).some((t) => t.id === addedId),
    false
  );
});
