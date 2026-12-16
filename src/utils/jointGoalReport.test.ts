import test from 'node:test';
import assert from 'node:assert/strict';
import type { ParentGoalContract, ParentStudentSummary, ParentTeacherMessage } from '../types/timecoach';
import {
  buildJointGoalProposalPatch,
  buildParentPrintableReportHtml,
  buildStudentGoalResponsePatch,
  computeParentPrintableReport,
  computeTeacherPrintableReport,
  formatTeacherGoalProposalMessageBody,
  parseTeacherGoalProposalMessage,
} from './jointGoalReport';

test('joint goal proposal sets parent/teacher approval while awaiting student confirmation', () => {
  const proposal = buildJointGoalProposalPatch({
    ogrenciUserId: 10,
    proposerRole: 'ogretmen',
    haftalikOdakHedefDk: 960,
    haftalikBlokHedef: 14,
    odulHedefi: 'Hafta sonu sinema',
    note: 'Türev tekrar bloklarıyla birlikte hedefi güncelleyelim.',
  });

  assert.equal(proposal.ok, true);
  assert.ok(proposal.patch);
  assert.equal(proposal.patch.veliOnayi, true);
  assert.equal(proposal.patch.ogrenciOnayi, false);
  assert.ok(proposal.patch.veliNotu.startsWith('Öğretmen Önerisi:'));

  const contract: ParentGoalContract = {
    sozlesmeId: 1,
    ogrenciUserId: 10,
    veliUserId: 2,
    haftalikOdakHedefDk: proposal.patch.haftalikOdakHedefDk,
    haftalikBlokHedef: proposal.patch.haftalikBlokHedef,
    ogrenciNotu: '',
    veliNotu: proposal.patch.veliNotu,
    ogrenciOnayi: proposal.patch.ogrenciOnayi,
    veliOnayi: proposal.patch.veliOnayi,
    odulHedefi: proposal.patch.odulHedefi,
    odulTeslimEdildi: false,
    odulTeslimTarihi: null,
    updatedAt: '2026-12-16T10:00:00.000Z',
  };

  const accepted = buildStudentGoalResponsePatch({
    current: contract,
    accept: true,
    studentNote: 'Kabul ediyorum, özellikle sabah bloklarını yapacağım.',
  });
  assert.equal(accepted.ogrenciOnayi, true);
  assert.equal(accepted.haftalikOdakHedefDk, 960);
});

test('teacher proposal message round-trips via formatTeacherGoalProposalMessageBody and parseTeacherGoalProposalMessage', () => {
  const body = formatTeacherGoalProposalMessageBody({
    haftalikOdakHedefDk: 840,
    haftalikBlokHedef: 12,
    odulHedefi: '2 saat serbest zaman',
    note: 'Fizik telafisi dahil haftalık plan önerisi.',
  });

  const msg: ParentTeacherMessage = {
    mesajId: 55,
    ogrenciUserId: 1,
    ogrenciAdSoyad: 'Deniz Yılmaz',
    gonderenRol: 'ogretmen',
    gonderenAdSoyad: 'Selin Öğretmen',
    baslik: 'Ortak Hedef Önerisi',
    icerik: body,
    createdAt: '2026-12-16T11:00:00.000Z',
  };

  const parsed = parseTeacherGoalProposalMessage(msg);
  assert.ok(parsed);
  assert.equal(parsed.haftalikOdakHedefDk, 840);
  assert.equal(parsed.haftalikBlokHedef, 12);
  assert.equal(parsed.odulHedefi, '2 saat serbest zaman');
});

test('parent & teacher printable reports escape HTML and summarize stats safely', () => {
  const student: ParentStudentSummary = {
    baglantiId: 1,
    ogrenciUserId: 1,
    adSoyad: 'Deniz <script>Yılmaz',
    sinifDuzeyi: '11. Sınıf',
    hedefSinav: 'YKS',
    gunlukHedefDk: 150,
    tamamlananOturumSayisi: 4,
    kacirilanOturumSayisi: 1,
    bekleyenBlokSayisi: 3,
    toplamOdakDakika: 620,
    haftalikHedefDk: 1050,
    haftalikHedefTamamlanmaYuzdesi: 59,
    haftalikBloklar: [],
  };

  const report = computeParentPrintableReport({ student, parentName: 'Ayşe Yılmaz' });
  const html = buildParentPrintableReportHtml(report);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));

  const teacherReport = computeTeacherPrintableReport({
    teacherName: 'Selin Öğretmen',
    groupName: '11-A Sayısal',
    stats: null,
    earlyWarningItems: [],
    totalStudentsInGroups: 8,
  });
  assert.equal(teacherReport.totalStudents, 8);
});
