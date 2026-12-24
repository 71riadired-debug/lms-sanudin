import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Download, FileText, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import type {
  Assignment,
  LMSState,
  Role,
  Submission,
  SubmissionAttachment,
} from '../types/lms';
import {
  calcPredicate,
  calcRubricScore,
  formatDateID,
  generateId,
} from '../utils/storage';

const MAX_FILES_PER_SUBMISSION = 3;
const MAX_FILE_SIZE_BYTES = 1024 * 1024; // 1 MB per file
const MAX_TOTAL_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB total per submission
const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.txt',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
];
const ALLOWED_ACCEPT_ATTR = ALLOWED_EXTENSIONS.join(',');

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAllowedExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isSafeDataUrl(url: string): boolean {
  return (
    typeof url === 'string' &&
    url.startsWith('data:') &&
    !url.startsWith('data:text/html') &&
    !url.startsWith('data:image/svg')
  );
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeDownloadName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'lampiran';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Format file tidak dapat dibaca.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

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
  const [studentFiles, setStudentFiles] = useState<SubmissionAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAddAssignment, setShowAddAssignment] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const activeStudent = state.users.find((u) => u.id === activeStudentId);
  const availableSubjects = useMemo(() => {
    if (role === 'student' && activeStudent?.classId) {
      return state.subjects.filter((s) => s.classId === activeStudent.classId);
    }
    if (role === 'teacher') {
      return state.subjects.filter((s) => s.teacherId === activeStudentId);
    }
    return state.subjects;
  }, [state.subjects, role, activeStudent, activeStudentId]);

  useEffect(() => {
    if (initialSubjectId && availableSubjects.some((s) => s.id === initialSubjectId)) {
      setSubjectFilter(initialSubjectId);
    }
  }, [initialSubjectId, availableSubjects]);

  useEffect(() => {
    if (subjectFilter !== 'all' && !availableSubjects.some((s) => s.id === subjectFilter)) {
      setSubjectFilter('all');
    }
  }, [subjectFilter, availableSubjects]);

  const filteredAssignments = useMemo(() => {
    return state.assignments.filter((a) => {
      if (
        (role === 'student' || role === 'teacher') &&
        !availableSubjects.some((s) => s.id === a.subjectId)
      ) {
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
      setStudentFiles(studentSubmission?.attachmentFiles ?? []);
      setUploadError(null);
    }
  }, [role, activeAssignment?.id, studentSubmission?.id]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const handleSelectedFiles = async (fileList: FileList | File[]) => {
    setUploadError(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const current = [...studentFiles];
    let totalBytes = current.reduce((sum, f) => sum + f.sizeBytes, 0);

    for (const file of incoming) {
      if (current.length >= MAX_FILES_PER_SUBMISSION) {
        setUploadError(`Maksimal ${MAX_FILES_PER_SUBMISSION} file per tugas.`);
        break;
      }
      if (!isAllowedExtension(file.name)) {
        setUploadError(
          `Format "${file.name}" tidak didukung. Gunakan PDF, Word, Excel, PPT, TXT, atau gambar (JPG/PNG/WEBP).`
        );
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setUploadError(
          `File "${file.name}" melebihi batas 1 MB. Gunakan tautan Google Drive untuk file berukuran besar.`
        );
        continue;
      }
      if (totalBytes + file.size > MAX_TOTAL_SIZE_BYTES) {
        setUploadError('Total ukuran lampiran maksimal 2 MB per tugas.');
        break;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        if (!isSafeDataUrl(dataUrl)) {
          setUploadError(`File "${file.name}" tidak diizinkan untuk diunggah.`);
          continue;
        }
        current.push({
          id: generateId('file'),
          name: sanitizeDownloadName(file.name),
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl,
          uploadedAt: new Date().toISOString().slice(0, 10),
        });
        totalBytes += file.size;
      } catch {
        setUploadError(`Gagal membaca file "${file.name}".`);
      }
    }

    setStudentFiles(current);
  };

  const handleRemoveFile = (fileId: string) => {
    setStudentFiles((prev) => prev.filter((f) => f.id !== fileId));
    setUploadError(null);
  };

  const openGrading = (subm: Submission) => {
    setGradingSubmissionId(subm.id);
    setRubricDraft({ ...subm.rubricScores });
    setFeedbackDraft(subm.feedback ?? '');
  };

  const handleSaveGrade = () => {
    if (
      !activeAssignment ||
      !gradingSubmissionId ||
      !availableSubjects.some((s) => s.id === activeAssignment.subjectId)
    ) {
      return;
    }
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
    if (!activeAssignment) return;
    if (!studentAnswer.trim() && studentFiles.length === 0) {
      setUploadError('Tuliskan ringkasan jawaban atau unggah minimal satu file tugas.');
      return;
    }
    const answerText = studentAnswer.trim() || `Mengumpulkan ${studentFiles.length} file lampiran.`;
    const todayIso = new Date().toISOString().slice(0, 10);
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
                  answerText,
                  attachmentLink: studentLink.trim() || undefined,
                  attachmentFiles: studentFiles.length > 0 ? studentFiles : undefined,
                  submittedAt: todayIso,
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
        submittedAt: todayIso,
        answerText,
        attachmentLink: studentLink.trim() || undefined,
        attachmentFiles: studentFiles.length > 0 ? studentFiles : undefined,
        status: 'Menunggu',
        rubricScores: {},
      };
      return { ...prev, submissions: [...prev.submissions, created] };
    });
    setUploadError(null);
    flashNotice('Tugas Anda berhasil dikirimkan.');
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !newAsgForm.title.trim() ||
      !newAsgForm.subjectId ||
      !availableSubjects.some((s) => s.id === newAsgForm.subjectId)
    ) {
      return;
    }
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
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Tugas & Rubrik Penilaian
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Kelola instruksi penugasan, pengumpulan siswa, serta penilaian otomatis berbasis rubrik berbobot.
          </p>
        </div>
        {canGrade && availableSubjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const defaultSub =
                subjectFilter !== 'all' && availableSubjects.some((s) => s.id === subjectFilter)
                  ? subjectFilter
                  : availableSubjects[0]?.id ?? '';
              setNewAsgForm((prev) => ({ ...prev, subjectId: defaultSub }));
              setShowAddAssignment(true);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] sm:w-auto transition-colors"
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

      {/* Filter pills (swipeable single row on Android) */}
      <div className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1 sm:flex-wrap">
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
                  <div className="border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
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
                                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                                    <span>{stu?.identifier ?? '-'}</span>
                                    {subm.attachmentFiles && subm.attachmentFiles.length > 0 && (
                                      <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[#0F766E]">
                                        <Paperclip className="h-3 w-3" />
                                        {subm.attachmentFiles.length} file
                                      </span>
                                    )}
                                  </div>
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
                        <p className="mt-1 whitespace-pre-wrap">{activeRubricSubm.answerText}</p>
                        {activeRubricSubm.attachmentFiles &&
                          activeRubricSubm.attachmentFiles.length > 0 && (
                            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                              <p className="font-medium text-slate-900">File Unggahan Siswa:</p>
                              {activeRubricSubm.attachmentFiles.map((file) => (
                                <div
                                  key={file.id}
                                  className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <FileText className="h-4 w-4 shrink-0 text-[#0F766E]" />
                                    <span className="truncate font-medium text-slate-800">
                                      {file.name}
                                    </span>
                                    <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                                      {formatFileSize(file.sizeBytes)}
                                    </span>
                                  </div>
                                  {isSafeDataUrl(file.dataUrl) ? (
                                    <a
                                      href={file.dataUrl}
                                      download={sanitizeDownloadName(file.name)}
                                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA]"
                                    >
                                      <Download className="h-3 w-3" />
                                      Unduh
                                    </a>
                                  ) : (
                                    <span className="shrink-0 text-[11px] text-slate-400">
                                      Hanya tersimpan lokal
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        {activeRubricSubm.attachmentLink && (
                          <p className="mt-2 text-[11px] break-all">
                            <span className="font-medium text-slate-700">Tautan: </span>
                            {isSafeHttpUrl(activeRubricSubm.attachmentLink) ? (
                              <a
                                href={activeRubricSubm.attachmentLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-[#0F766E] hover:underline"
                              >
                                {activeRubricSubm.attachmentLink}
                              </a>
                            ) : (
                              <span className="font-mono text-slate-600">
                                {activeRubricSubm.attachmentLink}
                              </span>
                            )}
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

                  <form onSubmit={handleStudentSubmit} className="mt-4 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Ringkasan Jawaban
                      </label>
                      <textarea
                        rows={3}
                        value={studentAnswer}
                        onChange={(e) => setStudentAnswer(e.target.value)}
                        placeholder="Tuliskan inti hasil pengerjaan tugas Anda..."
                        className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>

                    {/* File Upload Zone */}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-medium text-slate-600">
                          Unggah File Tugas (opsional)
                        </label>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {studentFiles.length}/{MAX_FILES_PER_SUBMISSION} file
                        </span>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept={ALLOWED_ACCEPT_ATTR}
                        onChange={(e) => {
                          if (e.target.files) {
                            void handleSelectedFiles(e.target.files);
                          }
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          if (e.dataTransfer.files) {
                            void handleSelectedFiles(e.dataTransfer.files);
                          }
                        }}
                        className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-5 text-center transition-colors ${
                          isDragging
                            ? 'border-[#0F766E] bg-[#F0FDFA]'
                            : 'border-slate-300 bg-slate-50/70 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/40'
                        }`}
                      >
                        <Upload className="h-5 w-5 text-[#0F766E]" />
                        <p className="mt-2 text-xs font-medium text-slate-800">
                          Klik untuk memilih file atau tarik & lepas ke sini
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          PDF, Word, Excel, PPT, TXT, JPG, PNG, WEBP · Maks. 1 MB per file (total 2 MB)
                        </p>
                      </div>

                      {uploadError && (
                        <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                          {uploadError}
                        </p>
                      )}

                      {studentFiles.length > 0 && (
                        <ul className="mt-2.5 space-y-1.5">
                          {studentFiles.map((file) => (
                            <li
                              key={file.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <FileText className="h-4 w-4 shrink-0 text-[#0F766E]" />
                                <span className="truncate font-medium text-slate-800">
                                  {file.name}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                                  {formatFileSize(file.sizeBytes)}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {isSafeDataUrl(file.dataUrl) && (
                                  <a
                                    href={file.dataUrl}
                                    download={sanitizeDownloadName(file.name)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA]"
                                  >
                                    <Download className="h-3 w-3" />
                                    Unduh
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFile(file.id)}
                                  aria-label={`Hapus ${file.name}`}
                                  className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Tautan Dokumen / Lampiran Eksternal (opsional)
                      </label>
                      <input
                        type="url"
                        value={studentLink}
                        onChange={(e) => setStudentLink(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Untuk file berukuran besar di atas 1 MB, unggah ke Google Drive lalu tempel tautannya di sini.
                      </p>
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
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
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
                  {availableSubjects.map((s) => (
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
