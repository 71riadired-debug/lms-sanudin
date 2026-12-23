import React, { useRef, useState } from 'react';
import { Eye, EyeOff, GraduationCap, ImagePlus, LogIn, Pencil, Trash2, Upload, UserPlus, X } from 'lucide-react';
import type { ClassRoom, InstitutionInfo, Role, UserProfile } from '../types/lms';
import { COVER_IMAGES } from '../data/seed';
import { DEFAULT_DEMO_PASSWORD } from '../utils/auth';
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_IMAGE_MIME,
  MAX_IMAGE_SIZE_BYTES,
  isSafeImageSrc,
  readImageAsDataUrl,
} from '../utils/image';

interface AuthViewProps {
  institution: InstitutionInfo;
  users: UserProfile[];
  classes: ClassRoom[];
  onUpdateLogo: (logo: string | undefined) => void;
  onLogin: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onQuickLogin: (userId: string) => void;
  onRegister: (payload: {
    name: string;
    identifier: string;
    email: string;
    password: string;
    role: 'student' | 'teacher';
    classId?: string;
    specialty?: string;
    phone: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const ROLE_TEXT: Record<Role, string> = {
  admin: 'Admin Kurikulum',
  teacher: 'Guru Pengajar',
  student: 'Siswa',
};

export const AuthView: React.FC<AuthViewProps> = ({
  institution,
  users,
  classes,
  onUpdateLogo,
  onLogin,
  onQuickLogin,
  onRegister,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showLogoModal, setShowLogoModal] = useState(false);
  const [logoDraft, setLogoDraft] = useState('');
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const hasValidLogo = isSafeImageSrc(institution.logo);

  const openLogoModal = () => {
    setLogoDraft(institution.logo ?? '');
    setLogoError(null);
    setShowLogoModal(true);
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setLogoError('Format tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setLogoError('Ukuran logo maksimal 1 MB. Gunakan URL gambar untuk ukuran lebih besar.');
      return;
    }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      if (!isSafeImageSrc(dataUrl)) {
        setLogoError('File gambar logo tidak valid.');
        return;
      }
      setLogoDraft(dataUrl);
    } catch {
      setLogoError('Gagal membaca file gambar logo.');
    }
  };

  const handleSaveLogo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = logoDraft.trim();
    if (trimmed && !isSafeImageSrc(trimmed)) {
      setLogoError('URL logo harus diawali https:// atau http://.');
      return;
    }
    onUpdateLogo(trimmed || undefined);
    setShowLogoModal(false);
  };

  const [regForm, setRegForm] = useState({
    name: '',
    identifier: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student' as 'student' | 'teacher',
    classId: classes[0]?.id ?? '',
    specialty: '',
    phone: '',
  });

  const demoAccounts = [
    users.find((u) => u.id === 'usr-admin-1'),
    users.find((u) => u.id === 'usr-tchr-1'),
    users.find((u) => u.id === 'usr-tchr-2'),
    users.find((u) => u.id === 'usr-stu-1'),
    users.find((u) => u.id === 'usr-stu-9'),
  ].filter((u): u is UserProfile => !!u);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await onLogin(identifier, password);
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Gagal masuk ke akun.');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regForm.password.length < 6) {
      setError('Kata sandi minimal terdiri dari 6 karakter.');
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    const res = await onRegister({
      name: regForm.name,
      identifier: regForm.identifier,
      email: regForm.email,
      password: regForm.password,
      role: regForm.role,
      classId: regForm.role === 'student' ? regForm.classId : undefined,
      specialty: regForm.role === 'teacher' ? regForm.specialty : undefined,
      phone: regForm.phone,
    });
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Pendaftaran akun gagal.');
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] lg:grid lg:grid-cols-12">
      {/* Left Editorial Brand Panel */}
      <div className="relative hidden overflow-hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <img
          src={COVER_IMAGES.bahasa}
          alt="Ruang belajar akademik"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/65 to-slate-900/45" />
        <div className="relative z-10 p-10">
          <p className="text-xl font-bold tracking-tight text-white">RuangAjar</p>
          <p className="mt-1 text-xs text-slate-200">
            {institution.name} · {institution.academicYear}
          </p>
        </div>
        <div className="relative z-10 p-10">
          <h1
            className="max-w-md text-3xl font-semibold leading-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Satu ruang terpadu untuk kurikulum, kelas, tugas, dan capaian siswa.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">
            Masuk menggunakan akun masing-masing untuk mengakses data kelas, modul
            pembelajaran, rubrik penilaian, presensi, dan rekap rapor sesuai peran.
          </p>
          <p className="mt-6 text-xs text-slate-300">
            {institution.curriculum} · Semester {institution.semester} · KKM{' '}
            <span className="font-mono tabular-nums">{institution.kkmDefault}</span>
          </p>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-col items-center justify-center px-4 py-8 sm:px-8 sm:py-10 lg:col-span-7">
        <div className="w-full max-w-md">
          {/* School Logo Header Above Login (Desktop & Mobile) */}
          <div className="mb-5 flex flex-col items-center text-center">
            <div className="relative group">
              {hasValidLogo ? (
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm sm:h-24 sm:w-24">
                  <img
                    src={institution.logo}
                    alt={`Logo ${institution.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-[#F0FDFA] text-[#0F766E] shadow-sm sm:h-20 sm:w-20">
                  <GraduationCap className="h-8 w-8 sm:h-9 sm:w-9" />
                </div>
              )}
              <button
                type="button"
                onClick={openLogoModal}
                aria-label={hasValidLogo ? 'Edit logo sekolah' : 'Tambah logo sekolah'}
                title={hasValidLogo ? 'Edit logo sekolah' : 'Tambah logo sekolah'}
                className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0F766E] shadow-sm hover:bg-[#F0FDFA] transition-colors"
              >
                {hasValidLogo ? (
                  <Pencil className="h-3.5 w-3.5" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <p className="mt-3 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              {institution.name}
            </p>
            <p className="text-xs text-slate-500">
              RuangAjar LMS · {institution.academicYear}
            </p>
            <button
              type="button"
              onClick={openLogoModal}
              className="mt-2 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
            >
              {hasValidLogo ? (
                <>
                  <Pencil className="h-3 w-3" />
                  Edit Logo Sekolah
                </>
              ) : (
                <>
                  <ImagePlus className="h-3 w-3" />
                  Tambah Logo Sekolah
                </>
              )}
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  {mode === 'login' ? 'Masuk ke Akun LMS' : 'Daftar Akun Baru'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === 'login'
                    ? 'Gunakan email sekolah atau NISN/NIP terdaftar.'
                    : 'Buat akun siswa atau guru baru untuk langsung bergabung.'}
                </p>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`whitespace-nowrap shrink-0 rounded px-3 py-2 text-xs font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`whitespace-nowrap shrink-0 rounded px-3 py-2 text-xs font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-id"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Email atau NISN / NIP
                  </label>
                  <input
                    id="login-id"
                    required
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="contoh: alya.rahmadani@siswa.sman3nusantara.sch.id"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="login-pw"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="login-pw"
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full rounded-md border border-slate-200 bg-white py-2 pl-3 pr-10 text-sm text-slate-900 placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Tampilkan kata sandi"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Memeriksa...' : 'Masuk'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nama Lengkap
                  </label>
                  <input
                    required
                    type="text"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    placeholder="Nama lengkap sesuai data sekolah"
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Peran</label>
                    <select
                      value={regForm.role}
                      onChange={(e) =>
                        setRegForm({
                          ...regForm,
                          role: e.target.value as 'student' | 'teacher',
                        })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="student">Siswa</option>
                      <option value="teacher">Guru</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {regForm.role === 'student' ? 'NISN' : 'NIP'}
                    </label>
                    <input
                      required
                      type="text"
                      value={regForm.identifier}
                      onChange={(e) =>
                        setRegForm({ ...regForm, identifier: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                </div>
                {regForm.role === 'student' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Kelas (Rombel)
                    </label>
                    <select
                      value={regForm.classId}
                      onChange={(e) => setRegForm({ ...regForm, classId: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.track}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Bidang Pengajaran
                    </label>
                    <input
                      type="text"
                      placeholder="Misal: Kimia & Praktikum"
                      value={regForm.specialty}
                      onChange={(e) =>
                        setRegForm({ ...regForm, specialty: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email</label>
                  <input
                    required
                    type="email"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="nama@sman3nusantara.sch.id"
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Kata Sandi
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={regForm.password}
                      onChange={(e) =>
                        setRegForm({ ...regForm, password: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Ulangi Sandi
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={regForm.confirmPassword}
                      onChange={(e) =>
                        setRegForm({ ...regForm, confirmPassword: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors"
                >
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'Mendaftarkan...' : 'Buat Akun & Masuk'}
                </button>
              </form>
            )}
          </div>

          {/* Quick Demo Switcher */}
          {mode === 'login' && demoAccounts.length > 0 && (
            <div className="mt-6 rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <p className="text-xs font-semibold text-slate-900">Masuk Cepat Akun Contoh</p>
                <p className="font-mono text-[11px] text-slate-500">
                  Sandi: {DEFAULT_DEMO_PASSWORD}
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {demoAccounts.map((acc) => {
                  const cls = acc.classId
                    ? classes.find((c) => c.id === acc.classId)?.name
                    : undefined;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onQuickLogin(acc.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900">
                          {acc.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {ROLE_TEXT[acc.role]}
                          {cls ? ` · ${cls}` : acc.specialty ? ` · ${acc.specialty}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#0F766E]">
                        Masuk
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit School Logo Modal */}
      {showLogoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logo-modal-title"
        >
          <form
            onSubmit={handleSaveLogo}
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="logo-modal-title" className="text-base font-semibold text-slate-900">
                  {hasValidLogo ? 'Edit Logo Sekolah' : 'Tambah Logo Sekolah'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tampil di atas halaman masuk, bilah navigasi, dan cetak rapor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLogoModal(false)}
                aria-label="Tutup"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-600">Pratinjau Logo</label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept={ALLOWED_IMAGE_ACCEPT}
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
                  >
                    <Upload className="h-3 w-3" />
                    {logoDraft ? 'Ganti File' : 'Unggah File'}
                  </button>
                  {logoDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDraft('');
                        setLogoError(null);
                      }}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              {isSafeImageSrc(logoDraft) ? (
                <div className="flex h-32 w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 p-3">
                  <img
                    src={logoDraft}
                    alt="Pratinjau logo sekolah"
                    referrerPolicy="no-referrer"
                    className="h-full max-w-full object-contain"
                  />
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => logoInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      logoInputRef.current?.click();
                    }
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-3 py-6 text-center text-xs text-slate-500 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/40 transition-colors"
                >
                  <ImagePlus className="h-5 w-5 text-[#0F766E]" />
                  <span>Klik untuk unggah logo (PNG/JPG/WEBP, maks. 1 MB)</span>
                </div>
              )}

              {!logoDraft.startsWith('data:') && (
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Atau URL Gambar Logo
                  </label>
                  <input
                    type="text"
                    value={logoDraft}
                    onChange={(e) => {
                      setLogoDraft(e.target.value);
                      setLogoError(null);
                    }}
                    placeholder="https://contoh.sch.id/logo.png"
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              )}

              {logoError && (
                <p className="text-[11px] text-red-700">{logoError}</p>
              )}

              <p className="text-[11px] leading-relaxed text-slate-500">
                File unggahan disimpan di perangkat ini. Gunakan URL <span className="font-mono">https://</span> jika ingin logo ikut tersinkron ke Google Sheets.
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogoModal(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
              >
                Simpan Logo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
