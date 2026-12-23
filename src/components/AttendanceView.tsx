import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react';
import type { AttendanceStatus, LMSState, Role } from '../types/lms';
import {
  calcPredicate,
  downloadCSV,
  formatDateID,
  generateId,
} from '../utils/storage';
import { isSafeImageSrc } from '../utils/image';

interface AttendanceViewProps {
  state: LMSState;
  role: Role;
  activeStudentId: string;
  onUpdateState: (updater: (prev: LMSState) => LMSState) => void;
}

const STATUS_OPTIONS: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpha'];

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  state,
  role,
  activeStudentId,
  onUpdateState,
}) => {
  const canEdit = role === 'admin' || role === 'teacher';
  const [tab, setTab] = useState<'attendance' | 'report'>('attendance');
  const [selectedClassId, setSelectedClassId] = useState<string>(state.classes[0]?.id ?? '');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);

  const activeStudent = state.users.find((u) => u.id === activeStudentId);
  const effectiveClassId =
    role === 'student' ? activeStudent?.classId ?? selectedClassId : selectedClassId;
  const activeClass = state.classes.find((c) => c.id === effectiveClassId);
  const homeroomTeacher =
    role !== 'student' && activeClass
      ? state.users.find((u) => u.id === activeClass.homeroomTeacherId)
      : undefined;

  const classStudents = useMemo(() => {
    if (role === 'student') {
      return state.users.filter((u) => u.id === activeStudentId);
    }
    return state.users.filter(
      (u) => u.role === 'student' && u.classId === selectedClassId
    );
  }, [state.users, selectedClassId, role, activeStudentId]);

  const classSubjects = useMemo(() => {
    return state.subjects.filter((s) => s.classId === effectiveClassId);
  }, [state.subjects, effectiveClassId]);

  const getStatus = (studentId: string): AttendanceStatus | undefined => {
    return state.attendance.find(
      (a) => a.date === selectedDate && a.studentId === studentId
    )?.status;
  };

  const setStatus = (studentId: string, status: AttendanceStatus) => {
    if (!canEdit) return;
    onUpdateState((prev) => {
      const existing = prev.attendance.find(
        (a) => a.date === selectedDate && a.studentId === studentId
      );
      if (existing) {
        return {
          ...prev,
          attendance: prev.attendance.map((a) =>
            a.id === existing.id ? { ...a, status } : a
          ),
        };
      }
      return {
        ...prev,
        attendance: [
          ...prev.attendance,
          {
            id: generateId('att'),
            date: selectedDate,
            classId: selectedClassId,
            studentId,
            status,
          },
        ],
      };
    });
  };

  const getScoreForSubject = (studentId: string, subjectId: string): number | null => {
    const asgIds = state.assignments
      .filter((a) => a.subjectId === subjectId)
      .map((a) => a.id);
    const graded = state.submissions.filter(
      (s) =>
        s.studentId === studentId &&
        asgIds.includes(s.assignmentId) &&
        s.status === 'Dinilai' &&
        typeof s.finalScore === 'number'
    );
    if (graded.length === 0) return null;
    return Math.round(
      graded.reduce((sum, s) => sum + (s.finalScore ?? 0), 0) / graded.length
    );
  };

  const getAttendanceTotals = (studentId: string) => {
    const records = state.attendance.filter((a) => a.studentId === studentId);
    return STATUS_OPTIONS.reduce(
      (acc, st) => {
        acc[st] = records.filter((r) => r.status === st).length;
        return acc;
      },
      { Hadir: 0, Izin: 0, Sakit: 0, Alpha: 0 } as Record<AttendanceStatus, number>
    );
  };

  const summaryCounts = STATUS_OPTIONS.map((st) => ({
    status: st,
    count: classStudents.filter((s) => getStatus(s.id) === st).length,
  }));

  const studentReportRows = useMemo(() => {
    return classStudents.map((stu) => {
      const scores = classSubjects.map((sub) => ({
        subject: sub,
        score: getScoreForSubject(stu.id, sub.id),
      }));
      const valid = scores
        .map((item) => item.score)
        .filter((v): v is number => v !== null);
      const avg =
        valid.length > 0
          ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)
          : null;
      const predicate = avg !== null ? calcPredicate(avg) : null;
      return { student: stu, scores, avg, predicate };
    });
  }, [classStudents, classSubjects, state.assignments, state.submissions]);

  const classGradeStats = useMemo(() => {
    const gradedAvgs = studentReportRows
      .map((r) => r.avg)
      .filter((v): v is number => v !== null);
    const classAvg =
      gradedAvgs.length > 0
        ? Math.round(gradedAvgs.reduce((a, b) => a + b, 0) / gradedAvgs.length)
        : null;
    const highest = gradedAvgs.length > 0 ? Math.max(...gradedAvgs) : null;
    const passing = gradedAvgs.filter((v) => v >= state.institution.kkmDefault).length;
    const passRate =
      gradedAvgs.length > 0 ? Math.round((passing / gradedAvgs.length) * 100) : null;
    return {
      totalStudents: classStudents.length,
      classAvg,
      highest,
      passRate,
      passing,
      gradedCount: gradedAvgs.length,
    };
  }, [studentReportRows, classStudents.length, state.institution.kkmDefault]);

  const focusedReportStudent =
    role === 'student'
      ? studentReportRows[0] ?? null
      : reportStudentId
      ? studentReportRows.find((r) => r.student.id === reportStudentId) ?? null
      : null;

  const handleExportReportCSV = () => {
    const headers = [
      'NISN',
      'Nama Siswa',
      ...classSubjects.map((s) => `${s.code} (${s.name})`),
      'Rata-rata',
      'Predikat',
      'Status KKM',
    ];
    const rows = studentReportRows.map((row) => {
      const status =
        row.avg === null
          ? 'Belum Ada Nilai'
          : row.avg >= state.institution.kkmDefault
          ? 'Tuntas'
          : 'Remedial';
      return [
        row.student.identifier,
        row.student.name,
        ...row.scores.map((sc) => (sc.score === null ? '-' : String(sc.score))),
        row.avg !== null ? String(row.avg) : '-',
        row.predicate ? row.predicate.label : '-',
        status,
      ];
    });
    const clsName = activeClass?.name ?? 'kelas';
    downloadCSV(
      [headers, ...rows],
      `laporan-nilai-${clsName.replace(/\s+/g, '-').toLowerCase()}.csv`
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const todayDisplay = formatDateID(new Date().toISOString().slice(0, 10));

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Screen Header */}
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Presensi & Laporan Hasil Nilai
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Pencatatan kehadiran harian, rekapitulasi capaian KKM, serta laporan nilai siap cetak.
          </p>
        </div>
        {tab === 'report' && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={handleExportReportCSV}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59] transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              {focusedReportStudent ? 'Cetak Rapor' : 'Cetak Laporan'}
            </button>
          </div>
        )}
      </div>

      {/* Tabs & controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="grid grid-cols-2 items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:flex">
          <button
            type="button"
            onClick={() => {
              setTab('attendance');
              setReportStudentId(null);
            }}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:px-3.5 ${
              tab === 'attendance'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Presensi Harian
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:px-3.5 ${
              tab === 'report'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Laporan & Cetak
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role !== 'student' && (
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setReportStudentId(null);
              }}
              aria-label="Pilih kelas"
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              {state.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {tab === 'attendance' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Pilih tanggal presensi"
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 tabular-nums"
            />
          )}
        </div>
      </div>

      {tab === 'attendance' ? (
        <div className="space-y-4">
          {/* Summary row */}
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-4">
            {summaryCounts.map((item) => (
              <div
                key={item.status}
                className="border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 [&:nth-child(odd)]:border-r [&:nth-child(-n+2)]:border-b sm:border-b-0 sm:border-r sm:last:border-r-0"
              >
                <p className="text-xs text-slate-500">{item.status}</p>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {item.count}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {/* Android / Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {classStudents.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  Belum ada siswa di kelas ini.
                </p>
              ) : (
                classStudents.map((stu) => {
                  const current = getStatus(stu.id);
                  return (
                    <div key={stu.id} className="space-y-2.5 p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">{stu.name}</p>
                        <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                          {stu.identifier}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {STATUS_OPTIONS.map((opt) => {
                          const active = current === opt;
                          const activeClass =
                            opt === 'Hadir'
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : opt === 'Alpha'
                              ? 'border-red-700 bg-red-700 text-white'
                              : 'border-amber-600 bg-amber-600 text-white';
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setStatus(stu.id, opt)}
                              className={`whitespace-nowrap rounded-md border py-2 text-center text-xs font-medium transition-colors disabled:opacity-60 ${
                                active
                                  ? activeClass
                                  : 'border-slate-200 bg-white text-slate-600 active:bg-slate-50'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <th className="px-5 py-3 font-medium">NISN</th>
                    <th className="px-4 py-3 font-medium">Nama Siswa</th>
                    <th className="px-5 py-3 text-right font-medium">Status Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-5 py-8 text-center text-xs text-slate-500">
                        Belum ada siswa di kelas ini.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((stu) => {
                      const current = getStatus(stu.id);
                      return (
                        <tr key={stu.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums">
                            {stu.identifier}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">{stu.name}</td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1">
                              {STATUS_OPTIONS.map((opt) => {
                                const active = current === opt;
                                const activeClass =
                                  opt === 'Hadir'
                                    ? 'border-emerald-700 bg-emerald-700 text-white'
                                    : opt === 'Alpha'
                                    ? 'border-red-700 bg-red-700 text-white'
                                    : 'border-amber-600 bg-amber-600 text-white';
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => setStatus(stu.id, opt)}
                                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                                      active
                                        ? activeClass
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : focusedReportStudent ? (
        /* Individual Printable Report Card */
        <div className="space-y-4">
          {role !== 'student' && (
            <button
              type="button"
              onClick={() => setReportStudentId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:underline print:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke rekap nilai kelas
            </button>
          )}

          <article className="print-sheet rounded-lg border border-slate-200 bg-white p-4 sm:p-8">
            {/* Official Report Header */}
            <header className="border-b-2 border-slate-900 pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-start gap-3">
                  {isSafeImageSrc(state.institution.logo) && (
                    <img
                      src={state.institution.logo}
                      alt={`Logo ${state.institution.name}`}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-md border border-slate-200 bg-white object-contain p-1"
                    />
                  )}
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Laporan Hasil Belajar Siswa (Rapor)
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-slate-900">
                      {state.institution.name}
                    </h2>
                    <p className="text-xs text-slate-600">
                      NPSN: <span className="font-mono tabular-nums">{state.institution.npsn}</span> ·{' '}
                      {state.institution.curriculum}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-slate-600 sm:text-right">
                  <p>
                    Tahun Ajaran:{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {state.institution.academicYear}
                    </strong>
                  </p>
                  <p>
                    Semester: <strong className="text-slate-900">{state.institution.semester}</strong>
                  </p>
                </div>
              </div>
            </header>

            {/* Student Metadata */}
            <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-2 border-b border-slate-200 pb-5 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="w-32 shrink-0 text-slate-500">Nama Siswa</dt>
                <dd className="font-semibold text-slate-900">
                  {focusedReportStudent.student.name}
                </dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="w-32 shrink-0 text-slate-500">Kelas</dt>
                <dd className="font-medium text-slate-900">{activeClass?.name ?? '-'}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="w-32 shrink-0 text-slate-500">NISN</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {focusedReportStudent.student.identifier}
                </dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="w-32 shrink-0 text-slate-500">KKM Sekolah</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {state.institution.kkmDefault}
                </dd>
              </div>
            </dl>

            {/* Subject Scores Table */}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-xs text-slate-700">
                    <th className="px-3 py-2.5 font-semibold">No</th>
                    <th className="px-3 py-2.5 font-semibold">Kode</th>
                    <th className="px-3 py-2.5 font-semibold">Mata Pelajaran</th>
                    <th className="px-3 py-2.5 text-right font-semibold">KKM</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Nilai Akhir</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Predikat</th>
                    <th className="px-3 py-2.5 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 border-b border-slate-300">
                  {focusedReportStudent.scores.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-xs text-slate-500">
                        Belum ada mata pelajaran untuk kelas ini.
                      </td>
                    </tr>
                  ) : (
                    focusedReportStudent.scores.map((item, idx) => {
                      const pred = item.score !== null ? calcPredicate(item.score) : null;
                      const isPassing =
                        item.score !== null && item.score >= item.subject.kkm;
                      return (
                        <tr key={item.subject.id}>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                            {item.subject.code}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {item.subject.name}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {item.subject.kkm}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {item.score !== null ? item.score : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-xs font-medium text-slate-800">
                            {pred ? `${pred.label}` : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            {item.score === null ? (
                              <span className="text-slate-400">Belum Dinilai</span>
                            ) : isPassing ? (
                              <span className="font-medium text-emerald-700">
                                Tuntas · {pred?.desc}
                              </span>
                            ) : (
                              <span className="font-medium text-red-700">
                                Remedial · {pred?.desc}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 text-sm">
                    <td colSpan={4} className="px-3 py-2.5 font-semibold text-slate-900">
                      Rata-rata Nilai Keseluruhan
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-[#0F766E] tabular-nums">
                      {focusedReportStudent.avg !== null ? focusedReportStudent.avg : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-900">
                      {focusedReportStudent.predicate
                        ? focusedReportStudent.predicate.label
                        : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold">
                      {focusedReportStudent.avg === null ? (
                        <span className="text-slate-400">Belum Dinilai</span>
                      ) : focusedReportStudent.avg >= state.institution.kkmDefault ? (
                        <span className="text-emerald-700">Memenuhi KKM</span>
                      ) : (
                        <span className="text-red-700">Perlu Pendampingan</span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Attendance Summary */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATUS_OPTIONS.map((st) => {
                const totals = getAttendanceTotals(focusedReportStudent.student.id);
                return (
                  <div
                    key={st}
                    className="rounded-md border border-slate-200 px-4 py-2.5 text-xs"
                  >
                    <p className="text-slate-500">Rekap {st}</p>
                    <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {totals[st]} hari
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Signature Blocks */}
            <footer className="mt-10 grid grid-cols-2 gap-8 text-xs text-slate-700 sm:grid-cols-3">
              <div>
                <p>Mengetahui,</p>
                <p className="mt-0.5 font-medium text-slate-900">Orang Tua / Wali</p>
                <div className="mt-14 border-t border-slate-400 pt-1 text-slate-500">
                  ( .............................. )
                </div>
              </div>
              <div>
                <p className="text-transparent select-none">.</p>
                <p className="mt-0.5 font-medium text-slate-900">Wali Kelas</p>
                <div className="mt-14 border-t border-slate-400 pt-1 text-slate-800">
                  {role !== 'student' && homeroomTeacher
                    ? homeroomTeacher.name
                    : '( .............................. )'}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p>Dicetak pada {todayDisplay}</p>
                <p className="mt-0.5 font-medium text-slate-900">Kepala Sekolah</p>
                <div className="mt-14 border-t border-slate-400 pt-1 text-slate-500">
                  ( .............................. )
                </div>
              </div>
            </footer>
          </article>
        </div>
      ) : (
        /* Class Grade Recap + Printable Sheet */
        <div className="print-sheet space-y-5 rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
          {/* Formal Header for Class Printout */}
          <header className="border-b border-slate-200 pb-4 print:border-b-2 print:border-slate-900">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Laporan Rekapitulasi Hasil Nilai
                </p>
                <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
                  {state.institution.name} · Kelas {activeClass?.name ?? '-'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {state.institution.curriculum} · Semester {state.institution.semester}{' '}
                  <span className="font-mono tabular-nums">{state.institution.academicYear}</span>
                  {homeroomTeacher ? ` · Wali Kelas: ${homeroomTeacher.name}` : ''}
                </p>
              </div>
              <div className="text-xs text-slate-500 sm:text-right">
                <p>
                  Standar KKM:{' '}
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {state.institution.kkmDefault}
                  </strong>
                </p>
                <p>Tanggal cetak: {todayDisplay}</p>
              </div>
            </div>
          </header>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-md border border-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="text-xs text-slate-500">Jumlah Siswa</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {classGradeStats.totalStudents}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-xs text-slate-500">Rata-rata Kelas</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[#0F766E] tabular-nums">
                {classGradeStats.classAvg !== null ? classGradeStats.classAvg : '-'}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-xs text-slate-500">Nilai Tertinggi</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {classGradeStats.highest !== null ? classGradeStats.highest : '-'}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-xs text-slate-500">Ketuntasan KKM</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {classGradeStats.passRate !== null ? `${classGradeStats.passRate}%` : '-'}
              </p>
              {classGradeStats.gradedCount > 0 && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {classGradeStats.passing} dari {classGradeStats.gradedCount} siswa
                </p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-4 py-3 font-medium">Nama Siswa</th>
                  {classSubjects.map((sub) => (
                    <th key={sub.id} className="px-3 py-3 text-right font-medium">
                      {sub.code}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right font-medium">Rata-rata</th>
                  <th className="px-3 py-3 text-center font-medium">Predikat</th>
                  <th className="px-4 py-3 text-right font-medium">Keterangan</th>
                  <th className="px-4 py-3 text-right font-medium print:hidden">Rapor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentReportRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={classSubjects.length + 5}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      Belum ada siswa di kelas ini.
                    </td>
                  </tr>
                ) : (
                  studentReportRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{row.student.name}</p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {row.student.identifier}
                        </p>
                      </td>
                      {row.scores.map((sc) => (
                        <td
                          key={sc.subject.id}
                          className="px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums"
                        >
                          {sc.score !== null ? sc.score : '-'}
                        </td>
                      ))}
                      <td className="px-3 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {row.avg !== null ? row.avg : '-'}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs font-medium text-slate-700">
                        {row.predicate ? row.predicate.label : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-medium">
                        {row.avg === null ? (
                          <span className="text-slate-400">Belum Dinilai</span>
                        ) : row.avg >= state.institution.kkmDefault ? (
                          <span className="text-emerald-700">Tuntas</span>
                        ) : (
                          <span className="text-red-700">Remedial</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => setReportStudentId(row.student.id)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Kartu Rapor
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Print Signature Footer for Class Report */}
          <footer className="hidden pt-8 text-xs text-slate-700 print:grid print:grid-cols-2 print:gap-12">
            <div>
              <p>Mengetahui,</p>
              <p className="mt-0.5 font-medium text-slate-900">Kepala Sekolah</p>
              <div className="mt-14 border-t border-slate-400 pt-1 text-slate-500">
                ( .............................. )
              </div>
            </div>
            <div>
              <p>Dicetak pada {todayDisplay}</p>
              <p className="mt-0.5 font-medium text-slate-900">Wali Kelas {activeClass?.name ?? ''}</p>
              <div className="mt-14 border-t border-slate-400 pt-1 text-slate-800">
                {homeroomTeacher?.name ?? '( .............................. )'}
              </div>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
};
