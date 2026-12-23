/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Database,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { INITIAL_LMS_STATE } from './data/seed';
import type { AuthAccount, LMSState, NavSection, Role, UserProfile, UserSession } from './types/lms';
import { clearLMSState, generateId, loadLMSState, saveLMSState } from './utils/storage';
import { isSafeImageSrc } from './utils/image';
import {
  DEFAULT_DEMO_PASSWORD,
  clearAuthAccounts,
  clearSession,
  createAuthAccount,
  ensureSeededAccounts,
  loadAuthAccounts,
  loadSession,
  saveAuthAccounts,
  saveSession,
  verifyPassword,
} from './utils/auth';
import { AuthView } from './components/AuthView';
import { ProfileModal } from './components/ProfileModal';
import { OverviewView } from './components/OverviewView';
import { StructureView } from './components/StructureView';
import { ClassesView } from './components/ClassesView';
import { ModulesView } from './components/ModulesView';
import { AssignmentsView } from './components/AssignmentsView';
import { UsersView } from './components/UsersView';
import { AttendanceView } from './components/AttendanceView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { SheetsIntegrationView } from './components/SheetsIntegrationView';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'structure', label: 'Struktur LMS', icon: Layers },
  { id: 'classes', label: 'Kelas & Mapel', icon: GraduationCap },
  { id: 'modules', label: 'Materi & Modul', icon: BookOpen },
  { id: 'assignments', label: 'Tugas & Nilai', icon: ClipboardList },
  { id: 'users', label: 'Siswa & Guru', icon: Users },
  { id: 'attendance', label: 'Presensi & Rapor', icon: CalendarCheck },
  { id: 'announcements', label: 'Pengumuman', icon: Bell },
  { id: 'sheets', label: 'Database Sheets', icon: Database },
];

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin Kurikulum',
  teacher: 'Guru Pengajar',
  student: 'Siswa',
};

