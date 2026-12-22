import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { AttendanceStatus, LMSState, Role } from '../types/lms';
import {
  calcPredicate,
  downloadCSV,
  generateId,
} from '../utils/storage';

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
  const [selectedDate, setSelectedDate] = useState<string>('2026-12-22');

  const classStudents = useMemo(() => {
    const list = state.users.filter(
      (u) => u.role === 'student' && u.classId === selectedClassId
    );
    if (role === 'student') {
      return state.users.filter((u) => u.id === activeStudentId);
    }
    return list;
  }, [state.users, selectedClassId, role, activeStudentId]);

  const classSubjects = useMemo(() => {
    const targetCls =
      role === 'student'
        ? state.users.find((u) => u.id === activeStudentId)?.classId
        : selectedClassId;
    return state.subjects.filter((s) => s.classId === targetCls);
  }, [state.subjects, selectedClassId, role, activeStudentId]);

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

  const summaryCounts = STATUS_OPTIONS.map((st) => ({
    status: st,
    count: classStudents.filter((s) => getStatus(s.id) === st).length,
  }));

  const handleExportReportCSV = () => {
    const headers = [
      'NISN',
      'Nama Siswa',
      ...classSubjects.map((s) => `${s.code} (${s.name})`),
      'Rata-rata',
      'Predikat',
      'Status KKM',
    ];
    const rows = classStudents.map((stu) => {
      const scores = classSubjects.map((sub) => getScoreForSubject(stu.id, sub.id));
      const valid = scores.filter((v): v is number => v !== null);
      const avg =
        valid.length > 0 ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : 0;
      const pred = valid.length > 0 ? calcPredicate(avg).label : '-';
      const status =
        valid.length === 0
          ? 'Belum Ada Nilai'
          : avg >= state.institution.kkmDefault
          ? 'Tuntas'
          : 'Remedial';
      return [
        stu.identifier,
        stu.name,
        ...scores.map((sc) => (sc === null ? '-' : String(sc))),
        valid.length > 0 ? String(avg) : '-',
        pred,
        status,
      ];
    });
    const targetClsId =
      role === 'student'
        ? state.users.find((u) => u.id === activeStudentId)?.classId ?? selectedClassId
        : selectedClassId;
    const clsName = state.classes.find((c) => c.id === targetClsId)?.name ?? 'kelas';
    downloadCSV([headers, ...rows], `rapor-${clsName.replace(/\s+/g, '-').toLowerCase()}.csv`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Presensi & Rekap Rapor
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pencatatan kehadiran harian per kelas dan rekapitulasi nilai akhir terhubung dengan KKM.
          </p>
        </div>
        {tab === 'report' && (
          <button
            type="button"
            onClick={handleExportReportCSV}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV Rapor
          </button>
        )}
      </div>

      {/* Tabs & controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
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
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === 'report'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rekap Nilai & Rapor
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role !== 'student' && (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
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
          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {summaryCounts.map((item) => (
              <div key={item.status} className="px-5 py-3.5">
                <p className="text-xs text-slate-500">{item.status}</p>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {item.count}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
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
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5 text-xs text-slate-500">
            Standar Ketuntasan Minimal (KKM):{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {state.institution.kkmDefault}
            </strong>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-5 py-3 font-medium">Nama Siswa</th>
                  {classSubjects.map((sub) => (
                    <th key={sub.id} className="px-4 py-3 text-right font-medium">
                      {sub.code}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium">Rata-rata</th>
                  <th className="px-4 py-3 text-center font-medium">Predikat</th>
                  <th className="px-5 py-3 text-right font-medium">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.map((stu) => {
                  const scores = classSubjects.map((sub) =>
                    getScoreForSubject(stu.id, sub.id)
                  );
                  const valid = scores.filter((v): v is number => v !== null);
                  const avg =
                    valid.length > 0
                      ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)
                      : null;
                  const pred = avg !== null ? calcPredicate(avg) : null;
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{stu.name}</p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {stu.identifier}
                        </p>
                      </td>
                      {scores.map((sc, idx) => (
                        <td
                          key={classSubjects[idx].id}
                          className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums"
                        >
                          {sc !== null ? sc : '-'}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {avg !== null ? avg : '-'}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs font-medium text-slate-700">
                        {pred ? pred.label : '-'}
                      </td>
                      <td className="px-5 py-3 text-right text-xs font-medium">
                        {avg === null ? (
                          <span className="text-slate-400">Belum Dinilai</span>
                        ) : avg >= state.institution.kkmDefault ? (
                          <span className="text-emerald-700">Tuntas</span>
                        ) : (
                          <span className="text-red-700">Remedial</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
