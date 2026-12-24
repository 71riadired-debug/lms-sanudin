import React, { useMemo, useState } from 'react';
import { BookOpen, ImagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { ClassRoom, LMSState, NavSection, Role, Subject } from '../types/lms';
import { generateId, getGradeLevels } from '../utils/storage';
import { isSafeImageSrc } from '../utils/image';
import { ImagePickerField } from './ImagePickerField';
import { ConfirmModal } from './ConfirmModal';

interface ClassesViewProps {
  state: LMSState;
  role: Role;
  activeStudentId: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
  onNavigate: (section: NavSection, context?: { subjectId?: string; assignmentId?: string }) => void;
}

export const ClassesView: React.FC<ClassesViewProps> = ({
  state,
  role,
  activeStudentId,
  onUpdateState,
  onNavigate,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [editingLevelOld, setEditingLevelOld] = useState<string | null>(null);
  const [levelInput, setLevelInput] = useState('');
  const [levelError, setLevelError] = useState<string | null>(null);
  const [deleteLevelTarget, setDeleteLevelTarget] = useState<string | null>(null);
  const [thumbnailTarget, setThumbnailTarget] = useState<Subject | null>(null);
  const [thumbnailDraft, setThumbnailDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    classId: state.classes[0]?.id ?? '',
    teacherId: state.users.find((u) => u.role === 'teacher')?.id ?? '',
    credits: 3,
    kkm: state.institution.kkmDefault,
    schedule: 'Kamis 08:15 · Jumat 10:00',
    description: '',
    coverImage: '',
  });
  const [classForm, setClassForm] = useState({
    name: '',
    gradeLevel: '10',
    track: '',
    homeroomTeacherId: '',
    room: '',
    capacity: 32,
  });

  const canEdit = role === 'admin' || role === 'teacher';
  const gradeLevels = useMemo(() => getGradeLevels(state), [state.gradeLevels, state.classes]);
  const activeStudent = state.users.find((u) => u.id === activeStudentId);
  const teachers = state.users.filter((u) => u.role === 'teacher');

  const filterClasses = useMemo(() => {
    if (role === 'teacher') {
      const assignedClassIds = new Set(
        state.subjects.filter((s) => s.teacherId === activeStudentId).map((s) => s.classId)
      );
      return state.classes.filter((c) => assignedClassIds.has(c.id));
    }
    return state.classes;
  }, [state.classes, state.subjects, role, activeStudentId]);

  const filteredSubjects = useMemo(() => {
    return state.subjects.filter((sub) => {
      if (role === 'student' && activeStudent?.classId) {
        if (sub.classId !== activeStudent.classId) return false;
      } else if (role === 'teacher' && sub.teacherId !== activeStudentId) {
        return false;
      } else if (selectedClassId !== 'all' && sub.classId !== selectedClassId) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const teacher = state.users.find((u) => u.id === sub.teacherId);
        return (
          sub.name.toLowerCase().includes(q) ||
          sub.code.toLowerCase().includes(q) ||
          (role !== 'student' && (teacher?.name.toLowerCase().includes(q) ?? false))
        );
      }
      return true;
    });
  }, [state.subjects, state.users, role, activeStudent, activeStudentId, selectedClassId, search]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const openAddSubject = () => {
    setEditingSubjectId(null);
    setForm({
      code: '',
      name: '',
      classId: selectedClassId !== 'all' ? selectedClassId : state.classes[0]?.id ?? '',
      teacherId: role === 'teacher' ? activeStudentId : teachers[0]?.id ?? '',
      credits: 3,
      kkm: state.institution.kkmDefault,
      schedule: 'Kamis 08:15 · Jumat 10:00',
      description: '',
      coverImage: '',
    });
    setShowAddModal(true);
  };

  const openEditSubject = (sub: Subject) => {
    if (role === 'teacher' && sub.teacherId !== activeStudentId) return;
    setEditingSubjectId(sub.id);
    setForm({
      code: sub.code,
      name: sub.name,
      classId: sub.classId,
      teacherId: sub.teacherId,
      credits: sub.credits,
      kkm: sub.kkm,
      schedule: sub.schedule,
      description: sub.description,
      coverImage: sub.coverImage ?? '',
    });
    setShowAddModal(true);
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.classId) return;
    const code = (form.code.trim() || form.name.slice(0, 3)).toUpperCase();
    const credits = Math.max(1, Number(form.credits) || 3);
    const kkm = Math.max(50, Math.min(100, Number(form.kkm) || 75));
    const schedule = form.schedule.trim() || 'Terjadwal';
    const description =
      form.description.trim() ||
      'Capaian pembelajaran dan rangkaian modul terstruktur sesuai kurikulum aktif.';
    const cleanedCover = form.coverImage.trim();
    const coverImage = isSafeImageSrc(cleanedCover) ? cleanedCover : undefined;
    const effectiveTeacherId =
      role === 'teacher' ? activeStudentId : form.teacherId || teachers[0]?.id || '';

    if (editingSubjectId) {
      onUpdateState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) =>
          s.id === editingSubjectId &&
          (role !== 'teacher' || s.teacherId === activeStudentId)
            ? {
                ...s,
                code,
                name: form.name.trim(),
                classId: form.classId,
                teacherId: role === 'teacher' ? s.teacherId : form.teacherId || s.teacherId,
                credits,
                kkm,
                schedule,
                description,
                coverImage,
              }
            : s
        ),
      }));
      flashNotice(`Mata pelajaran "${form.name.trim()}" berhasil diperbarui.`);
    } else {
      const newSub: Subject = {
        id: generateId('sub'),
        code,
        name: form.name.trim(),
        classId: form.classId,
        teacherId: effectiveTeacherId,
        credits,
        kkm,
        schedule,
        description,
        coverImage,
      };
      onUpdateState((prev) => ({
        ...prev,
        subjects: [...prev.subjects, newSub],
      }));
      flashNotice(`Mata pelajaran "${newSub.name}" berhasil ditambahkan.`);
    }

    setEditingSubjectId(null);
    setShowAddModal(false);
  };

  const openEditClass = (cls: ClassRoom) => {
    setEditingClassId(cls.id);
    setClassForm({
      name: cls.name,
      gradeLevel: cls.gradeLevel,
      track: cls.track,
      homeroomTeacherId: cls.homeroomTeacherId,
      room: cls.room,
      capacity: cls.capacity,
    });
  };

  const handleSaveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClassId || !classForm.name.trim()) return;
    onUpdateState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === editingClassId
          ? {
              ...c,
              name: classForm.name.trim(),
              gradeLevel: classForm.gradeLevel,
              track: classForm.track.trim() || 'Umum',
              homeroomTeacherId: classForm.homeroomTeacherId || c.homeroomTeacherId,
              room: classForm.room.trim() || '-',
              capacity: Math.max(10, Math.min(60, Number(classForm.capacity) || 32)),
            }
          : c
      ),
    }));
    flashNotice(`Data kelas "${classForm.name.trim()}" berhasil diperbarui.`);
    setEditingClassId(null);
  };

  const openAddLevel = () => {
    setEditingLevelOld(null);
    setLevelInput('');
    setLevelError(null);
    setShowLevelModal(true);
  };

  const openEditLevel = (level: string) => {
    setEditingLevelOld(level);
    setLevelInput(level);
    setLevelError(null);
    setShowLevelModal(true);
  };

  const handleSaveLevel = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = levelInput.trim();
    if (!cleaned) {
      setLevelError('Nama tingkat tidak boleh kosong.');
      return;
    }
    const duplicate = gradeLevels.some(
      (lv) =>
        lv.toLowerCase() === cleaned.toLowerCase() &&
        (!editingLevelOld || lv !== editingLevelOld)
    );
    if (duplicate) {
      setLevelError(`Tingkat "${cleaned}" sudah tersedia.`);
      return;
    }

    if (editingLevelOld) {
      onUpdateState((prev) => {
        const currentLevels = getGradeLevels(prev);
        const nextLevels = currentLevels.map((lv) =>
          lv === editingLevelOld ? cleaned : lv
        );
        return {
          ...prev,
          gradeLevels: nextLevels,
          classes: prev.classes.map((c) =>
            c.gradeLevel === editingLevelOld ? { ...c, gradeLevel: cleaned } : c
          ),
        };
      });
      flashNotice(`Tingkat "${editingLevelOld}" berhasil diubah menjadi "${cleaned}".`);
    } else {
      onUpdateState((prev) => ({
        ...prev,
        gradeLevels: [...getGradeLevels(prev), cleaned],
      }));
      flashNotice(`Tingkat "${cleaned}" berhasil ditambahkan.`);
    }

    setShowLevelModal(false);
    setEditingLevelOld(null);
    setLevelInput('');
    setLevelError(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Kelas & Mata Pelajaran
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Kelola daftar mata pelajaran aktif, guru pengampu, jadwal, serta akses ke modul kurikulum.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAddSubject}
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] sm:w-auto transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tambah Mapel
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-sm text-[#0F766E]">
          {notice}
        </div>
      )}

      {/* Editable Tingkat & Rombongan Belajar (Admin & Teacher only) */}
      {canEdit && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xs font-semibold text-slate-900">
                Daftar Tingkat Kelas ({gradeLevels.length} tingkat)
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Tambah atau ubah label tingkat (misal: 10, 11, 12, X, XI, XII, atau 7–9).
              </p>
            </div>
            <button
              type="button"
              onClick={openAddLevel}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Tingkat
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {gradeLevels.map((level) => {
              const usedCount = state.classes.filter((c) => c.gradeLevel === level).length;
              return (
                <div
                  key={level}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-900">Tingkat {level}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    ({usedCount} kelas)
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit tingkat ${level}`}
                    onClick={() => openEditLevel(level)}
                    className="rounded p-0.5 text-slate-500 hover:bg-white hover:text-[#0F766E] transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {usedCount === 0 && gradeLevels.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus tingkat ${level}`}
                      onClick={() => setDeleteLevelTarget(level)}
                      className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {state.classes.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="mb-3 text-xs font-semibold text-slate-900">
                Data Rombongan Belajar ({state.classes.length} kelas)
              </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {state.classes.map((cls) => {
              const homeroom = state.users.find((u) => u.id === cls.homeroomTeacherId);
              const count = state.users.filter(
                (u) => u.role === 'student' && u.classId === cls.id
              ).length;
              return (
                <div
                  key={cls.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{cls.name}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      Tingkat {cls.gradeLevel} · {cls.track}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Ruang {cls.room} ·{' '}
                      <span className="font-mono tabular-nums">
                        {count}/{cls.capacity}
                      </span>{' '}
                      siswa
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      Wali: {homeroom?.name ?? '-'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Edit kelas ${cls.name}`}
                    onClick={() => openEditClass(cls)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                </div>
              );
            })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {role !== 'student' ? (
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setSelectedClassId('all')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedClassId === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Kelas
            </button>
            {filterClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => setSelectedClassId(cls.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedClassId === cls.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cls.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs font-medium text-slate-600">
            Kelas Anda:{' '}
            <span className="text-slate-900">
              {state.classes.find((c) => c.id === activeStudent?.classId)?.name ?? '-'}
            </span>
          </p>
        )}

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={role === 'student' ? 'Cari mata pelajaran...' : 'Cari mapel atau guru...'}
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Subject cards grid */}
      {filteredSubjects.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            Tidak ada mata pelajaran yang cocok
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ubah filter kelas atau kata kunci pencarian untuk melihat daftar lain.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredSubjects.map((sub) => {
            const cls = state.classes.find((c) => c.id === sub.classId);
            const teacher = state.users.find((u) => u.id === sub.teacherId);
            const modCount = state.modules.filter((m) => m.subjectId === sub.id).length;
            const asgCount = state.assignments.filter((a) => a.subjectId === sub.id).length;
            const studentCount = state.users.filter(
              (u) => u.role === 'student' && u.classId === sub.classId
            ).length;

            return (
              <article
                key={sub.id}
                className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  {sub.coverImage && isSafeImageSrc(sub.coverImage) ? (
                    <img
                      src={sub.coverImage}
                      alt={sub.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-400">
                      <BookOpen className="h-8 w-8" />
                      <span className="mt-2 font-mono text-xs">{sub.code}</span>
                    </div>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setThumbnailTarget(sub);
                        setThumbnailDraft(sub.coverImage ?? '');
                      }}
                      aria-label={`${sub.coverImage ? 'Edit' : 'Tambah'} thumbnail ${sub.name}`}
                      className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur hover:bg-white hover:text-[#0F766E] transition-colors"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[#0F766E]" />
                      {sub.coverImage ? 'Edit Thumbnail' : 'Tambah Thumbnail'}
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs text-slate-500">
                    <span className="font-mono">{sub.code}</span> · {cls?.name ?? '-'} ·{' '}
                    <span className="tabular-nums">{sub.credits} JP</span> · KKM{' '}
                    <span className="font-mono tabular-nums">{sub.kkm}</span>
                  </p>
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900">{sub.name}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 line-clamp-2">
                    {sub.description}
                  </p>

                  <div className="mt-auto pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                      <div>
                        {role !== 'student' ? (
                          <>
                            <p className="font-medium text-slate-800">{teacher?.name ?? '-'}</p>
                            <p className="mt-0.5 tabular-nums">
                              {studentCount} siswa · {modCount} modul · {asgCount} tugas
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-medium text-slate-800">{sub.schedule}</p>
                            <p className="mt-0.5 tabular-nums">
                              {modCount} modul · {asgCount} tugas
                            </p>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Edit ${sub.name}`}
                            onClick={() => openEditSubject(sub)}
                            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('assignments', { subjectId: sub.id })}
                          className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          Tugas
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('modules', { subjectId: sub.id })}
                          className="whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115E59] transition-colors"
                        >
                          Kelola Modul
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Subject Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSubject}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {editingSubjectId ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
            </h3>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kode Mapel</label>
                  <input
                    required
                    type="text"
                    placeholder="BIO-10"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Nama Mapel</label>
                  <input
                    required
                    type="text"
                    placeholder="Biologi Sel"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kelas</label>
                  <select
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {state.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Guru Pengampu</label>
                  <select
                    disabled={role === 'teacher'}
                    value={role === 'teacher' ? activeStudentId : form.teacherId}
                    onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">JP/Minggu</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={form.credits}
                    onChange={(e) => setForm({ ...form, credits: Number(e.target.value) })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">KKM</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={form.kkm}
                    onChange={(e) => setForm({ ...form, kkm: Number(e.target.value) })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Jadwal</label>
                  <input
                    type="text"
                    value={form.schedule}
                    onChange={(e) => setForm({ ...form, schedule: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <ImagePickerField
                label="Thumbnail Mata Pelajaran (opsional)"
                value={form.coverImage}
                onChange={(next) => setForm({ ...form, coverImage: next })}
                helperText="Disarankan rasio lanskap (16:9). Gunakan URL https:// agar ikut tersinkron ke Google Sheets."
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingSubjectId(null);
                }}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                {editingSubjectId ? 'Simpan Perubahan' : 'Simpan Mapel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Class Modal */}
      {editingClassId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveClass}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">Edit Data Kelas</h3>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Nama Kelas</label>
                  <input
                    required
                    type="text"
                    value={classForm.name}
                    onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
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
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Peminatan / Jurusan</label>
                <input
                  type="text"
                  value={classForm.track}
                  onChange={(e) => setClassForm({ ...classForm, track: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Wali Kelas</label>
                <select
                  value={classForm.homeroomTeacherId}
                  onChange={(e) =>
                    setClassForm({ ...classForm, homeroomTeacherId: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Ruang Kelas</label>
                  <input
                    type="text"
                    value={classForm.room}
                    onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kapasitas Siswa</label>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={classForm.capacity}
                    onChange={(e) =>
                      setClassForm({ ...classForm, capacity: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingClassId(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Add / Edit Grade Level Modal */}
      {showLevelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveLevel}
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {editingLevelOld ? `Edit Tingkat ${editingLevelOld}` : 'Tambah Tingkat Baru'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {editingLevelOld
                ? 'Perubahan nama tingkat akan langsung memperbarui seluruh kelas yang menggunakannya.'
                : 'Contoh: 7, 8, 9, 13, X, XI, XII, atau Paket A.'}
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-600">Label Tingkat</label>
              <input
                required
                autoFocus
                type="text"
                maxLength={20}
                placeholder="Misal: 13 atau XII"
                value={levelInput}
                onChange={(e) => {
                  setLevelInput(e.target.value);
                  setLevelError(null);
                }}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
              {levelError && <p className="mt-1.5 text-xs text-red-700">{levelError}</p>}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowLevelModal(false);
                  setEditingLevelOld(null);
                  setLevelError(null);
                }}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                {editingLevelOld ? 'Simpan Perubahan' : 'Tambah Tingkat'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteLevelTarget}
        title="Hapus tingkat kelas?"
        description={`Tingkat "${deleteLevelTarget ?? ''}" tidak sedang digunakan oleh kelas mana pun dan akan dihapus dari daftar.`}
        confirmLabel="Hapus Tingkat"
        danger
        onCancel={() => setDeleteLevelTarget(null)}
        onConfirm={() => {
          if (!deleteLevelTarget) return;
          onUpdateState((prev) => ({
            ...prev,
            gradeLevels: getGradeLevels(prev).filter((lv) => lv !== deleteLevelTarget),
          }));
          flashNotice(`Tingkat "${deleteLevelTarget}" berhasil dihapus.`);
          setDeleteLevelTarget(null);
        }}
      />

      {/* Quick Add / Edit Subject Thumbnail Modal */}
      {thumbnailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-thumbnail-modal-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = thumbnailDraft.trim();
              if (trimmed && !isSafeImageSrc(trimmed)) {
                flashNotice('URL thumbnail harus diawali https:// atau http://.');
                return;
              }
              onUpdateState((prev) => ({
                ...prev,
                subjects: prev.subjects.map((s) =>
                  s.id === thumbnailTarget.id &&
                  (role !== 'teacher' || s.teacherId === activeStudentId)
                    ? { ...s, coverImage: trimmed || undefined }
                    : s
                ),
              }));
              setThumbnailTarget(null);
              flashNotice(
                trimmed
                  ? `Thumbnail mata pelajaran "${thumbnailTarget.name}" berhasil disimpan.`
                  : `Thumbnail mata pelajaran "${thumbnailTarget.name}" berhasil dihapus.`
              );
            }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 id="subject-thumbnail-modal-title" className="text-base font-semibold text-slate-900">
              {thumbnailTarget.coverImage
                ? 'Edit Thumbnail Mata Pelajaran'
                : 'Tambah Thumbnail Mata Pelajaran'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {thumbnailTarget.code} · {thumbnailTarget.name}
            </p>
            <div className="mt-4">
              <ImagePickerField
                label="Gambar Thumbnail"
                value={thumbnailDraft}
                onChange={setThumbnailDraft}
                helperText="Disarankan rasio lanskap (16:9). Gunakan URL https:// agar ikut tersinkron ke Google Sheets."
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setThumbnailTarget(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Thumbnail
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
