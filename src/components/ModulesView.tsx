import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, ImagePlus, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import type {
  LMSState,
  LearningModule,
  LessonItem,
  LessonType,
  Role,
} from '../types/lms';
import { formatDateID, generateId } from '../utils/storage';
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_IMAGE_MIME,
  MAX_IMAGE_SIZE_BYTES,
  isSafeImageSrc,
  readImageAsDataUrl,
} from '../utils/image';
import { ConfirmModal } from './ConfirmModal';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  helperText?: string;
}

const ImagePickerField: React.FC<ImagePickerFieldProps> = ({
  label,
  value,
  onChange,
  helperText,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const isInlineData = value.startsWith('data:');
  const safePreview = isSafeImageSrc(value);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError('Format tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError('Ukuran gambar maksimal 1 MB. Gunakan URL gambar untuk ukuran lebih besar.');
      return;
    }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      if (!isSafeImageSrc(dataUrl)) {
        setError('File gambar tidak valid.');
        return;
      }
      onChange(dataUrl);
    } catch {
      setError('Gagal membaca file gambar.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-600">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_IMAGE_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
          >
            <Upload className="h-3 w-3" />
            {value ? 'Ganti Gambar' : 'Unggah Gambar'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setError(null);
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="h-3 w-3" />
              Hapus
            </button>
          )}
        </div>
      </div>

      {!isInlineData && (
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setError(null);
          }}
          placeholder="Atau tempel URL gambar: https://..."
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
        />
      )}

      {safePreview ? (
        <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          <img
            src={value}
            alt="Pratinjau gambar modul"
            referrerPolicy="no-referrer"
            className="h-36 w-full object-contain bg-white"
          />
        </div>
      ) : value.trim() ? (
        <p className="text-[11px] text-red-700">
          URL gambar harus diawali https:// atau http://.
        </p>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-3 py-4 text-xs text-slate-500 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/40 transition-colors"
        >
          <ImagePlus className="h-4 w-4 text-[#0F766E]" />
          <span>Klik untuk unggah gambar (JPG/PNG/WEBP/GIF, maks. 1 MB)</span>
        </div>
      )}

      {error && <p className="text-[11px] text-red-700">{error}</p>}
      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}
    </div>
  );
};

interface ModulesViewProps {
  state: LMSState;
  role: Role;
  activeStudentId: string;
  initialSubjectId?: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
}

