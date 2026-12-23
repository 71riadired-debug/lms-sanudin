import React, { useEffect, useState } from 'react';
import { LogOut, X } from 'lucide-react';
import type { ClassRoom, Role, UserProfile } from '../types/lms';

interface ProfileModalProps {
  open: boolean;
  user: UserProfile;
  allUsers: UserProfile[];
  classes: ClassRoom[];
  onClose: () => void;
  onUpdateProfile: (updates: { name: string; phone: string }) => void;
  onChangePassword: (
    oldPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSwitchUser: (userId: string) => void;
  onLogout: () => void;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin Kurikulum',
  teacher: 'Guru Pengajar',
  student: 'Siswa',
};

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  user,
  allUsers,
  classes,
  onClose,
  onUpdateProfile,
  onChangePassword,
  onSwitchUser,
  onLogout,
}) => {
  const [tab, setTab] = useState<'profile' | 'password' | 'switch'>('profile');
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canSwitch = user.role !== 'student';

  useEffect(() => {
    setName(user.name);
    setPhone(user.phone);
    setMsg(null);
    if (user.role === 'student' && tab === 'switch') {
      setTab('profile');
    }
  }, [user.id, user.name, user.phone, user.role, open, tab]);

  if (!open) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdateProfile({ name: name.trim(), phone: phone.trim() || '-' });
    setMsg({ type: 'ok', text: 'Profil Anda berhasil diperbarui.' });
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (newPassword.length < 6) {
      setMsg({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg({ type: 'err', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    const res = await onChangePassword(oldPassword, newPassword);
    if (res.ok) {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg({ type: 'ok', text: 'Kata sandi berhasil diubah.' });
    } else {
      setMsg({ type: 'err', text: res.error ?? 'Gagal mengubah kata sandi.' });
    }
  };

  const quickUsers = allUsers.filter((u) => u.id !== user.id && u.status === 'Aktif');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
            <h3 className="mt-0.5 text-base font-semibold text-slate-900">{user.name}</h3>
            <p className="font-mono text-xs text-slate-500 tabular-nums">{user.identifier}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`mt-4 grid gap-1 rounded-md bg-slate-100 p-1 ${
            canSwitch ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setTab('profile');
              setMsg(null);
            }}
            className={`whitespace-nowrap shrink-0 rounded px-2 py-1.5 text-xs font-medium ${
              tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Profil
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('password');
              setMsg(null);
            }}
            className={`whitespace-nowrap shrink-0 rounded px-2 py-1.5 text-xs font-medium ${
              tab === 'password' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Kata Sandi
          </button>
          {canSwitch && (
            <button
              type="button"
              onClick={() => {
                setTab('switch');
                setMsg(null);
              }}
              className={`whitespace-nowrap shrink-0 rounded px-2 py-1.5 text-xs font-medium ${
                tab === 'switch' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Ganti Akun
            </button>
          )}
        </div>

        {msg && (
          <div
            className={`mt-4 rounded-md border px-3 py-2 text-xs ${
              msg.type === 'ok'
                ? 'border-[#0F766E]/30 bg-[#F0FDFA] text-[#0F766E]'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {msg.text}
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Nama Lengkap</label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Email</label>
              <input
                disabled
                type="email"
                value={user.email}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Nomor Telepon</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar Akun
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Profil
              </button>
            </div>
          </form>
        )}

        {tab === 'password' && (
          <form onSubmit={handleSavePassword} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Kata Sandi Saat Ini
              </label>
              <input
                required
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Kata Sandi Baru
              </label>
              <input
                required
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                required
                type="password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end pt-3">
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
              >
                Perbarui Kata Sandi
              </button>
            </div>
          </form>
        )}

        {canSwitch && tab === 'switch' && (
          <div className="mt-4 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
            {quickUsers.map((u) => {
              const cls = u.classId ? classes.find((c) => c.id === u.classId)?.name : undefined;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    onSwitchUser(u.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-900">{u.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {ROLE_LABELS[u.role]}
                      {cls ? ` · ${cls}` : u.specialty ? ` · ${u.specialty}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-[#0F766E]">Beralih</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
