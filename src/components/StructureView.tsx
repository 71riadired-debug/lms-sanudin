import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  GraduationCap,
  ImagePlus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Assignment,
  ClassRoom,
  LMSState,
  LearningModule,
  NavSection,
  Role,
  Subject,
} from '../types/lms';
import { downloadJSON, generateId, getGradeLevels } from '../utils/storage';
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_IMAGE_MIME,
  MAX_IMAGE_SIZE_BYTES,
  isSafeImageSrc,
  readImageAsDataUrl,
} from '../utils/image';
import { ConfirmModal } from './ConfirmModal';

interface StructureViewProps {
  state: LMSState;
  role: Role;
  activeStudentId?: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
  onResetState: () => void;
  onImportState: (next: LMSState) => void;
  onNavigate: (section: NavSection, context?: { subjectId?: string; assignmentId?: string }) => void;
}

type SelectedNode =
  | { kind: 'institution' }
  | { kind: 'class'; id: string }
  | { kind: 'subject'; id: string }
  | { kind: 'module'; id: string }
  | { kind: 'assignment'; id: string };

export const StructureView: React.FC<StructureViewProps> = ({
  state,
  role,
  activeStudentId,
  onUpdateState,
  onResetState,
  onImportState,
  onNavigate,
}) => {
  const canEdit = role === 'admin' || role === 'teacher';
  const studentClassId =
    role === 'student' && activeStudentId
      ? state.users.find((u) => u.id === activeStudentId)?.classId
      : undefined;
  const visibleSubjects =
    role === 'student' && studentClassId
      ? state.subjects.filter((s) => s.classId === studentClassId)
      : role === 'teacher' && activeStudentId
      ? state.subjects.filter((s) => s.teacherId === activeStudentId)
      : state.subjects;
  const visibleSubjectIds = new Set(visibleSubjects.map((s) => s.id));
  const visibleClasses =
    role === 'student' && studentClassId
      ? state.classes.filter((c) => c.id === studentClassId)
      : role === 'teacher'
      ? state.classes.filter((c) => visibleSubjects.some((s) => s.classId === c.id))
      : state.classes;
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = { root: true };
    visibleClasses.forEach((c) => (initial[c.id] = true));
    if (visibleSubjects[0]) initial[visibleSubjects[0].id] = true;
    return initial;
  });
  const [selected, setSelected] = useState<SelectedNode>({ kind: 'institution' });
  const [showAddClass, setShowAddClass] = useState(false);
  const [showAddSubject, setShowAddSubject] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'class' | 'subject';
    id: string;
    label: string;
  } | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const gradeLevels = getGradeLevels(state);

  const [classForm, setClassForm] = useState({
    name: '',
    gradeLevel: gradeLevels[0] ?? '10',
    track: 'Sains & Teknologi',
    room: 'Gedung A · R.105',
    capacity: 32,
  });

  const [subjectForm, setSubjectForm] = useState({
    code: '',
    name: '',
    credits: 3,
    kkm: state.institution.kkmDefault,
    schedule: 'Senin 09:15 · Kamis 07:30',
  });

  const toggle = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.name.trim()) return;
    const teachers = state.users.filter((u) => u.role === 'teacher');
    const newClass: ClassRoom = {
      id: generateId('cls'),
      name: classForm.name.trim(),
      gradeLevel: classForm.gradeLevel,
      track: classForm.track.trim() || 'Umum',
      homeroomTeacherId: teachers[0]?.id ?? state.users[0]?.id ?? '',
      room: classForm.room.trim() || 'R.101',
      capacity: Math.max(10, Math.min(50, Number(classForm.capacity) || 30)),
    };
    onUpdateState((prev) => ({
      ...prev,
      classes: [...prev.classes, newClass],
    }));
    setExpanded((prev) => ({ ...prev, root: true, [newClass.id]: true }));
    setSelected({ kind: 'class', id: newClass.id });
    setClassForm({
      name: '',
      gradeLevel: gradeLevels[0] ?? '10',
      track: 'Sains & Teknologi',
      room: 'Gedung A · R.105',
      capacity: 32,
    });
    setShowAddClass(false);
    showToast(`Kelas ${newClass.name} berhasil ditambahkan ke struktur LMS.`);
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAddSubject || !subjectForm.name.trim()) return;
    const teachers = state.users.filter((u) => u.role === 'teacher');
    const newSub: Subject = {
      id: generateId('sub'),
      code: (subjectForm.code.trim() || subjectForm.name.slice(0, 3)).toUpperCase(),
      name: subjectForm.name.trim(),
      classId: showAddSubject,
      teacherId:
        role === 'teacher' && activeStudentId ? activeStudentId : teachers[0]?.id ?? '',
      credits: Math.max(1, Number(subjectForm.credits) || 3),
      kkm: Math.max(50, Math.min(100, Number(subjectForm.kkm) || 75)),
      schedule: subjectForm.schedule.trim() || 'Terjadwal',
      description: 'Mata pelajaran baru dalam struktur kurikulum aktif.',
    };
    onUpdateState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, newSub],
    }));
    setExpanded((prev) => ({ ...prev, [showAddSubject]: true, [newSub.id]: true }));
    setSelected({ kind: 'subject', id: newSub.id });
    setSubjectForm({
      code: '',
      name: '',
      credits: 3,
      kkm: state.institution.kkmDefault,
      schedule: 'Senin 09:15 · Kamis 07:30',
    });
    setShowAddSubject(null);
    showToast(`Mata pelajaran ${newSub.name} berhasil ditambahkan.`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LMSState;
        if (parsed.institution && Array.isArray(parsed.classes) && Array.isArray(parsed.subjects)) {
          onImportState(parsed);
          showToast('Struktur LMS berhasil diimpor.');
        } else {
          showToast('Format berkas JSON tidak sesuai skema RuangAjar.');
        }
      } catch {
        showToast('Gagal membaca berkas JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'class') {
      const removedSubjectIds = state.subjects
        .filter((s) => s.classId === deleteTarget.id)
        .map((s) => s.id);
      const removedAssignmentIds = state.assignments
        .filter((a) => removedSubjectIds.includes(a.subjectId))
        .map((a) => a.id);
      onUpdateState((prev) => ({
        ...prev,
        classes: prev.classes.filter((c) => c.id !== deleteTarget.id),
        subjects: prev.subjects.filter((s) => s.classId !== deleteTarget.id),
        modules: prev.modules.filter((m) => !removedSubjectIds.includes(m.subjectId)),
        assignments: prev.assignments.filter((a) => !removedSubjectIds.includes(a.subjectId)),
        submissions: prev.submissions.filter((sub) => !removedAssignmentIds.includes(sub.assignmentId)),
        attendance: prev.attendance.filter((att) => att.classId !== deleteTarget.id),
      }));
      setSelected({ kind: 'institution' });
      showToast(`Kelas ${deleteTarget.label} telah dihapus.`);
    } else {
      const removedAssignmentIds = state.assignments
        .filter((a) => a.subjectId === deleteTarget.id)
        .map((a) => a.id);
      onUpdateState((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.id !== deleteTarget.id),
        modules: prev.modules.filter((m) => m.subjectId !== deleteTarget.id),
        assignments: prev.assignments.filter((a) => a.subjectId !== deleteTarget.id),
        submissions: prev.submissions.filter((sub) => !removedAssignmentIds.includes(sub.assignmentId)),
      }));
      setSelected({ kind: 'institution' });
      showToast(`Mata pelajaran ${deleteTarget.label} telah dihapus.`);
    }
    setDeleteTarget(null);
  };

  const renderInspector = () => {
    if (selected.kind === 'institution') {
      return (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Level 1 · Entitas Institusi</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">
              {state.institution.name}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Konfigurasi utama yang menaungi seluruh kelas, kurikulum, pengguna, dan standar KKM.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-5">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <label className="block text-xs font-medium text-slate-600">Logo Sekolah</label>
              <span className="text-[11px] text-slate-400">
                Tampil di halaman masuk, sidebar & kop rapor (khusus Admin)
              </span>
            </div>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                {isSafeImageSrc(state.institution.logo) ? (
                  <img
                    src={state.institution.logo}
                    alt={`Logo ${state.institution.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <GraduationCap className="h-7 w-7 text-slate-400" />
                )}
              </div>
              {role === 'admin' ? (
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors">
                      <ImagePlus className="h-3.5 w-3.5" />
                      {state.institution.logo ? 'Ganti Logo' : 'Unggah Logo'}
                      <input
                        type="file"
                        accept={ALLOWED_IMAGE_ACCEPT}
                        className="hidden"
                        onChange={async (e) => {
                          if (role !== 'admin') return;
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (!ALLOWED_IMAGE_MIME.has(file.type)) {
                            setFeedbackMsg('Format logo tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.');
                            return;
                          }
                          if (file.size > MAX_IMAGE_SIZE_BYTES) {
                            setFeedbackMsg('Ukuran logo maksimal 1 MB.');
                            return;
                          }
                          try {
                            const dataUrl = await readImageAsDataUrl(file);
                            if (isSafeImageSrc(dataUrl)) {
                              onUpdateState((prev) => ({
                                ...prev,
                                institution: { ...prev.institution, logo: dataUrl },
                              }));
                              setFeedbackMsg('Logo sekolah berhasil diperbarui.');
                            }
                          } catch {
                            setFeedbackMsg('Gagal membaca file gambar logo.');
                          }
                        }}
                      />
                    </label>
                    {state.institution.logo && (
                      <button
                        type="button"
                        onClick={() => {
                          if (role !== 'admin') return;
                          onUpdateState((prev) => ({
                            ...prev,
                            institution: { ...prev.institution, logo: undefined },
                          }));
                          setFeedbackMsg('Logo sekolah dihapus.');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                  {(!state.institution.logo || !state.institution.logo.startsWith('data:')) && (
                    <input
                      type="text"
                      value={state.institution.logo ?? ''}
                      onChange={(e) => {
                        if (role !== 'admin') return;
                        onUpdateState((prev) => ({
                          ...prev,
                          institution: {
                            ...prev.institution,
                            logo: e.target.value.trim() ? e.target.value : undefined,
                          },
                        }));
                      }}
                      placeholder="Atau tempel URL logo: https://..."
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Logo dan nama resmi sekolah hanya dapat diatur oleh Admin Kurikulum.
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Nama Sekolah</label>
              <input
                type="text"
                disabled={role !== 'admin'}
                value={state.institution.name}
                onChange={(e) => {
                  if (role !== 'admin') return;
                  onUpdateState((prev) => ({
                    ...prev,
                    institution: { ...prev.institution, name: e.target.value },
                  }));
                }}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Kurikulum</label>
              <input
                type="text"
                disabled={role !== 'admin'}
                value={state.institution.curriculum}
                onChange={(e) =>
                  onUpdateState((prev) => ({
                    ...prev,
                    institution: { ...prev.institution, curriculum: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Tahun Ajaran</label>
              <input
                type="text"
                disabled={role !== 'admin'}
                value={state.institution.academicYear}
                onChange={(e) =>
                  onUpdateState((prev) => ({
                    ...prev,
                    institution: { ...prev.institution, academicYear: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Semester & KKM</label>
              <div className="mt-1 flex gap-2">
                <select
                  disabled={role !== 'admin'}
                  value={state.institution.semester}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      institution: {
                        ...prev.institution,
                        semester: e.target.value as 'Ganjil' | 'Genap',
                      },
                    }))
                  }
                  className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
                <input
                  type="number"
                  min={50}
                  max={100}
                  disabled={role !== 'admin'}
                  value={state.institution.kkmDefault}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      institution: {
                        ...prev.institution,
                        kkmDefault: Math.min(100, Math.max(50, Number(e.target.value) || 75)),
                      },
                    }))
                  }
                  className="w-20 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          {role !== 'student' && (
            <div className="border-t border-slate-200 pt-5">
              <h4 className="text-xs font-semibold text-slate-900">
                Skema Relasi Data LMS (Matriks Peran)
              </h4>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Komponen</th>
                      <th className="py-2 pr-3 font-medium">Admin</th>
                      <th className="py-2 pr-3 font-medium">Guru</th>
                      <th className="py-2 font-medium">Siswa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="py-2 pr-3 font-medium text-slate-900">Struktur & Kelas</td>
                      <td className="py-2 pr-3">Kelola penuh</td>
                      <td className="py-2 pr-3">Lihat & ajar</td>
                      <td className="py-2">Lihat kelas sendiri</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium text-slate-900">Modul & Materi</td>
                      <td className="py-2 pr-3">Kelola penuh</td>
                      <td className="py-2 pr-3">Buat & terbitkan</td>
                      <td className="py-2">Baca & tandai selesai</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium text-slate-900">Tugas & Rubrik</td>
                      <td className="py-2 pr-3">Pantau semua</td>
                      <td className="py-2 pr-3">Buat & nilai</td>
                      <td className="py-2">Kumpulkan & lihat nilai</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium text-slate-900">Presensi & Rapor</td>
                      <td className="py-2 pr-3">Ekspor & validasi</td>
                      <td className="py-2 pr-3">Input harian</td>
                      <td className="py-2">Pantau rekap pribadi</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (selected.kind === 'class') {
      const cls = visibleClasses.find((c) => c.id === selected.id);
      if (!cls) return null;
      const homeroom = state.users.find((u) => u.id === cls.homeroomTeacherId);
      const classSubjects = visibleSubjects.filter((s) => s.classId === cls.id);
      const classStudents = state.users.filter((u) => u.role === 'student' && u.classId === cls.id);

      return (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Level 2 · Rombongan Belajar</p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">{cls.name}</h3>
              <p className="mt-1 text-xs text-slate-500">
                Tingkat {cls.gradeLevel} · {cls.track} · {cls.room}
              </p>
            </div>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setDeleteTarget({ kind: 'class', id: cls.id, label: cls.name })}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Kelas
              </button>
            )}
          </div>
          {role !== 'student' ? (
            <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-200 bg-slate-50">
              <div className="p-3">
                <p className="text-xs text-slate-500">Siswa</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {classStudents.length}/{cls.capacity}
                </p>
              </div>
              <div className="p-3">
                <p className="text-xs text-slate-500">Mata Pelajaran</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {classSubjects.length}
                </p>
              </div>
              <div className="p-3">
                <p className="text-xs text-slate-500">Wali Kelas</p>
                <p className="mt-1 truncate text-xs font-medium text-slate-900">
                  {homeroom?.name ?? 'Belum ditetapkan'}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Mata Pelajaran Aktif</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {classSubjects.length}
              </p>
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddSubject(cls.id)}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
            >
              <Plus className="h-4 w-4" />
              Tambah Mata Pelajaran
            </button>
          )}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-semibold text-slate-900">Daftar Mata Pelajaran</h4>
            <div className="mt-2 divide-y divide-slate-100">
              {classSubjects.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">Belum ada mata pelajaran di kelas ini.</p>
              ) : (
                classSubjects.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelected({ kind: 'subject', id: s.id })}
                    className="flex w-full items-center justify-between py-2.5 text-left hover:text-[#0F766E] transition-colors"
                  >
                    <span className="text-sm font-medium text-slate-800">
                      {s.name}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {s.code} · {s.credits} JP
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      );
    }

    if (selected.kind === 'subject') {
      const sub = visibleSubjects.find((s) => s.id === selected.id);
      if (!sub) return null;
      const teacher = state.users.find((u) => u.id === sub.teacherId);
      const mods = state.modules.filter((m) => m.subjectId === sub.id);
      const asgs = state.assignments.filter((a) => a.subjectId === sub.id);
      return (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Level 3 · Mata Pelajaran · <span className="font-mono">{sub.code}</span>
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">{sub.name}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {role !== 'student' ? `Pengampu: ${teacher?.name ?? '-'} · ` : ''}
                {sub.schedule}
              </p>
            </div>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setDeleteTarget({ kind: 'subject', id: sub.id, label: sub.name })}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            )}
          </div>
          <p className="text-sm leading-relaxed text-slate-600">{sub.description}</p>
          <div className="flex flex-wrap gap-6 border-y border-slate-200 py-3 text-xs text-slate-600">
            <span>
              Beban Belajar: <strong className="font-mono text-slate-900 tabular-nums">{sub.credits} JP</strong>
            </span>
            <span>
              Standar KKM: <strong className="font-mono text-slate-900 tabular-nums">{sub.kkm}</strong>
            </span>
            <span>
              Modul: <strong className="font-mono text-slate-900 tabular-nums">{mods.length} bab</strong>
            </span>
            <span>
              Evaluasi: <strong className="font-mono text-slate-900 tabular-nums">{asgs.length} tugas</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('modules', { subjectId: sub.id })}
              className="whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
            >
              Buka Modul & Materi
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assignments', { subjectId: sub.id })}
              className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Lihat Tugas & Rubrik
            </button>
          </div>
        </div>
      );
    }

    if (selected.kind === 'module') {
      const mod: LearningModule | undefined = state.modules.find((m) => m.id === selected.id);
      if (!mod || !visibleSubjectIds.has(mod.subjectId)) return null;
      return (
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Level 4 · Modul Pembelajaran · Bab {mod.chapterNumber} · {mod.status}
            </p>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{mod.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{mod.objective}</p>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-semibold text-slate-900">
              Level 5 · Daftar Aktivitas ({mod.lessons.length})
            </h4>
            <ul className="mt-2 divide-y divide-slate-100">
              {mod.lessons.map((les, idx) => (
                <li key={les.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-800">
                    <span className="mr-2 font-mono text-xs text-slate-400 tabular-nums">
                      {idx + 1}.
                    </span>
                    {les.title}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                    {les.type} · {les.durationMinutes} mnt
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('modules', { subjectId: mod.subjectId })}
            className="whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
          >
            Kelola Isi Modul
          </button>
        </div>
      );
    }

    const asg: Assignment | undefined = state.assignments.find((a) => a.id === selected.id);
    if (!asg || !visibleSubjectIds.has(asg.subjectId)) return null;
    const subCount = state.submissions.filter((s) => s.assignmentId === asg.id).length;
    return (
      <div className="space-y-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Level 6 · Evaluasi & Penilaian · Bobot {asg.weightPercent}%
          </p>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">{asg.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{asg.instructions}</p>
        </div>
        <div className="border-t border-slate-200 pt-4">
          <h4 className="text-xs font-semibold text-slate-900">
            Kriteria Rubrik ({asg.rubric.length})
            {role !== 'student' ? ` · ${subCount} pengumpulan` : ''}
          </h4>
          <ul className="mt-2 divide-y divide-slate-100">
            {asg.rubric.map((rub) => (
              <li key={rub.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{rub.label}</p>
                  <p className="text-xs text-slate-500">{rub.description}</p>
                </div>
                <span className="shrink-0 font-mono text-xs font-medium text-slate-700 tabular-nums">
                  {rub.weightPercent}%
                </span>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('assignments', { assignmentId: asg.id })}
          className="whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
        >
          Buka Penilaian Tugas
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Struktur & Arsitektur LMS
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Jelajahi dan kelola hierarki institusi, kelas, mata pelajaran, modul, aktivitas, hingga evaluasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          {role !== 'student' && (
            <button
              type="button"
              onClick={() =>
                downloadJSON(state, `ruangajar-lms-${state.institution.academicYear.replace('/', '-')}.json`)
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor JSON
            </button>
          )}
          {role === 'admin' && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                Impor JSON
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Data
              </button>
              <button
                type="button"
                onClick={() => setShowAddClass(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Kelas
              </button>
            </>
          )}
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-sm text-[#0F766E]">
          {feedbackMsg}
        </div>
      )}

      {/* Split tree & inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Interactive hierarchy tree */}
        <section className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-xs font-semibold text-slate-900">Pohon Hierarki Kurikulum</h2>
          </div>
          <div className="max-h-[580px] overflow-y-auto p-2 text-sm">
            {/* Root institution */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => toggle('root')}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label="Toggle institusi"
              >
                {expanded.root ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setSelected({ kind: 'institution' })}
                className={`flex flex-1 items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                  selected.kind === 'institution'
                    ? 'bg-[#F0FDFA] font-semibold text-[#0F766E]'
                    : 'font-medium text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{state.institution.name}</span>
                <span className="ml-2 shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                  {state.institution.academicYear}
                </span>
              </button>
            </div>

            {expanded.root && (
              <div className="ml-4 border-l border-slate-200 pl-2">
                {visibleClasses.map((cls) => {
                  const clsSubjects = visibleSubjects.filter((s) => s.classId === cls.id);
                  const isClsOpen = !!expanded[cls.id];
                  const isClsSelected = selected.kind === 'class' && selected.id === cls.id;
                  return (
                    <div key={cls.id} className="mt-1">
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => toggle(cls.id)}
                          className="rounded p-1 text-slate-400 hover:text-slate-700"
                          aria-label={`Toggle ${cls.name}`}
                        >
                          {isClsOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelected({ kind: 'class', id: cls.id })}
                          className={`flex flex-1 items-center justify-between rounded-md px-2.5 py-1.5 text-left transition-colors ${
                            isClsSelected
                              ? 'bg-[#F0FDFA] font-semibold text-[#0F766E]'
                              : 'font-medium text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">{cls.name}</span>
                          <span className="ml-2 shrink-0 text-xs text-slate-400 tabular-nums">
                            {clsSubjects.length} mapel
                          </span>
                        </button>
                      </div>

                      {isClsOpen && (
                        <div className="ml-4 border-l border-slate-200 pl-2">
                          {clsSubjects.length === 0 ? (
                            <p className="px-2.5 py-1.5 text-xs text-slate-400">
                              Belum ada mata pelajaran
                            </p>
                          ) : (
                            clsSubjects.map((sub) => {
                              const subMods = state.modules.filter((m) => m.subjectId === sub.id);
                              const subAsgs = state.assignments.filter(
                                (a) => a.subjectId === sub.id
                              );
                              const isSubOpen = !!expanded[sub.id];
                              const isSubSelected =
                                selected.kind === 'subject' && selected.id === sub.id;
                              return (
                                <div key={sub.id} className="mt-0.5">
                                  <div className="flex items-center">
                                    <button
                                      type="button"
                                      onClick={() => toggle(sub.id)}
                                      className="rounded p-1 text-slate-400 hover:text-slate-700"
                                      aria-label={`Toggle ${sub.name}`}
                                    >
                                      {isSubOpen ? (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronRight className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSelected({ kind: 'subject', id: sub.id })}
                                      className={`flex flex-1 items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                                        isSubSelected
                                          ? 'bg-[#F0FDFA] font-semibold text-[#0F766E]'
                                          : 'font-medium text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      <span className="truncate">{sub.name}</span>
                                      <span className="ml-2 shrink-0 font-mono text-[11px] text-slate-400">
                                        {sub.code}
                                      </span>
                                    </button>
                                  </div>

                                  {isSubOpen && (
                                    <div className="ml-5 space-y-0.5 border-l border-slate-200 pl-2">
                                      {subMods.map((mod) => (
                                        <button
                                          key={mod.id}
                                          type="button"
                                          onClick={() =>
                                            setSelected({ kind: 'module', id: mod.id })
                                          }
                                          className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs transition-colors ${
                                            selected.kind === 'module' && selected.id === mod.id
                                              ? 'bg-[#F0FDFA] font-semibold text-[#0F766E]'
                                              : 'text-slate-600 hover:bg-slate-50'
                                          }`}
                                        >
                                          <span className="truncate">
                                            Bab {mod.chapterNumber}: {mod.title}
                                          </span>
                                          <span className="ml-2 shrink-0 text-[11px] text-slate-400 tabular-nums">
                                            {mod.lessons.length} item
                                          </span>
                                        </button>
                                      ))}
                                      {subAsgs.map((asg) => (
                                        <button
                                          key={asg.id}
                                          type="button"
                                          onClick={() =>
                                            setSelected({ kind: 'assignment', id: asg.id })
                                          }
                                          className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors ${
                                            selected.kind === 'assignment' &&
                                            selected.id === asg.id
                                              ? 'bg-[#F0FDFA] font-semibold text-[#0F766E]'
                                              : 'text-slate-600 hover:bg-slate-50'
                                          }`}
                                        >
                                          <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                                          <span className="truncate">{asg.title}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Node Inspector */}
        <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7">
          {renderInspector()}
        </section>
      </div>

      {/* Add Class Modal */}
      {showAddClass && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddClass}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">Tambah Kelas Baru</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Nama Kelas</label>
                <input
                  required
                  type="text"
                  placeholder="Misal: XI Fase F-2"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Tingkat</label>
                  <select
                    value={classForm.gradeLevel}
                    onChange={(e) =>
                      setClassForm({
                        ...classForm,
                        gradeLevel: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {gradeLevels.map((level) => (
                      <option key={level} value={level}>
                        Tingkat {level}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kapasitas</label>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    value={classForm.capacity}
                    onChange={(e) =>
                      setClassForm({ ...classForm, capacity: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Peminatan / Rumpun</label>
                <input
                  type="text"
                  value={classForm.track}
                  onChange={(e) => setClassForm({ ...classForm, track: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Ruang</label>
                <input
                  type="text"
                  value={classForm.room}
                  onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddClass(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Kelas
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Subject Modal */}
      {showAddSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddSubject}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">Tambah Mata Pelajaran</h3>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kode</label>
                  <input
                    required
                    type="text"
                    placeholder="KIM-10"
                    value={subjectForm.code}
                    onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Nama Mapel</label>
                  <input
                    required
                    type="text"
                    placeholder="Kimia Dasar"
                    value={subjectForm.name}
                    onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Beban (JP/Minggu)</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={subjectForm.credits}
                    onChange={(e) =>
                      setSubjectForm({ ...subjectForm, credits: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">KKM</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={subjectForm.kkm}
                    onChange={(e) =>
                      setSubjectForm({ ...subjectForm, kkm: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Jadwal</label>
                <input
                  type="text"
                  value={subjectForm.schedule}
                  onChange={(e) => setSubjectForm({ ...subjectForm, schedule: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddSubject(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Mapel
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={showResetConfirm}
        title="Reset seluruh data LMS?"
        description="Seluruh perubahan yang Anda buat di browser ini akan dikembalikan ke struktur data awal contoh."
        confirmLabel="Reset Data"
        danger
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={() => {
          onResetState();
          setShowResetConfirm(false);
          setSelected({ kind: 'institution' });
          showToast('Data LMS dikembalikan ke kondisi awal.');
        }}
      />

      <ConfirmModal
        open={!!deleteTarget}
        title={`Hapus ${deleteTarget?.kind === 'class' ? 'kelas' : 'mata pelajaran'}?`}
        description={`Menghapus "${deleteTarget?.label ?? ''}" juga akan menghapus modul dan tugas yang terhubung di bawahnya.`}
        confirmLabel="Hapus Permanen"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
