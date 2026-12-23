import React, { useMemo, useState } from 'react';
import { Pin, Plus, Trash2 } from 'lucide-react';
import type { Announcement, LMSState, Role } from '../types/lms';
import { formatDateID, generateId } from '../utils/storage';
import { ConfirmModal } from './ConfirmModal';

interface AnnouncementsViewProps {
  state: LMSState;
  role: Role;
  activeStudentId?: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
}

const CATEGORIES: Announcement['category'][] = ['Akademik', 'Ujian', 'Kegiatan', 'Sistem'];

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  state,
  role,
  activeStudentId,
  onUpdateState,
}) => {
  const canManage = role === 'admin' || role === 'teacher';
  const studentClassId =
    role === 'student' && activeStudentId
      ? state.users.find((u) => u.id === activeStudentId)?.classId
      : undefined;
  const [catFilter, setCatFilter] = useState<'all' | Announcement['category']>('all');
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [form, setForm] = useState({
    title: '',
    body: '',
    category: 'Akademik' as Announcement['category'],
    targetClassId: '',
    pinned: false,
  });

  const list = useMemo(() => {
    return state.announcements
      .filter((a) => (catFilter === 'all' ? true : a.category === catFilter))
      .filter((a) => {
        if (role === 'student' && a.targetClassId) {
          return a.targetClassId === studentClassId;
        }
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  }, [state.announcements, catFilter, role, studentClassId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;
    const author =
      state.users.find((u) => u.role === (role === 'admin' ? 'admin' : 'teacher'))?.id ??
      state.users[0]?.id ??
      '';
    const created: Announcement = {
      id: generateId('ann'),
      title: form.title.trim(),
      body: form.body.trim(),
      category: form.category,
      authorId: author,
      createdAt: '2026-12-22',
      targetClassId: form.targetClassId || undefined,
      pinned: form.pinned,
    };
    onUpdateState((prev) => ({
      ...prev,
      announcements: [created, ...prev.announcements],
    }));
    setForm({ title: '', body: '', category: 'Akademik', targetClassId: '', pinned: false });
    setShowModal(false);
  };

  const togglePin = (id: string) => {
    onUpdateState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === id ? { ...a, pinned: !a.pinned } : a
      ),
    }));
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Pengumuman Akademik
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Informasi resmi sekolah, jadwal ujian, pembaruan rubrik, dan agenda kegiatan siswa.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] sm:w-auto transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tulis Pengumuman
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setCatFilter('all')}
          className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            catFilter === 'all'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Semua
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              catFilter === cat
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {list.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            Belum ada pengumuman untuk kategori ini.
          </p>
        ) : (
          list.map((ann) => {
            const author = state.users.find((u) => u.id === ann.authorId);
            const targetCls = ann.targetClassId
              ? state.classes.find((c) => c.id === ann.targetClassId)?.name
              : 'Seluruh Sekolah';
            return (
              <article key={ann.id} className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {ann.pinned ? (
                        <span className="font-medium text-[#0F766E]">Disematkan · </span>
                      ) : null}
                      {ann.category} · {targetCls} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateID(ann.createdAt)}
                      </span>
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">
                      {ann.title}
                    </h2>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePin(ann.id)}
                        aria-label="Sematkan pengumuman"
                        className={`rounded-md p-1.5 transition-colors ${
                          ann.pinned
                            ? 'bg-[#F0FDFA] text-[#0F766E]'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        }`}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ann)}
                        aria-label="Hapus pengumuman"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
                  {ann.body}
                </p>
                {role !== 'student' && (
                  <p className="mt-3 text-xs text-slate-500">
                    Oleh {author?.name ?? 'Pengelola Akademik'}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">Tulis Pengumuman Baru</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Judul</label>
                <input
                  required
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as Announcement['category'],
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Sasaran</label>
                  <select
                    value={form.targetClassId}
                    onChange={(e) => setForm({ ...form, targetClassId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Seluruh Sekolah</option>
                    {state.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Isi Pengumuman</label>
                <textarea
                  required
                  rows={4}
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                  className="rounded border-slate-300 text-[#0F766E]"
                />
                Sematkan di bagian atas papan pengumuman
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                Terbitkan
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Hapus pengumuman?"
        description={`Pengumuman "${deleteTarget?.title ?? ''}" akan dihapus dari daftar.`}
        confirmLabel="Hapus"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          onUpdateState((prev) => ({
            ...prev,
            announcements: prev.announcements.filter((a) => a.id !== deleteTarget.id),
          }));
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
