import React from 'react';
import { ArrowRight, BookOpen, Calendar, Layers } from 'lucide-react';
import type { LMSState, NavSection, Role } from '../types/lms';
import { formatDateID } from '../utils/storage';

interface OverviewViewProps {
  state: LMSState;
  role: Role;
  activeStudentId: string;
  onNavigate: (section: NavSection, context?: { subjectId?: string; assignmentId?: string }) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  role,
  activeStudentId,
  onNavigate,
}) => {
  const students = state.users.filter((u) => u.role === 'student' && u.status === 'Aktif');
  const teachers = state.users.filter((u) => u.role === 'teacher' && u.status === 'Aktif');
  const activeStudent = state.users.find((u) => u.id === activeStudentId);

  const totalLessons = state.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const gradedSubmissions = state.submissions.filter(
    (s) => s.status === 'Dinilai' && typeof s.finalScore === 'number'
  );
  const avgScore =
    gradedSubmissions.length > 0
      ? Math.round(
          gradedSubmissions.reduce((acc, s) => acc + (s.finalScore ?? 0), 0) /
            gradedSubmissions.length
        )
      : 0;

  const scopedSubjects =
    role === 'student' && activeStudent?.classId
      ? state.subjects.filter((s) => s.classId === activeStudent.classId)
      : role === 'teacher'
      ? state.subjects.filter((s) => s.teacherId === activeStudentId)
      : state.subjects;

  const scopedSubjectIds = new Set(scopedSubjects.map((s) => s.id));
  const scopedClassIds = new Set(scopedSubjects.map((s) => s.classId));
  const scopedModules = state.modules.filter((m) => scopedSubjectIds.has(m.subjectId));
  const scopedTotalLessons = scopedModules.reduce((acc, m) => acc + m.lessons.length, 0);
  const scopedAssignments = state.assignments.filter((a) => scopedSubjectIds.has(a.subjectId));
  const scopedAssignmentIds = new Set(scopedAssignments.map((a) => a.id));
  const scopedSubmissions = state.submissions.filter((s) =>
    scopedAssignmentIds.has(s.assignmentId)
  );
  const scopedGradedSubmissions = scopedSubmissions.filter(
    (s) => s.status === 'Dinilai' && typeof s.finalScore === 'number'
  );
  const scopedAvgScore =
    scopedGradedSubmissions.length > 0
      ? Math.round(
          scopedGradedSubmissions.reduce((acc, s) => acc + (s.finalScore ?? 0), 0) /
            scopedGradedSubmissions.length
        )
      : 0;
  const scopedPendingGradingCount = scopedSubmissions.filter(
    (s) => s.status === 'Menunggu'
  ).length;

  const studentClassSubjects = scopedSubjects;

  const studentSubmissions = state.submissions.filter((s) => s.studentId === activeStudentId);
  const studentGraded = studentSubmissions.filter(
    (s) => s.status === 'Dinilai' && typeof s.finalScore === 'number'
  );
  const studentAvg =
    studentGraded.length > 0
      ? Math.round(
          studentGraded.reduce((acc, s) => acc + (s.finalScore ?? 0), 0) / studentGraded.length
        )
      : 0;

  const studentCompletedLessons = scopedModules
    .flatMap((m) => m.lessons)
    .filter((l) => l.completedByStudentIds.includes(activeStudentId)).length;

  const studentTotalLessons = scopedTotalLessons;

  const attendanceToday = state.attendance.filter((a) => a.date === '2026-12-22');
  const hadirToday = attendanceToday.filter((a) => a.status === 'Hadir').length;
  const attendancePct =
    attendanceToday.length > 0 ? Math.round((hadirToday / attendanceToday.length) * 100) : 100;

  const kpis =
    role === 'student'
      ? [
          {
            label: 'Mata Pelajaran Aktif',
            value: String(studentClassSubjects.length),
            note: activeStudent?.classId
              ? state.classes.find((c) => c.id === activeStudent.classId)?.name ?? 'Kelas aktif'
              : 'Semua kelas',
          },
          {
            label: 'Materi Diselesaikan',
            value: `${studentCompletedLessons}/${studentTotalLessons}`,
            note: `${studentTotalLessons > 0 ? Math.round((studentCompletedLessons / studentTotalLessons) * 100) : 0}% progres belajar`,
          },
          {
            label: 'Tugas Terkumpul',
            value: String(studentSubmissions.length),
            note: `${studentGraded.length} sudah dinilai`,
          },
          {
            label: 'Rata-rata Nilai',
            value: studentGraded.length > 0 ? String(studentAvg) : '-',
            note: studentAvg >= state.institution.kkmDefault ? 'Di atas KKM' : `Target KKM ${state.institution.kkmDefault}`,
          },
        ]
      : role === 'teacher'
      ? [
          {
            label: 'Mata Pelajaran Diampu',
            value: String(scopedSubjects.length),
            note: `${scopedClassIds.size} rombongan belajar`,
          },
          {
            label: 'Modul & Aktivitas',
            value: `${scopedModules.length} / ${scopedTotalLessons}`,
            note: `${scopedModules.filter((m) => m.status === 'Terbit').length} modul terbit`,
          },
          {
            label: 'Perlu Dinilai',
            value: String(scopedPendingGradingCount),
            note: `${scopedGradedSubmissions.length} sudah selesai dinilai`,
          },
          {
            label: 'Rata-rata Nilai Mapel',
            value: scopedGradedSubmissions.length > 0 ? String(scopedAvgScore) : '-',
            note: `Kehadiran hari ini ${attendancePct}%`,
          },
        ]
      : [
          {
            label: 'Siswa Aktif',
            value: String(students.length),
            note: `${teachers.length} guru pengajar`,
          },
          {
            label: 'Kelas & Mapel',
            value: `${state.classes.length} / ${state.subjects.length}`,
            note: `Semester ${state.institution.semester} ${state.institution.academicYear}`,
          },
          {
            label: 'Modul Pembelajaran',
            value: String(state.modules.length),
            note: `${totalLessons} aktivitas belajar`,
          },
          {
            label: 'Kehadiran Harian',
            value: `${attendancePct}%`,
            note: `Rata-rata nilai ${avgScore > 0 ? avgScore : '-'}`,
          },
        ];

  const subjectProgress = scopedSubjects.map((subject) => {
    const cls = state.classes.find((c) => c.id === subject.classId);
    const classStudents = state.users.filter(
      (u) => u.role === 'student' && u.classId === subject.classId && u.status === 'Aktif'
    );
    const mods = state.modules.filter((m) => m.subjectId === subject.id);
    const lessons = mods.flatMap((m) => m.lessons);
    const possible = Math.max(1, lessons.length * Math.max(1, classStudents.length));
    const completed = lessons.reduce((sum, l) => sum + l.completedByStudentIds.length, 0);
    const pct =
      role === 'student'
        ? Math.round(
            (lessons.filter((l) => l.completedByStudentIds.includes(activeStudentId)).length /
              Math.max(1, lessons.length)) *
              100
          )
        : Math.min(100, Math.round((completed / possible) * 100));
    return {
      subject,
      className: cls?.name ?? '-',
      moduleCount: mods.length,
      lessonCount: lessons.length,
      pct,
    };
  });

  const upcomingAssignments = [...scopedAssignments]
    .filter((a) => a.status === 'Aktif')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  const pinnedAnnouncements = [...state.announcements]
    .filter((a) =>
      role === 'student' && a.targetClassId
        ? a.targetClassId === activeStudent?.classId
        : true
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header strip */}
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {state.institution.name} · {state.institution.curriculum} ·{' '}
            {state.institution.semester} {state.institution.academicYear}
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            {role === 'admin'
              ? 'Ringkasan Manajemen LMS'
              : role === 'teacher'
              ? 'Ruang Kerja Guru Pengajar'
              : `Selamat belajar, ${activeStudent?.name.split(' ')[0] ?? 'Siswa'}`}
          </h1>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => onNavigate('structure')}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:gap-2 sm:px-4 sm:text-sm transition-colors"
          >
            <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            Struktur LMS
          </button>
          <button
            type="button"
            onClick={() => onNavigate(role === 'student' ? 'assignments' : 'modules')}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-3 py-2 text-xs font-medium text-white hover:bg-[#115E59] sm:gap-2 sm:px-4 sm:text-sm transition-colors"
          >
            {role === 'student' ? 'Kerjakan Tugas' : 'Kelola Materi'}
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>
      </div>

      {/* 4-column flat KPI row with hairline dividers (2x2 on Android) */}
      <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="border-slate-200 p-3.5 sm:p-5 [&:nth-child(odd)]:border-r [&:nth-child(-n+2)]:border-b lg:border-b-0 lg:border-r lg:last:border-r-0"
          >
            <p className="text-[11px] font-medium text-slate-500 sm:text-xs">{kpi.label}</p>
            <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight text-slate-900 tabular-nums sm:mt-2 sm:text-2xl">
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-slate-500 sm:text-xs">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* Two-column body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Progress per subject */}
        <section className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">
                {role === 'student'
                  ? 'Progres Belajar Mata Pelajaran'
                  : 'Ketercapaian Modul per Mata Pelajaran'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Dihitung dari aktivitas belajar yang telah ditandai selesai
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="whitespace-nowrap shrink-0 text-xs font-medium text-[#0F766E] hover:underline"
            >
              Semua kelas
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {subjectProgress.map(({ subject, className, moduleCount, lessonCount, pct }) => (
              <button
                key={subject.id}
                type="button"
                onClick={() => onNavigate('modules', { subjectId: subject.id })}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50 active:bg-slate-100 sm:gap-4 sm:px-5 sm:py-4 transition-colors"
              >
                <div className="h-12 w-16 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100">
                  {subject.coverImage ? (
                    <img
                      src={subject.coverImage}
                      alt={subject.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <BookOpen className="h-4 w-4" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-900">{subject.name}</p>
                    <span className="shrink-0 font-mono text-xs font-medium text-slate-700 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {subject.code} · {className} · {moduleCount} modul · {lessonCount} aktivitas
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#0F766E] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Right column: upcoming assignments + announcements */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Tenggat Tugas Terdekat</h2>
              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className="whitespace-nowrap shrink-0 text-xs font-medium text-[#0F766E] hover:underline"
              >
                Buka tugas
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {upcomingAssignments.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-slate-500">
                  Tidak ada tugas aktif saat ini.
                </p>
              ) : (
                upcomingAssignments.map((assignment) => {
                  const sub = state.subjects.find((s) => s.id === assignment.subjectId);
                  const ownSub = state.submissions.find(
                    (s) => s.assignmentId === assignment.id && s.studentId === activeStudentId
                  );
                  const count = state.submissions.filter(
                    (s) => s.assignmentId === assignment.id
                  ).length;
                  return (
                    <button
                      key={assignment.id}
                      type="button"
                      onClick={() =>
                        onNavigate('assignments', { assignmentId: assignment.id })
                      }
                      className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {assignment.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {sub?.name ?? '-'} · Bobot {assignment.weightPercent}%
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="inline-flex items-center gap-1 font-mono text-xs text-slate-700 tabular-nums">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          {formatDateID(assignment.dueDate)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {role === 'student'
                            ? ownSub
                              ? ownSub.status
                              : 'Belum dikumpulkan'
                            : `${count} terkumpul`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Pengumuman Sekolah</h2>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="whitespace-nowrap shrink-0 text-xs font-medium text-[#0F766E] hover:underline"
              >
                Selengkapnya
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {pinnedAnnouncements.map((ann) => (
                <button
                  key={ann.id}
                  type="button"
                  onClick={() => onNavigate('announcements')}
                  className="block w-full px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
                >
                  <p className="text-xs text-slate-500">
                    {ann.pinned ? 'Disematkan · ' : ''}
                    {ann.category} · <span className="font-mono tabular-nums">{formatDateID(ann.createdAt)}</span>
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">{ann.title}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Concise LMS Hierarchy Summary Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Alur Arsitektur Pembelajaran
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Enam tingkatan terintegrasi dari struktur institusi hingga rapor hasil belajar siswa
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('structure')}
            className="whitespace-nowrap shrink-0 text-xs font-medium text-[#0F766E] hover:underline"
          >
            Kelola hierarki lengkap
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { step: '01', name: 'Institusi', meta: state.institution.academicYear },
            {
              step: '02',
              name: 'Kelas',
              meta:
                role === 'student'
                  ? activeStudent?.classId
                    ? state.classes.find((c) => c.id === activeStudent.classId)?.name ?? '1 rombel'
                    : '0 rombel'
                  : role === 'teacher'
                  ? `${scopedClassIds.size} rombel`
                  : `${state.classes.length} rombel`,
            },
            {
              step: '03',
              name: 'Mapel',
              meta: `${scopedSubjects.length} aktif`,
            },
            {
              step: '04',
              name: 'Modul',
              meta: `${scopedModules.length} bab`,
            },
            {
              step: '05',
              name: 'Aktivitas',
              meta: `${scopedTotalLessons} materi`,
            },
            {
              step: '06',
              name: 'Evaluasi',
              meta: `${scopedAssignments.length} tugas`,
            },
          ].map((node) => (
            <button
              key={node.step}
              type="button"
              onClick={() => onNavigate('structure')}
              className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-left hover:border-[#0F766E]/50 hover:bg-[#F0FDFA]/60 transition-colors"
            >
              <span className="font-mono text-xs text-slate-400 tabular-nums">{node.step}</span>
              <p className="mt-1 text-sm font-medium text-slate-900">{node.name}</p>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{node.meta}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
