import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import type { LMSState, NavSection, Role, Subject } from '../types/lms';
import { generateId } from '../utils/storage';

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
  const [form, setForm] = useState({
    code: '',
    name: '',
    classId: state.classes[0]?.id ?? '',
    teacherId: state.users.find((u) => u.role === 'teacher')?.id ?? '',
    credits: 3,
    kkm: state.institution.kkmDefault,
    schedule: 'Kamis 08:15 · Jumat 10:00',
    description: '',
  });

  const activeStudent = state.users.find((u) => u.id === activeStudentId);
  const teachers = state.users.filter((u) => u.role === 'teacher');

  const filteredSubjects = useMemo(() => {
    return state.subjects.filter((sub) => {
      if (role === 'student' && activeStudent?.classId) {
        if (sub.classId !== activeStudent.classId) return false;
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
  }, [state.subjects, state.users, role, activeStudent, selectedClassId, search]);

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.classId) return;
    const newSub: Subject = {
      id: generateId('sub'),
      code: (form.code.trim() || form.name.slice(0, 3)).toUpperCase(),
      name: form.name.trim(),
      classId: form.classId,
      teacherId: form.teacherId || teachers[0]?.id || '',
      credits: Math.max(1, Number(form.credits) || 3),
      kkm: Math.max(50, Math.min(100, Number(form.kkm) || 75)),
      schedule: form.schedule.trim() || 'Terjadwal',
      description:
        form.description.trim() ||
        'Capaian pembelajaran dan rangkaian modul terstruktur sesuai kurikulum aktif.',
    };
    onUpdateState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, newSub],
    }));
    setForm({
      code: '',
      name: '',
      classId: state.classes[0]?.id ?? '',
      teacherId: teachers[0]?.id ?? '',
      credits: 3,
      kkm: state.institution.kkmDefault,
      schedule: 'Kamis 08:15 · Jumat 10:00',
      description: '',
    });
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kelas & Mata Pelajaran
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola daftar mata pelajaran aktif, guru pengampu, jadwal, serta akses ke modul kurikulum.
          </p>
        </div>
        {(role === 'admin' || role === 'teacher') && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tambah Mapel
          </button>
        )}
      </div>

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
            {state.classes.map((cls) => (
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
                  {sub.coverImage ? (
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

      {/* Add Subject Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddSubject}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h3 className="text-base font-semibold text-slate-900">Tambah Mata Pelajaran</h3>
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
                    value={form.teacherId}
                    onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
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
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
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
    </div>
  );
};