export const ModulesView: React.FC<ModulesViewProps> = ({
  state,
  role,
  activeStudentId,
  initialSubjectId,
  onUpdateState,
}) => {
  const canEdit = role === 'admin' || role === 'teacher';
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectId ?? 'all');
  const [openLessonId, setOpenLessonId] = useState<string | null>(null);
  const [openModuleIds, setOpenModuleIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    state.modules.forEach((m) => (map[m.id] = true));
    return map;
  });
  const [showAddModule, setShowAddModule] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [addLessonModuleId, setAddLessonModuleId] = useState<string | null>(null);
  const [editingLessonTarget, setEditingLessonTarget] = useState<{
    moduleId: string;
    lessonId: string;
  } | null>(null);
  const [deleteModuleTarget, setDeleteModuleTarget] = useState<LearningModule | null>(null);
  const [deleteLessonTarget, setDeleteLessonTarget] = useState<{
    moduleId: string;
    lesson: LessonItem;
  } | null>(null);
  const [thumbnailTarget, setThumbnailTarget] = useState<LearningModule | null>(null);
  const [thumbnailDraft, setThumbnailDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [moduleForm, setModuleForm] = useState({
    subjectId: initialSubjectId ?? state.subjects[0]?.id ?? '',
    chapterNumber: 1,
    title: '',
    objective: '',
    status: 'Terbit' as 'Terbit' | 'Draf',
    coverImage: '',
  });

  const [lessonForm, setLessonForm] = useState({
    title: '',
    type: 'Bacaan' as LessonType,
    durationMinutes: 20,
    content: '',
    resourceLabel: '',
    imageUrl: '',
  });

  useEffect(() => {
    if (initialSubjectId) {
      setSubjectFilter(initialSubjectId);
      setModuleForm((prev) => ({ ...prev, subjectId: initialSubjectId }));
    }
  }, [initialSubjectId]);

  const activeStudent = state.users.find((u) => u.id === activeStudentId);

  const visibleModules = useMemo(() => {
    return state.modules
      .filter((mod) => {
        if (role === 'student' && mod.status === 'Draf') return false;
        if (role === 'student' && activeStudent?.classId) {
          const sub = state.subjects.find((s) => s.id === mod.subjectId);
          if (sub && sub.classId !== activeStudent.classId && subjectFilter === 'all') {
            return false;
          }
        }
        if (subjectFilter !== 'all' && mod.subjectId !== subjectFilter) return false;
        return true;
      })
      .sort((a, b) => a.chapterNumber - b.chapterNumber);
  }, [state.modules, state.subjects, role, activeStudent, subjectFilter]);

  const handleToggleComplete = (moduleId: string, lessonId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      modules: prev.modules.map((mod) =>
        mod.id !== moduleId
          ? mod
          : {
              ...mod,
              lessons: mod.lessons.map((les) => {
                if (les.id !== lessonId) return les;
                const exists = les.completedByStudentIds.includes(activeStudentId);
                return {
                  ...les,
                  completedByStudentIds: exists
                    ? les.completedByStudentIds.filter((id) => id !== activeStudentId)
                    : [...les.completedByStudentIds, activeStudentId],
                };
              }),
            }
      ),
    }));
  };

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const todayIso = () => new Date().toISOString().slice(0, 10);

  const handleToggleStatus = (moduleId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      modules: prev.modules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              status: m.status === 'Terbit' ? 'Draf' : 'Terbit',
              updatedAt: todayIso(),
            }
          : m
      ),
    }));
  };

  const openAddModule = () => {
    const defaultSubject =
      subjectFilter !== 'all' ? subjectFilter : state.subjects[0]?.id ?? '';
    const nextChapter =
      state.modules.filter((m) => m.subjectId === defaultSubject).length + 1;
    setEditingModuleId(null);
    setModuleForm({
      subjectId: defaultSubject,
      chapterNumber: nextChapter,
      title: '',
      objective: '',
      status: 'Terbit',
      coverImage: '',
    });
    setShowAddModule(true);
  };

  const openEditModule = (mod: LearningModule) => {
    setEditingModuleId(mod.id);
    setModuleForm({
      subjectId: mod.subjectId,
      chapterNumber: mod.chapterNumber,
      title: mod.title,
      objective: mod.objective,
      status: mod.status,
      coverImage: mod.coverImage ?? '',
    });
    setShowAddModule(true);
  };

  const handleSaveModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleForm.title.trim() || !moduleForm.subjectId) return;
    const chapterNumber = Math.max(1, Number(moduleForm.chapterNumber) || 1);
    const cleanedCover = moduleForm.coverImage.trim();
    const coverImage = isSafeImageSrc(cleanedCover) ? cleanedCover : undefined;

    if (editingModuleId) {
      onUpdateState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === editingModuleId
            ? {
                ...m,
                subjectId: moduleForm.subjectId,
                chapterNumber,
                title: moduleForm.title.trim(),
                objective:
                  moduleForm.objective.trim() ||
                  'Tujuan pembelajaran untuk penguasaan kompetensi bab ini.',
                status: moduleForm.status,
                coverImage,
                updatedAt: todayIso(),
              }
            : m
        ),
      }));
      flashNotice(`Modul "${moduleForm.title.trim()}" berhasil diperbarui.`);
    } else {
      const newMod: LearningModule = {
        id: generateId('mod'),
        subjectId: moduleForm.subjectId,
        chapterNumber,
        title: moduleForm.title.trim(),
        objective:
          moduleForm.objective.trim() ||
          'Tujuan pembelajaran untuk penguasaan kompetensi bab ini.',
        status: moduleForm.status,
        coverImage,
        updatedAt: todayIso(),
        lessons: [],
      };
      onUpdateState((prev) => ({
        ...prev,
        modules: [...prev.modules, newMod],
      }));
      setOpenModuleIds((prev) => ({ ...prev, [newMod.id]: true }));
      flashNotice(`Modul "${newMod.title}" berhasil ditambahkan.`);
    }

    setEditingModuleId(null);
    setShowAddModule(false);
  };

  const openAddLesson = (moduleId: string) => {
    setEditingLessonTarget(null);
    setLessonForm({
      title: '',
      type: 'Bacaan',
      durationMinutes: 20,
      content: '',
      resourceLabel: '',
      imageUrl: '',
    });
    setAddLessonModuleId(moduleId);
  };

  const openEditLesson = (moduleId: string, les: LessonItem) => {
    setEditingLessonTarget({ moduleId, lessonId: les.id });
    setLessonForm({
      title: les.title,
      type: les.type,
      durationMinutes: les.durationMinutes,
      content: les.content,
      resourceLabel: les.resourceLabel ?? '',
      imageUrl: les.imageUrl ?? '',
    });
    setAddLessonModuleId(moduleId);
  };

  const handleSaveLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addLessonModuleId || !lessonForm.title.trim()) return;
    const durationMinutes = Math.max(5, Number(lessonForm.durationMinutes) || 20);
    const content =
      lessonForm.content.trim() ||
      'Ringkasan materi pembelajaran untuk dibaca dan didiskusikan bersama di kelas.';
    const resourceLabel = lessonForm.resourceLabel.trim() || undefined;
    const cleanedImg = lessonForm.imageUrl.trim();
    const imageUrl = isSafeImageSrc(cleanedImg) ? cleanedImg : undefined;

    if (editingLessonTarget) {
      onUpdateState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === editingLessonTarget.moduleId
            ? {
                ...m,
                updatedAt: todayIso(),
                lessons: m.lessons.map((les) =>
                  les.id === editingLessonTarget.lessonId
                    ? {
                        ...les,
                        title: lessonForm.title.trim(),
                        type: lessonForm.type,
                        durationMinutes,
                        content,
                        resourceLabel,
                        imageUrl,
                      }
                    : les
                ),
              }
            : m
        ),
      }));
      flashNotice(`Aktivitas "${lessonForm.title.trim()}" berhasil diperbarui.`);
    } else {
      const newLesson: LessonItem = {
        id: generateId('les'),
        title: lessonForm.title.trim(),
        type: lessonForm.type,
        durationMinutes,
        content,
        resourceLabel,
        imageUrl,
        completedByStudentIds: [],
      };
      onUpdateState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === addLessonModuleId
            ? { ...m, updatedAt: todayIso(), lessons: [...m.lessons, newLesson] }
            : m
        ),
      }));
      setOpenModuleIds((prev) => ({ ...prev, [addLessonModuleId]: true }));
      setOpenLessonId(newLesson.id);
      flashNotice(`Aktivitas "${newLesson.title}" berhasil ditambahkan.`);
    }

    setEditingLessonTarget(null);
    setAddLessonModuleId(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Materi & Modul Belajar
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Susunan bab, tujuan pembelajaran, dan aktivitas belajar terstruktur per mata pelajaran.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAddModule}
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] sm:w-auto transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tambah Modul Bab
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-sm text-[#0F766E]">
          {notice}
        </div>
      )}

      {/* Subject filter (swipeable single row on Android) */}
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
        {state.subjects
          .filter((sub) =>
            role === 'student' && activeStudent?.classId
              ? sub.classId === activeStudent.classId
              : true
          )
          .map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(sub.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subjectFilter === sub.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sub.name}
            </button>
          ))}
      </div>

      {/* Module list */}
      {visibleModules.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">Belum ada modul yang tersedia</p>
          <p className="mt-1 text-xs text-slate-500">
            Pilih mata pelajaran lain atau tambahkan bab pembelajaran baru.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleModules.map((mod) => {
            const sub = state.subjects.find((s) => s.id === mod.subjectId);
            const isOpen = !!openModuleIds[mod.id];
            const completedCount = mod.lessons.filter((l) =>
              l.completedByStudentIds.includes(activeStudentId)
            ).length;

            return (
              <section
                key={mod.id}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white"
              >
                <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenModuleIds((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                      }
                      aria-label={isOpen ? `Tutup ${mod.title}` : `Buka ${mod.title}`}
                      className="shrink-0 text-slate-400 hover:text-slate-700"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>

                    {/* Module Thumbnail Preview (clickable to add/edit for admin & teacher) */}
                    {mod.coverImage && isSafeImageSrc(mod.coverImage) ? (
                      canEdit ? (
                        <button
                          type="button"
                          onClick={() => {
                            setThumbnailTarget(mod);
                            setThumbnailDraft(mod.coverImage ?? '');
                          }}
                          title="Klik untuk edit thumbnail modul"
                          aria-label={`Edit thumbnail ${mod.title}`}
                          className="group relative h-12 w-16 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 sm:h-14 sm:w-20"
                        >
                          <img
                            src={mod.coverImage}
                            alt={`Thumbnail ${mod.title}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                            <Pencil className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ) : (
                        <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 sm:h-14 sm:w-20">
                          <img
                            src={mod.coverImage}
                            alt={`Thumbnail ${mod.title}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )
                    ) : canEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          setThumbnailTarget(mod);
                          setThumbnailDraft('');
                        }}
                        title="Tambah thumbnail modul"
                        aria-label={`Tambah thumbnail ${mod.title}`}
                        className="flex h-12 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border border-dashed border-slate-300 bg-slate-50 text-[10px] font-medium text-slate-500 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/50 hover:text-[#0F766E] sm:h-14 sm:w-20 transition-colors"
                      >
                        <ImagePlus className="h-4 w-4" />
                        <span>Thumb</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() =>
                        setOpenModuleIds((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                      }
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs text-slate-500">
                        {sub?.name ?? '-'} · Bab {mod.chapterNumber} ·{' '}
                        <span
                          className={
                            mod.status === 'Terbit' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {mod.status}
                        </span>{' '}
                        · Diperbarui <span className="font-mono tabular-nums">{formatDateID(mod.updatedAt)}</span>
                      </p>
                      <h2 className="mt-0.5 text-sm font-semibold text-slate-900 sm:text-base">
                        {mod.title}
                      </h2>
                    </button>
                  </div>
                  <div className="flex flex-wrap shrink-0 items-center gap-1.5 pl-6 sm:flex-nowrap sm:gap-2 sm:pl-0">
                    {role === 'student' ? (
                      <span className="font-mono text-xs text-slate-600 tabular-nums">
                        {completedCount}/{mod.lessons.length} selesai
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(mod.id)}
                          className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:px-3 transition-colors"
                        >
                          {mod.status === 'Terbit' ? 'Jadikan Draf' : 'Terbitkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddLesson(mod.id)}
                          className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] sm:px-3 transition-colors"
                        >
                          + Aktivitas
                        </button>
                        <button
                          type="button"
                          aria-label={`${mod.coverImage ? 'Edit' : 'Tambah'} thumbnail ${mod.title}`}
                          onClick={() => {
                            setThumbnailTarget(mod);
                            setThumbnailDraft(mod.coverImage ?? '');
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[#0F766E]" />
                          Thumbnail
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${mod.title}`}
                          onClick={() => openEditModule(mod)}
                          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${mod.title}`}
                          onClick={() => setDeleteModuleTarget(mod)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div>
                    {mod.coverImage && isSafeImageSrc(mod.coverImage) && (
                      <div className="border-b border-slate-100 bg-slate-50">
                        <img
                          src={mod.coverImage}
                          alt={`Sampul ${mod.title}`}
                          referrerPolicy="no-referrer"
                          className="h-48 w-full object-cover"
                        />
                      </div>
                    )}
                    <p className="border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs leading-relaxed text-slate-600">
                      <span className="font-medium text-slate-800">Tujuan Pembelajaran:</span>{' '}
                      {mod.objective}
                    </p>
                    {mod.lessons.length === 0 ? (
                      <p className="px-5 py-6 text-center text-xs text-slate-500">
                        Belum ada aktivitas dalam bab ini.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {mod.lessons.map((les, idx) => {
                          const isCompleted = les.completedByStudentIds.includes(activeStudentId);
                          const isExpanded = openLessonId === les.id;
                          return (
                            <div key={les.id} className="px-5 py-3.5">
                              <div className="flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() => setOpenLessonId(isExpanded ? null : les.id)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                >
                                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-slate-900">
                                      {les.title}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {les.type} ·{' '}
                                      <span className="tabular-nums">
                                        {les.durationMinutes} menit
                                      </span>
                                      {les.resourceLabel ? ` · ${les.resourceLabel}` : ''}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex shrink-0 items-center gap-2">
                                  {role === 'student' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleComplete(mod.id, les.id)}
                                      className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                        isCompleted
                                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      {isCompleted && <Check className="h-3.5 w-3.5" />}
                                      {isCompleted ? 'Selesai' : 'Tandai Selesai'}
                                    </button>
                                  ) : (
                                    <span className="hidden font-mono text-xs text-slate-500 tabular-nums sm:inline">
                                      {les.completedByStudentIds.length} siswa selesai
                                    </span>
                                  )}
                                  {canEdit && (
                                    <>
                                      <button
                                        type="button"
                                        aria-label={`Edit aktivitas ${les.title}`}
                                        onClick={() => openEditLesson(mod.id, les)}
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Hapus aktivitas ${les.title}`}
                                        onClick={() =>
                                          setDeleteLessonTarget({ moduleId: mod.id, lesson: les })
                                        }
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setOpenLessonId(isExpanded ? null : les.id)}
                                    className="whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
                                  >
                                    {isExpanded ? 'Tutup' : 'Buka'}
                                  </button>
                                </div>
                              </div>
                              {isExpanded && (
                                <div className="mt-3 space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-700">
                                  {les.imageUrl && isSafeImageSrc(les.imageUrl) && (
                                    <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
                                      <img
                                        src={les.imageUrl}
                                        alt={`Ilustrasi ${les.title}`}
                                        referrerPolicy="no-referrer"
                                        className="max-h-96 w-full object-contain"
                                      />
                                    </div>
                                  )}
                                  <p className="whitespace-pre-wrap">{les.content}</p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Add / Edit Module Modal */}
      {showAddModule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveModule}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {editingModuleId ? 'Edit Modul Bab' : 'Tambah Modul Bab Baru'}
            </h3>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Mata Pelajaran</label>
                  <select
                    value={moduleForm.subjectId}
                    onChange={(e) => setModuleForm({ ...moduleForm, subjectId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {state.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">No. Bab</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={moduleForm.chapterNumber}
                    onChange={(e) =>
                      setModuleForm({ ...moduleForm, chapterNumber: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Judul Bab</label>
                <input
                  required
                  type="text"
                  placeholder="Misal: Fungsi Trigonometri Dasar"
                  value={moduleForm.title}
                  onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Tujuan Pembelajaran</label>
                <textarea
                  rows={2}
                  value={moduleForm.objective}
                  onChange={(e) => setModuleForm({ ...moduleForm, objective: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Status Publikasi</label>
                <select
                  value={moduleForm.status}
                  onChange={(e) =>
                    setModuleForm({
                      ...moduleForm,
                      status: e.target.value as 'Terbit' | 'Draf',
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="Terbit">Terbit</option>
                  <option value="Draf">Draf</option>
                </select>
              </div>
              <ImagePickerField
                label="Thumbnail / Sampul Modul (opsional)"
                value={moduleForm.coverImage}
                onChange={(next) => setModuleForm({ ...moduleForm, coverImage: next })}
                helperText="Gambar lokal disimpan di browser. Gunakan URL https:// agar ikut tersinkron ke Google Sheets."
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddModule(false);
                  setEditingModuleId(null);
                }}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                {editingModuleId ? 'Simpan Perubahan' : 'Simpan Modul'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Lesson Modal */}
      {addLessonModuleId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveLesson}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {editingLessonTarget ? 'Edit Aktivitas Belajar' : 'Tambah Aktivitas Belajar'}
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Judul Materi</label>
                <input
                  required
                  type="text"
                  placeholder="Misal: Pembahasan Latihan Soal"
                  value={lessonForm.title}
                  onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Jenis Aktivitas</label>
                  <select
                    value={lessonForm.type}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, type: e.target.value as LessonType })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="Bacaan">Bacaan</option>
                    <option value="Video">Video</option>
                    <option value="Praktikum">Praktikum</option>
                    <option value="Diskusi">Diskusi</option>
                    <option value="Kuis">Kuis</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Durasi (menit)</label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={lessonForm.durationMinutes}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, durationMinutes: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Label Lampiran (opsional)</label>
                <input
                  type="text"
                  placeholder="Misal: Modul PDF · 2,1 MB"
                  value={lessonForm.resourceLabel}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, resourceLabel: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Isi / Ringkasan Materi</label>
                <textarea
                  rows={3}
                  value={lessonForm.content}
                  onChange={(e) => setLessonForm({ ...lessonForm, content: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <ImagePickerField
                label="Gambar / Ilustrasi Materi (opsional)"
                value={lessonForm.imageUrl}
                onChange={(next) => setLessonForm({ ...lessonForm, imageUrl: next })}
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAddLessonModuleId(null);
                  setEditingLessonTarget(null);
                }}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                {editingLessonTarget ? 'Simpan Perubahan' : 'Simpan Aktivitas'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteModuleTarget}
        title="Hapus modul pembelajaran?"
        description={`Modul "${deleteModuleTarget?.title ?? ''}" beserta seluruh aktivitas di dalamnya akan dihapus.`}
        confirmLabel="Hapus Modul"
        danger
        onCancel={() => setDeleteModuleTarget(null)}
        onConfirm={() => {
          if (!deleteModuleTarget) return;
          onUpdateState((prev) => ({
            ...prev,
            modules: prev.modules.filter((m) => m.id !== deleteModuleTarget.id),
          }));
          setDeleteModuleTarget(null);
        }}
      />

      <ConfirmModal
        open={!!deleteLessonTarget}
        title="Hapus aktivitas belajar?"
        description={`Aktivitas "${deleteLessonTarget?.lesson.title ?? ''}" akan dihapus dari modul ini.`}
        confirmLabel="Hapus Aktivitas"
        danger
        onCancel={() => setDeleteLessonTarget(null)}
        onConfirm={() => {
          if (!deleteLessonTarget) return;
          onUpdateState((prev) => ({
            ...prev,
            modules: prev.modules.map((m) =>
              m.id === deleteLessonTarget.moduleId
                ? {
                    ...m,
                    updatedAt: todayIso(),
                    lessons: m.lessons.filter((l) => l.id !== deleteLessonTarget.lesson.id),
                  }
                : m
            ),
          }));
          setDeleteLessonTarget(null);
        }}
      />

      {/* Quick Add / Edit Module Thumbnail Modal */}
      {thumbnailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="thumbnail-modal-title"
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
                modules: prev.modules.map((m) =>
                  m.id === thumbnailTarget.id
                    ? { ...m, coverImage: trimmed || undefined, updatedAt: todayIso() }
                    : m
                ),
              }));
              setThumbnailTarget(null);
              flashNotice(
                trimmed
                  ? 'Thumbnail modul ajar berhasil disimpan.'
                  : 'Thumbnail modul ajar berhasil dihapus.'
              );
            }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 id="thumbnail-modal-title" className="text-base font-semibold text-slate-900">
              {thumbnailTarget.coverImage ? 'Edit Thumbnail Modul' : 'Tambah Thumbnail Modul'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Bab {thumbnailTarget.chapterNumber} · {thumbnailTarget.title}
            </p>
            <div className="mt-4">
              <ImagePickerField
                label="Gambar Thumbnail"
                value={thumbnailDraft}
                onChange={setThumbnailDraft}
                helperText="Disarankan rasio lanskap (16:9 atau 4:3). Gunakan URL https:// agar tersinkron ke Google Sheets."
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