export default function App() {
  const [lmsState, setLmsState] = useState<LMSState>(() => loadLMSState(INITIAL_LMS_STATE));
  const [authAccounts, setAuthAccounts] = useState<AuthAccount[]>(() => loadAuthAccounts());
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<UserSession | null>(() => loadSession());

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [navContext, setNavContext] = useState<{
    subjectId?: string;
    assignmentId?: string;
  }>({});

  // Persist LMS data
  useEffect(() => {
    saveLMSState(lmsState);
  }, [lmsState]);

  // Seed default hashed credentials for every user lacking an AuthAccount
  useEffect(() => {
    let active = true;
    ensureSeededAccounts(lmsState.users, loadAuthAccounts()).then((merged) => {
      if (!active) return;
      setAuthAccounts(merged);
      setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, [lmsState.users]);

  const currentUser = session
    ? lmsState.users.find((u) => u.id === session.userId) ?? null
    : null;

  const commitSession = (userId: string) => {
    const now = new Date().toISOString();
    const nextSession: UserSession = { userId, loggedInAt: now };
    saveSession(nextSession);
    setSession(nextSession);
    setAuthAccounts((prev) => {
      const updated = prev.map((a) =>
        a.userId === userId ? { ...a, lastLoginAt: now } : a
      );
      saveAuthAccounts(updated);
      return updated;
    });
    setActiveSection('overview');
    setNavContext({});
  };

  const handleLogin = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const query = identifier.trim().toLowerCase();
    const user = lmsState.users.find(
      (u) =>
        u.email.toLowerCase() === query ||
        u.identifier.toLowerCase() === query
    );
    if (!user) {
      return { ok: false, error: 'Email atau NISN/NIP tidak ditemukan.' };
    }
    if (user.status !== 'Aktif') {
      return {
        ok: false,
        error: `Akun ini berstatus "${user.status}" dan tidak dapat masuk saat ini.`,
      };
    }
    const account = authAccounts.find((a) => a.userId === user.id);
    if (!account) {
      return { ok: false, error: 'Kredensial akun belum tersedia.' };
    }
    const valid = await verifyPassword(account, password);
    if (!valid) {
      return { ok: false, error: 'Kata sandi yang Anda masukkan salah.' };
    }
    commitSession(user.id);
    return { ok: true };
  };

  const handleQuickLogin = (userId: string) => {
    const user = lmsState.users.find((u) => u.id === userId && u.status === 'Aktif');
    if (!user) return;
    commitSession(user.id);
  };

  const handleRegister = async (payload: {
    name: string;
    identifier: string;
    email: string;
    password: string;
    role: 'student' | 'teacher';
    classId?: string;
    specialty?: string;
    phone: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const emailNorm = payload.email.trim().toLowerCase();
    const idNorm = payload.identifier.trim().toLowerCase();
    const duplicate = lmsState.users.find(
      (u) =>
        u.email.toLowerCase() === emailNorm ||
        u.identifier.toLowerCase() === idNorm
    );
    if (duplicate) {
      return { ok: false, error: 'Email atau NISN/NIP tersebut sudah terdaftar.' };
    }
    const newUser: UserProfile = {
      id: generateId(payload.role === 'student' ? 'usr-stu' : 'usr-tchr'),
      name: payload.name.trim(),
      identifier: payload.identifier.trim(),
      email: emailNorm,
      role: payload.role,
      classId: payload.role === 'student' ? payload.classId : undefined,
      specialty:
        payload.role === 'teacher'
          ? payload.specialty?.trim() || 'Pengajar'
          : undefined,
      status: 'Aktif',
      phone: payload.phone.trim() || '-',
    };
    const newAuth = await createAuthAccount(newUser.id, newUser.email, payload.password);
    newAuth.lastLoginAt = new Date().toISOString();

    setLmsState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
    }));
    setAuthAccounts((prev) => {
      const next = [...prev, newAuth];
      saveAuthAccounts(next);
      return next;
    });
    const nextSession: UserSession = {
      userId: newUser.id,
      loggedInAt: newAuth.lastLoginAt,
    };
    saveSession(nextSession);
    setSession(nextSession);
    setActiveSection('overview');
    return { ok: true };
  };

  const handleLogout = () => {
    clearSession();
    setSession(null);
    setProfileOpen(false);
    setMobileMenuOpen(false);
  };

  const handleUpdateState = (updater: (prev: LMSState) => LMSState) => {
    setLmsState((prev) => updater(prev));
  };

  const handleResetState = () => {
    clearLMSState();
    clearAuthAccounts();
    clearSession();
    setLmsState(INITIAL_LMS_STATE);
    setSession(null);
    setAuthAccounts([]);
  };

  const handleCreateAuthAccount = async (
    userId: string,
    email: string,
    plainPassword: string
  ) => {
    const acc = await createAuthAccount(
      userId,
      email,
      plainPassword.trim() || DEFAULT_DEMO_PASSWORD
    );
    setAuthAccounts((prev) => {
      const next = [...prev.filter((a) => a.userId !== userId), acc];
      saveAuthAccounts(next);
      return next;
    });
  };

  const handleResetUserPassword = async (userId: string, newPassword: string) => {
    const user = lmsState.users.find((u) => u.id === userId);
    if (!user) return;
    await handleCreateAuthAccount(userId, user.email, newPassword);
  };

  const handleChangeOwnPassword = async (
    oldPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Sesi tidak ditemukan.' };
    const account = authAccounts.find((a) => a.userId === currentUser.id);
    if (!account) return { ok: false, error: 'Kredensial tidak ditemukan.' };
    const valid = await verifyPassword(account, oldPassword);
    if (!valid) return { ok: false, error: 'Kata sandi saat ini tidak sesuai.' };
    const updated = await createAuthAccount(currentUser.id, currentUser.email, newPassword);
    updated.lastLoginAt = account.lastLoginAt;
    setAuthAccounts((prev) => {
      const next = prev.map((a) => (a.userId === currentUser.id ? updated : a));
      saveAuthAccounts(next);
      return next;
    });
    return { ok: true };
  };

  const handleNavigate = (
    section: NavSection,
    context?: { subjectId?: string; assignmentId?: string }
  ) => {
    if (section === 'sheets' && currentUser?.role !== 'admin') return;
    if (section === 'users' && currentUser?.role === 'student') return;
    setNavContext(context ?? {});
    setActiveSection(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleUpdateSchoolLogo = (logo: string | undefined) => {
    setLmsState((prev) => ({
      ...prev,
      institution: { ...prev.institution, logo },
    }));
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FA]">
        <p className="text-sm text-slate-500">Memuat RuangAjar LMS...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthView
        institution={lmsState.institution}
        users={lmsState.users}
        classes={lmsState.classes}
        onUpdateLogo={handleUpdateSchoolLogo}
        onLogin={handleLogin}
        onQuickLogin={handleQuickLogin}
        onRegister={handleRegister}
      />
    );
  }

  const role: Role = currentUser.role;
  const activeUserId = currentUser.id;
  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Ringkasan';
  const currentUserClass = currentUser.classId
    ? lmsState.classes.find((c) => c.id === currentUser.classId)?.name
    : undefined;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="pt-safe flex min-h-14 items-center justify-between border-b border-slate-200 px-5 lg:min-h-16">
        <button
          type="button"
          onClick={() => handleNavigate('overview')}
          className="flex min-w-0 items-center gap-2.5 text-left text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          {isSafeImageSrc(lmsState.institution.logo) && (
            <img
              src={lmsState.institution.logo}
              alt={`Logo ${lmsState.institution.name}`}
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded border border-slate-200 bg-white object-contain p-0.5"
            />
          )}
          <span className="truncate">RuangAjar</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup menu"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Menu utama LMS">
        {NAV_ITEMS.filter((item) => {
          if (item.id === 'sheets') return role === 'admin';
          if (item.id === 'users') return role !== 'student';
          return true;
        }).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                active
                  ? 'bg-[#F0FDFA] text-[#0F766E]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? 'text-[#0F766E]' : 'text-slate-400'}`}
              />
              <span className="truncate whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active authenticated account */}
      <div className="pb-safe border-t border-slate-200 p-4 lg:pb-4">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="block w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left hover:border-[#0F766E]/40 hover:bg-[#F0FDFA]/50 transition-colors"
        >
          <p className="truncate text-sm font-medium text-slate-900">{currentUser.name}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {ROLE_LABELS[role]}
            {currentUserClass ? ` · ${currentUserClass}` : ''}
          </p>
        </button>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Akun
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0F172A] lg:flex print:block print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-slate-200 lg:bg-white print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="pt-safe sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3.5 backdrop-blur sm:min-h-16 sm:gap-4 sm:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 active:bg-slate-200 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2">
              <span className="truncate text-[11px] font-medium leading-tight text-slate-500 sm:text-sm sm:font-normal sm:leading-normal">
                {lmsState.institution.name}
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate text-sm font-semibold leading-tight text-slate-900 sm:leading-normal">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 sm:px-3.5 sm:py-2 transition-colors"
          >
            {ROLE_LABELS[role]}
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-3.5 py-5 pb-24 sm:px-8 sm:py-8 lg:pb-8 print:max-w-none print:p-0">
          {activeSection === 'overview' && (
            <OverviewView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'structure' && (
            <StructureView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              onUpdateState={handleUpdateState}
              onResetState={handleResetState}
              onImportState={(next) => setLmsState(next)}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'classes' && (
            <ClassesView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              onUpdateState={handleUpdateState}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'modules' && (
            <ModulesView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              initialSubjectId={navContext.subjectId}
              onUpdateState={handleUpdateState}
            />
          )}
          {activeSection === 'assignments' && (
            <AssignmentsView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              initialSubjectId={navContext.subjectId}
              initialAssignmentId={navContext.assignmentId}
              onUpdateState={handleUpdateState}
            />
          )}
          {activeSection === 'users' && role !== 'student' && (
            <UsersView
              state={lmsState}
              role={role}
              currentUserId={currentUser.id}
              authAccounts={authAccounts}
              onCreateAuthAccount={handleCreateAuthAccount}
              onResetPassword={handleResetUserPassword}
              onUpdateState={handleUpdateState}
            />
          )}
          {activeSection === 'attendance' && (
            <AttendanceView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              onUpdateState={handleUpdateState}
            />
          )}
          {activeSection === 'announcements' && (
            <AnnouncementsView
              state={lmsState}
              role={role}
              activeStudentId={activeUserId}
              onUpdateState={handleUpdateState}
            />
          )}
          {activeSection === 'sheets' && role === 'admin' && (
            <SheetsIntegrationView
              state={lmsState}
              role={role}
              onReplaceState={(next) => setLmsState(next)}
            />
          )}
        </main>
      </div>

      {/* Android / Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi cepat bawah"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden print:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {(
            [
              { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
              { id: 'classes', label: 'Kelas', icon: GraduationCap },
              { id: 'modules', label: 'Modul', icon: BookOpen },
              { id: 'assignments', label: 'Tugas', icon: ClipboardList },
            ] as { id: NavSection; label: string; icon: React.FC<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id && !mobileMenuOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 text-[11px] font-medium transition-colors active:bg-slate-50 ${
                  active ? 'text-[#0F766E]' : 'text-slate-500'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 h-0.5 w-8 rounded-b-full bg-[#0F766E]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {(() => {
            const menuActive =
              mobileMenuOpen ||
              !['overview', 'classes', 'modules', 'assignments'].includes(activeSection);
            return (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`relative flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 text-[11px] font-medium transition-colors active:bg-slate-50 ${
                  menuActive ? 'text-[#0F766E]' : 'text-slate-500'
                }`}
              >
                {menuActive && (
                  <span
                    className="absolute top-0 h-0.5 w-8 rounded-b-full bg-[#0F766E]"
                    aria-hidden="true"
                  />
                )}
                <Menu className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">Menu</span>
              </button>
            );
          })()}
        </div>
      </nav>

      <ProfileModal
        open={profileOpen}
        user={currentUser}
        allUsers={lmsState.users}
        classes={lmsState.classes}
        onClose={() => setProfileOpen(false)}
        onUpdateProfile={(updates) => {
          setLmsState((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === currentUser.id ? { ...u, ...updates } : u
            ),
          }));
        }}
        onChangePassword={handleChangeOwnPassword}
        onSwitchUser={handleQuickLogin}
        onLogout={handleLogout}
      />
    </div>
  );
}
