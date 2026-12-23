import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import type { AuthAccount, LMSState, Role, UserProfile } from '../types/lms';
import { DEFAULT_DEMO_PASSWORD, formatLastLogin } from '../utils/auth';
import { generateId } from '../utils/storage';
import { ConfirmModal } from './ConfirmModal';

interface UsersViewProps {
  state: LMSState;
  role: Role;
  currentUserId: string;
  authAccounts: AuthAccount[];
  onCreateAuthAccount: (
    userId: string,
    email: string,
    plainPassword: string
  ) => Promise<void>;
  onResetPassword: (userId: string, newPassword: string) => Promise<void>;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  teacher: 'Guru',
  student: 'Siswa',
};

export const UsersView: React.FC<UsersViewProps> = ({
  state,
  role,
  currentUserId,
  authAccounts,
  onCreateAuthAccount,
  onResetPassword,
  onUpdateState,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [resetPwDraft, setResetPwDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    identifier: '',
    email: '',
    password: DEFAULT_DEMO_PASSWORD,
    role: 'student' as Role,
    classId: state.classes[0]?.id ?? '',
    specialty: '',
    phone: '',
  });

  const filteredUsers = useMemo(() => {
    return state.users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (classFilter !== 'all' && u.classId !== classFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          u.identifier.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.users, roleFilter, classFilter, search]);

  const selectedUser = state.users.find((u) => u.id === selectedUserId);

  const getStudentStats = (studentId: string) => {
    const subs = state.submissions.filter(
      (s) => s.studentId === studentId && s.status === 'Dinilai' && typeof s.finalScore === 'number'
    );
    const avg =
      subs.length > 0
        ? Math.round(subs.reduce((sum, s) => sum + (s.finalScore ?? 0), 0) / subs.length)
        : null;
    const att = state.attendance.filter((a) => a.studentId === studentId);
    const hadir = att.filter((a) => a.status === 'Hadir').length;
    const attPct = att.length > 0 ? Math.round((hadir / att.length) * 100) : null;
    return { avg, attPct };
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.identifier.trim()) return;
    const emailNorm =
      form.email.trim().toLowerCase() ||
      `${form.name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@sman3nusantara.sch.id`;
    const newUser: UserProfile = {
      id: generateId(form.role === 'student' ? 'usr-stu' : 'usr'),
      name: form.name.trim(),
      identifier: form.identifier.trim(),
      email: emailNorm,
      role: form.role,
      classId: form.role === 'student' ? form.classId : undefined,
      specialty: form.role !== 'student' ? form.specialty.trim() || 'Pengajar' : undefined,
      status: 'Aktif',
      phone: form.phone.trim() || '-',
    };
    onUpdateState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
    }));
    await onCreateAuthAccount(newUser.id, emailNorm, form.password || DEFAULT_DEMO_PASSWORD);
    setForm({
      name: '',
      identifier: '',
      email: '',
      password: DEFAULT_DEMO_PASSWORD,
      role: 'student',
      classId: state.classes[0]?.id ?? '',
      specialty: '',
      phone: '',
    });
    setShowAddModal(false);
    setNotice(`Akun ${newUser.name} siap digunakan untuk masuk.`);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const handleUpdateStatus = (userId: string, status: UserProfile['status']) => {
    onUpdateState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, status } : u)),
    }));
  };

  if (role === 'student') {
    return null;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Data Siswa, Guru & Pengelola
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Direktori lengkap akun akademik, pembagian rombongan belajar, serta ringkasan capaian siswa.
          </p>
        </div>
        {role === 'admin' && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59] sm:w-auto transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tambah Pengguna
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-sm text-[#0F766E]">
          {notice}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(['all', 'student', 'teacher', 'admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  roleFilter === r
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r === 'all' ? 'Semua Peran' : ROLE_LABELS[r]}
              </button>
            ))}
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter kelas"
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Kelas</option>
            {state.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NISN, atau NIP..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {/* Table + optional detail panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className={`overflow-hidden rounded-lg border border-slate-200 bg-white ${
            selectedUser ? 'lg:col-span-8' : 'lg:col-span-12'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-5 py-3 font-medium">Nama Lengkap</th>
                  <th className="px-4 py-3 font-medium">Peran</th>
                  <th className="px-4 py-3 font-medium">NISN / NIP</th>
                  <th className="px-4 py-3 font-medium">Kelas / Bidang</th>
                  <th className="px-4 py-3 text-right font-medium">Nilai</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                      Tidak ada pengguna yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const cls = state.classes.find((c) => c.id === user.classId);
                    const stats = user.role === 'student' ? getStudentStats(user.id) : null;
                    const isSelected = selectedUserId === user.id;
                    return (
                      <tr
                        key={user.id}
                        onClick={() => setSelectedUserId(isSelected ? null : user.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#F0FDFA]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{user.name}</p>
                          <p className="text-xs text-slate-500">{user.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {ROLE_LABELS[user.role]}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {user.identifier}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {user.role === 'student'
                            ? cls?.name ?? '-'
                            : user.specialty ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {stats?.avg !== null && stats?.avg !== undefined ? stats.avg : '-'}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <span
                            className={
                              user.status === 'Aktif'
                                ? 'font-medium text-emerald-700'
                                : user.status === 'Cuti'
                                ? 'font-medium text-amber-700'
                                : 'text-slate-500'
                            }
                          >
                            {user.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inspector side panel */}
        {selectedUser && (
          <aside className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">{ROLE_LABELS[selectedUser.role]}</p>
                <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                  {selectedUser.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                aria-label="Tutup panel"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">NISN / NIP</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {selectedUser.identifier}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Email</dt>
                <dd className="truncate text-slate-900">{selectedUser.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Telepon</dt>
                <dd className="font-mono text-slate-900 tabular-nums">{selectedUser.phone}</dd>
              </div>
              {selectedUser.role === 'student' && (
                <>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Kelas</dt>
                    <dd className="text-slate-900">
                      {state.classes.find((c) => c.id === selectedUser.classId)?.name ?? '-'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Kehadiran</dt>
                    <dd className="font-mono text-slate-900 tabular-nums">
                      {getStudentStats(selectedUser.id).attPct !== null
                        ? `${getStudentStats(selectedUser.id).attPct}%`
                        : '-'}
                    </dd>
                  </div>
                </>
              )}
              {selectedUser.specialty && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Bidang</dt>
                  <dd className="text-slate-900">{selectedUser.specialty}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Login Terakhir</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {formatLastLogin(
                    authAccounts.find((a) => a.userId === selectedUser.id)?.lastLoginAt
                  )}
                </dd>
              </div>
            </dl>

            {role === 'admin' && (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Ubah Status Akademik
                  </label>
                  <select
                    value={selectedUser.status}
                    disabled={selectedUser.id === currentUserId}
                    onChange={(e) =>
                      handleUpdateStatus(
                        selectedUser.id,
                        e.target.value as UserProfile['status']
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Cuti">Cuti</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Reset Kata Sandi
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      value={resetPwDraft}
                      onChange={(e) => setResetPwDraft(e.target.value)}
                      placeholder="Sandi baru (min. 6)"
                      className="min-w-0 flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const pw = resetPwDraft.trim() || DEFAULT_DEMO_PASSWORD;
                        if (pw.length < 6) {
                          setNotice('Kata sandi baru minimal 6 karakter.');
                          window.setTimeout(() => setNotice(null), 3000);
                          return;
                        }
                        await onResetPassword(selectedUser.id, pw);
                        setResetPwDraft('');
                        setNotice(`Kata sandi ${selectedUser.name} berhasil direset.`);
                        window.setTimeout(() => setNotice(null), 3000);
                      }}
                      className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA]"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                {selectedUser.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedUser)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Pengguna
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddUser}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">Tambah Pengguna Baru</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Nama Lengkap</label>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Peran</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="student">Siswa</option>
                    <option value="teacher">Guru</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">NISN / NIP</label>
                  <input
                    required
                    type="text"
                    value={form.identifier}
                    onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              {form.role === 'student' ? (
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
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Bidang / Jabatan
                  </label>
                  <input
                    type="text"
                    placeholder="Misal: Kimia & Praktikum"
                    value={form.specialty}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Kata Sandi Awal</label>
                <input
                  required
                  type="text"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Nomor Telepon</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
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
                Simpan Pengguna
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Hapus akun pengguna?"
        description={`Data "${deleteTarget?.name ?? ''}" akan dihapus dari direktori LMS ini.`}
        confirmLabel="Hapus"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          onUpdateState((prev) => ({
            ...prev,
            users: prev.users.filter((u) => u.id !== deleteTarget.id),
          }));
          setSelectedUserId(null);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
