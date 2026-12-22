import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import type { Assignment, LMSState, Role, Submission } from '../types/lms';
import {
  calcPredicate,
  calcRubricScore,
  formatDateID,
  generateId,
} from '../utils/storage';

interface AssignmentsViewProps {
  state: LMSState;
  role: Role;
  activeStudentId: string;
  initialSubjectId?: string;
  initialAssignmentId?: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
}

export const AssignmentsView: React.FC<AssignmentsViewProps> = ({
  state,
  role,
  activeStudentId,
  initialSubjectId,
  initialAssignmentId,
  onUpdateState,
}) => {
  const canGrade = role === 'admin' || role === 'teacher';
  const [selectedId, setSelectedId] = useState<string>(
    initialAssignmentId ?? state.assignments[0]?.id ?? ''
  );
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectId ?? 'all');
  const [gradingSubmissionId, setGradingSubmissionId] = useState<string | null>(null);
  const [rubricDraft, setRubricDraft] = useState<Record<string, number>>({});
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [studentAnswer, setStudentAnswer] = useState('');
  const [studentLink, setStudentLink] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [showAddAssignment, setShowAddAssignment] = useState(false);

  const [newAsgForm, setNewAsgForm] = useState({
    subjectId: state.subjects[0]?.id ?? '',
    title: '',
    instructions: '',
    dueDate: '2026-12-30',
    weightPercent: 25,
  });

  useEffect(() => {
    if (initialAssignmentId) setSelectedId(initialAssignmentId);
  }, [initialAssignmentId]);

  useEffect(() => {
    if (initialSubjectId) setSubjectFilter(initialSubjectId);
  }, [initialSubjectId]);

  const activeStudent = state.users.find((u) => u.id === activeStudentId);
  const availableSubjects = useMemo(() => {
    if (role === 'student' && activeStudent?.classId) {
      return state.subjects.filter((s) => s.classId === activeStudent.classId);
    }
    return state.subjects;
  }, [state.subjects, role, activeStudent]);

  const filteredAssignments = useMemo(() => {
    return state.assignments.filter((a) => {
      if (role === 'student' && !availableSubjects.some((s) => s.id === a.subjectId)) {
        return false;
      }
      return subjectFilter === 'all' ? true : a.subjectId === subjectFilter;
    });
  }, [state.assignments, availableSubjects, role, subjectFilter]);

  const activeAssignment: Assignment | undefined =
    filteredAssignments.find((a) => a.id === selectedId) ?? filteredAssignments[0];

  const activeSubmissions = useMemo(() => {
    if (!activeAssignment) return [];
    return state.submissions.filter((s) => s.assignmentId === activeAssignment.id);
  }, [state.submissions, activeAssignment]);

  const studentSubmission = activeSubmissions.find((s) => s.studentId === activeStudentId);

  useEffect(() => {
    if (role === 'student') {
      setStudentAnswer(studentSubmission?.answerText ?? '');
      setStudentLink(studentSubmission?.attachmentLink ?? '');
    }
  }, [role, activeAssignment?.id, studentSubmission?.id]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const openGrading = (subm: Submission) => {
    setGradingSubmissionId(subm.id);
    setRubricDraft({ ...subm.rubricScores });
    setFeedbackDraft(subm.feedback ?? '');
  };

  const handleSaveGrade = () => {
    if (!activeAssignment || !gradingSubmissionId) return;
    const score = calcRubricScore(activeAssignment.rubric, rubricDraft, activeAssignment.maxScore);
    onUpdateState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === gradingSubmissionId
          ? {
              ...s,
              rubricScores: rubricDraft,
              finalScore: score,
              feedback: feedbackDraft.trim(),
              status: 'Dinilai',
            }
          : s
      ),
    }));
    setGradingSubmissionId(null);
    flashNotice(`Nilai berhasil disimpan (${score}/${activeAssignment.maxScore}).`);
  };

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment || !studentAnswer.trim()) return;
    onUpdateState((prev) => {
      const existing = prev.submissions.find(
        (s) => s.assignmentId === activeAssignment.id && s.studentId === activeStudentId
      );
      if (existing) {
        return {
          ...prev,
          submissions: prev.submissions.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  answerText: studentAnswer.trim(),
                  attachmentLink: studentLink.trim() || undefined,
                  submittedAt: '2026-12-22',
                  status: existing.status === 'Dinilai' ? 'Dinilai' : 'Menunggu',
                }
              : s
          ),
        };
      }
      const created: Submission = {
        id: generateId('subm'),
        assignmentId: activeAssignment.id,
        studentId: activeStudentId,
        submittedAt: '2026-12-22',
        answerText: studentAnswer.trim(),
        attachmentLink: studentLink.trim() || undefined,
        status: 'Menunggu',
        rubricScores: {},
      };
      return { ...prev, submissions: [...prev.submissions, created] };
    });
    flashNotice('Tugas Anda berhasil dikirimkan.');
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsgForm.title.trim() || !newAsgForm.subjectId) return;
    const created: Assignment = {
      id: generateId('asg'),
      subjectId: newAsgForm.subjectId,
      title: newAsgForm.title.trim(),
      instructions:
        newAsgForm.instructions.trim() || 'Kerjakan sesuai panduan materi dan kirimkan sebelum tenggat.',
      dueDate: newAsgForm.dueDate,
      weightPercent: Math.max(5, Math.min(100, Number(newAsgForm.weightPercent) || 20)),
      maxScore: 100,
      status: 'Aktif',
      rubric: [
        {
          id: generateId('rub'),
          label: 'Pemahaman Konsep',
          description: 'Ketepatan teori dan relevansi jawaban.',
          weightPercent: 40,
        },
        {
          id: generateId('rub'),
          label: 'Ketepatan Analisis',
          description: 'Alur penyelesaian logis dan akurat.',
          weightPercent: 35,
        },
        {
          id: generateId('rub'),
          label: 'Kerapian & Referensi',
          description: 'Struktur penyajian rapi dan mencantumkan sumber.',
          weightPercent: 25,
        },
      ],
    };
    onUpdateState((prev) => ({
      ...prev,
      assignments: [...prev.assignments, created],
    }));
    setSelectedId(created.id);
    setShowAddAssignment(false);
    setNewAsgForm({
      subjectId: newAsgForm.subjectId,
      title: '',
      instructions: '',
      dueDate: '2026-12-30',
      weightPercent: 25,
    });
    flashNotice(`Tugas "${created.title}" berhasil dibuat.`);
  };

  const activeRubricSubm = activeSubmissions.find((s) => s.id === gradingSubmissionId);
  const previewScore = activeAssignment
    ? calcRubricScore(activeAssignment.rubric, rubricDraft, activeAssignment.maxScore)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tugas & Rubrik Penilaian
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola instruksi penugasan, pengumpulan siswa, serta penilaian otomatis berbasis rubrik berbobot.
          </p>
        </div>
        {canGrade && (
          <button
            type="button"
            onClick={() => setShowAddAssignment(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Buat Tugas Baru
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-sm text-[#0F766E]">
          {notice}
        </div>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubjectFilter('all')}
          className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            subjectFilter === 'all'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Semua Mapel
        </button>
        {availableSubjects.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSubjectFilter(s.id)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              subjectFilter === s.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Assignment selector */}
        <aside className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-xs font-semibold text-slate-900">
              Daftar Tugas ({filteredAssignments.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {filteredAssignments.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                Belum ada tugas untuk filter ini.
              </p>
            ) : (
              filteredAssignments.map((asg) => {
                const sub = state.subjects.find((s) => s.id === asg.subjectId);
                const ownSub = state.submissions.find(
                  (x) => x.assignmentId === asg.id && x.studentId === activeStudentId
                );
                const count = state.submissions.filter((x) => x.assignmentId === asg.id).length;
                const isSelected = activeAssignment?.id === asg.id;
                return (
                  <button
                    key={asg.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(asg.id);
                      setGradingSubmissionId(null);
                    }}
                    className={`block w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-[#F0FDFA]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs text-slate-500">
                      {sub?.code ?? '-'} · Bobot{' '}
                      <span className="font-mono tabular-nums">{asg.weightPercent}%</span>
                    </p>
                    <p
                      className={`mt-1 text-sm font-medium ${
                        isSelected ? 'text-[#0F766E]' : 'text-slate-900'
                      }`}
                    >
                      {asg.title}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="h-3 w-3" />
                        {formatDateID(asg.dueDate)}
                      </span>
                      <span className="tabular-nums">
                        {role === 'student'
                          ? ownSub
                            ? ownSub.status
                            : 'Belum dikumpulkan'
                          : `${count} pengumpulan`}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Detail & Grading/Submission */}
        <section className="space-y-6 lg:col-span-8">
          {!activeAssignment ? (
            <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
              Pilih salah satu tugas di panel kiri untuk melihat detail dan rubrik penilaian.
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-slate-200 bg-white p-6">
                <p className="text-xs text-slate-500">
                  {state.subjects.find((s) => s.id === activeAssignment.subjectId)?.name ?? '-'} ·
                  Tenggat{' '}
                  <span className="font-mono tabular-nums">
                    {formatDateID(activeAssignment.dueDate)}
                  </span>{' '}
                  · Bobot{' '}
                  <span className="font-mono tabular-nums">
                    {activeAssignment.weightPercent}%
                  </span>
                </p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {activeAssignment.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {activeAssignment.instructions}
                </p>

                {/* Rubric matrix */}
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Matriks Rubrik Penilaian (Skala 1–4)
                  </h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-4 font-medium">Kriteria</th>
                          <th className="py-2 pr-4 font-medium">Indikator</th>
                          <th className="py-2 text-right font-medium">Bobot</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeAssignment.rubric.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2.5 pr-4 font-medium text-slate-900">{r.label}</td>
                            <td className="py-2.5 pr-4 text-slate-600">{r.description}</td>
                            <td className="py-2.5 text-right font-mono text-slate-700 tabular-nums">
                              {r.weightPercent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Teacher/Admin submissions & grading */}
              {canGrade ? (
                <div className="rounded-lg border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Pengumpulan Siswa ({activeSubmissions.length})
                    </h3>
                  </div>
                  {activeSubmissions.length === 0 ? (
                    <p className="px-5 py-8 text-center text-xs text-slate-500">
                      Belum ada siswa yang mengumpulkan tugas ini.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="px-5 py-2.5 font-medium">Siswa</th>
                            <th className="px-4 py-2.5 font-medium">Tanggal</th>
                            <th className="px-4 py-2.5 font-medium">Status</th>
                            <th className="px-4 py-2.5 text-right font-medium">Nilai</th>
                            <th className="px-5 py-2.5 text-right font-medium">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeSubmissions.map((subm) => {
                            const stu = state.users.find((u) => u.id === subm.studentId);
                            const isActive = gradingSubmissionId === subm.id;
                            return (
                              <tr
                                key={subm.id}
                                className={isActive ? 'bg-[#F0FDFA]' : 'hover:bg-slate-50'}
                              >
                                <td className="px-5 py-3">
                                  <p className="font-medium text-slate-900">{stu?.name ?? '-'}</p>
                                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                                    {stu?.identifier ?? '-'}
                                  </p>
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                                  {formatDateID(subm.submittedAt)}
                                </td>
                                <td className="px-4 py-3 text-xs">
                                  <span
                                    className={
                                      subm.status === 'Dinilai'
                                        ? 'font-medium text-emerald-700'
                                        : 'font-medium text-amber-700'
                                    }
                                  >
                                    {subm.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-sm font-medium text-slate-900 tabular-nums">
                                  {typeof subm.finalScore === 'number' ? subm.finalScore : '-'}
                                </td>
                                <td className="px-5 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => openGrading(subm)}
                                    className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
                                  >
                                    {subm.status === 'Dinilai' ? 'Ubah Nilai' : 'Nilai Rubrik'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Interactive Rubric Grader Panel */}
                  {activeRubricSubm && (
                    <div className="border-t border-slate-200 bg-slate-50/70 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            Formulir Penilaian Rubrik
                          </p>
                          <h4 className="mt-0.5 text-sm font-semibold text-slate-900">
                            {state.users.find((u) => u.id === activeRubricSubm.studentId)?.name}
                          </h4>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-slate-500">Skor Otomatis</p>
                          <p className="font-mono text-2xl font-semibold text-[#0F766E] tabular-nums">
                            {previewScore}
                            <span className="text-xs font-normal text-slate-500">
                              {' '}
                              / {activeAssignment.maxScore} ({calcPredicate(previewScore).label})
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
                        <p className="font-medium text-slate-900">Jawaban Siswa:</p>
                        <p className="mt-1">{activeRubricSubm.answerText}</p>
                        {activeRubricSubm.attachmentLink && (
                          <p className="mt-2 font-mono text-[11px] text-[#0F766E] break-all">
                            Lampiran: {activeRubricSubm.attachmentLink}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 space-y-3">
                        {activeAssignment.rubric.map((crit) => {
                          const currentLevel = rubricDraft[crit.id] ?? 0;
                          return (
                            <div
                              key={crit.id}
                              className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <p className="text-xs font-medium text-slate-900">
                                  {crit.label}{' '}
                                  <span className="font-mono text-slate-500 tabular-nums">
                                    ({crit.weightPercent}%)
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">{crit.description}</p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {[1, 2, 3, 4].map((level) => (
                                  <button
                                    key={level}
                                    type="button"
                                    onClick={() =>
                                      setRubricDraft((prev) => ({
                                        ...prev,
                                        [crit.id]: level,
                                      }))
                                    }
                                    className={`h-9 w-9 rounded-md border font-mono text-xs font-medium transition-colors ${
                                      currentLevel === level
                                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    {level}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4">
                        <label className="block text-xs font-medium text-slate-600">
                          Umpan Balik Guru
                        </label>
                        <textarea
                          rows={2}
                          value={feedbackDraft}
                          onChange={(e) => setFeedbackDraft(e.target.value)}
                          placeholder="Tuliskan catatan apresiasi atau arahan perbaikan..."
                          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="mt-4 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setGradingSubmissionId(null)}
                          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Tutup
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveGrade}
                          className="rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
                        >
                          Simpan Nilai ({previewScore})
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Student submission panel */
                <div className="rounded-lg border border-slate-200 bg-white p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Pengumpulan Saya</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {studentSubmission
                          ? `Terakhir dikirim ${formatDateID(studentSubmission.submittedAt)} · Status: ${studentSubmission.status}`
                          : 'Belum dikumpulkan'}
                      </p>
                    </div>
                    {typeof studentSubmission?.finalScore === 'number' && (
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Nilai Akhir</p>
                        <p className="font-mono text-2xl font-semibold text-[#0F766E] tabular-nums">
                          {studentSubmission.finalScore}
                          <span className="text-xs font-normal text-slate-500">
                            {' '}
                            / {activeAssignment.maxScore}
                          </span>
                        </p>
                      </div>
                    )}
                  </div>

                  {studentSubmission?.feedback && (
                    <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Catatan Guru:</span>{' '}
                      {studentSubmission.feedback}
                    </div>
                  )}

                  <form onSubmit={handleStudentSubmit} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Ringkasan Jawaban
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={studentAnswer}
                        onChange={(e) => setStudentAnswer(e.target.value)}
                        placeholder="Tuliskan inti hasil pengerjaan tugas Anda..."
                        className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Tautan Dokumen / Lampiran (opsional)
                      </label>
                      <input
                        type="url"
                        value={studentLink}
                        onChange={(e) => setStudentLink(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
                      >
                        {studentSubmission ? 'Perbarui Pengumpulan' : 'Kirim Tugas'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Add Assignment Modal */}
      {showAddAssignment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateAssignment}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h3 className="text-base font-semibold text-slate-900">Buat Tugas Baru</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Mata Pelajaran</label>
                <select
                  value={newAsgForm.subjectId}
                  onChange={(e) => setNewAsgForm({ ...newAsgForm, subjectId: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  {state.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Judul Tugas</label>
                <input
                  required
                  type="text"
                  placeholder="Misal: Analisis Grafik Fungsi"
                  value={newAsgForm.title}
                  onChange={(e) => setNewAsgForm({ ...newAsgForm, title: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Tenggat</label>
                  <input
                    type="date"
                    value={newAsgForm.dueDate}
                    onChange={(e) => setNewAsgForm({ ...newAsgForm, dueDate: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Bobot (%)</label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={newAsgForm.weightPercent}
                    onChange={(e) =>
                      setNewAsgForm({ ...newAsgForm, weightPercent: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Instruksi</label>
                <textarea
                  rows={3}
                  value={newAsgForm.instructions}
                  onChange={(e) =>
                    setNewAsgForm({ ...newAsgForm, instructions: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAssignment(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Tugas
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
