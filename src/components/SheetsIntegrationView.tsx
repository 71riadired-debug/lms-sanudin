import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import appsScriptCode from '../../google-apps-script/Code.gs?raw';
import type { LMSState, Role } from '../types/lms';
import {
  downloadExcelTemplate,
  importExcelToState,
} from '../utils/excelTemplate';
import {
  getSheetsStatus,
  initSheetsTabs,
  pingSheets,
  pullFromSheets,
  pushToSheets,
} from '../utils/sheetsSync';
import { ConfirmModal } from './ConfirmModal';

interface SheetsIntegrationViewProps {
  state: LMSState;
  role: Role;
  onReplaceState: (next: LMSState) => void;
}

interface Feedback {
  type: 'ok' | 'err';
  text: string;
}

export const SheetsIntegrationView: React.FC<SheetsIntegrationViewProps> = ({
  state,
  role,
  onReplaceState,
}) => {
  const [reachable, setReachable] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [hasSecret, setHasSecret] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [spreadsheetName, setSpreadsheetName] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [copied, setCopied] = useState(false);
  const [showPullConfirm, setShowPullConfirm] = useState(false);
  const [showPushConfirm, setShowPushConfirm] = useState(false);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const canSync = role === 'admin' || role === 'teacher';

  const refreshStatus = async () => {
    const res = await getSheetsStatus();
    setReachable(res.ok);
    setConfigured(res.configured);
    setHasSecret(res.hasSecret);
    setConfigError(res.error ?? null);
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const showMessage = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 6000);
  };

  const handlePing = async () => {
    setBusyAction('ping');
    const res = await pingSheets();
    setBusyAction(null);
    if (res.ok) {
      setSpreadsheetName(res.spreadsheetName ?? null);
      showMessage(
        'ok',
        `Koneksi berhasil ke spreadsheet "${res.spreadsheetName ?? 'Google Sheets'}".`
      );
    } else {
      showMessage('err', res.error ?? 'Koneksi ke Google Apps Script gagal.');
    }
  };

  const handleInit = async () => {
    setBusyAction('init');
    const res = await initSheetsTabs();
    setBusyAction(null);
    if (res.ok) {
      setSpreadsheetName(res.spreadsheetName ?? null);
      showMessage('ok', res.message ?? 'Struktur 9 tab berhasil disiapkan.');
    } else {
      showMessage('err', res.error ?? 'Gagal menyiapkan tab Google Sheets.');
    }
  };

  const handlePull = async () => {
    setShowPullConfirm(false);
    setBusyAction('pull');
    const res = await pullFromSheets();
    setBusyAction(null);
    if (!res.ok) {
      showMessage('err', res.error ?? 'Gagal menarik data dari Google Sheets.');
      return;
    }
    if (res.empty || !res.data) {
      showMessage(
        'err',
        res.message ?? 'Spreadsheet masih kosong. Kirim data lokal terlebih dahulu.'
      );
      return;
    }
    onReplaceState(res.data);
    showMessage('ok', 'Data LMS berhasil dimuat dari Google Sheets.');
  };

  const handlePush = async () => {
    setShowPushConfirm(false);
    setBusyAction('push');
    const res = await pushToSheets(state);
    setBusyAction(null);
    if (res.ok) {
      setSpreadsheetName(res.spreadsheetName ?? null);
      showMessage('ok', res.message ?? 'Seluruh data LMS berhasil dikirim ke Google Sheets.');
    } else {
      showMessage('err', res.error ?? 'Gagal mengirim data ke Google Sheets.');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showMessage('err', 'Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.');
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Code.gs';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = async (includeData: boolean) => {
    setBusyAction(includeData ? 'xls-data' : 'xls-blank');
    try {
      await downloadExcelTemplate(state, includeData);
      showMessage(
        'ok',
        includeData
          ? 'File Excel berisi data LMS saat ini berhasil diunduh.'
          : 'Template Excel kosong (9 tab + Panduan) berhasil diunduh.'
      );
    } catch {
      showMessage('err', 'Gagal membuat file Excel. Silakan coba lagi.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction('xls-import');
    try {
      const next = await importExcelToState(file, state);
      onReplaceState(next);
      showMessage('ok', `Data dari "${file.name}" berhasil dimuat ke LMS.`);
    } catch (err) {
      showMessage(
        'err',
        err instanceof Error ? err.message : 'Gagal membaca file Excel.'
      );
    } finally {
      setBusyAction(null);
      e.target.value = '';
    }
  };

  const sheetSchema = [
    { tab: 'Institusi', cols: 'name, academicYear, semester, npsn, curriculum, kkmDefault, gradeLevels', count: 1 },
    { tab: 'Pengguna', cols: 'id, name, identifier, email, role, classId, specialty, status, phone', count: state.users.length },
    { tab: 'Kelas', cols: 'id, name, gradeLevel, track, homeroomTeacherId, room, capacity', count: state.classes.length },
    { tab: 'MataPelajaran', cols: 'id, code, name, classId, teacherId, credits, kkm, schedule, description, coverImage', count: state.subjects.length },
    { tab: 'Modul', cols: 'id, subjectId, chapterNumber, title, objective, status, updatedAt, lessonsJson', count: state.modules.length },
    { tab: 'Tugas', cols: 'id, subjectId, moduleId, title, instructions, dueDate, weightPercent, maxScore, status, rubricJson', count: state.assignments.length },
    { tab: 'Pengumpulan', cols: 'id, assignmentId, studentId, submittedAt, answerText, attachmentLink, status, rubricScoresJson, finalScore, feedback', count: state.submissions.length },
    { tab: 'Presensi', cols: 'id, date, classId, studentId, status, note', count: state.attendance.length },
    { tab: 'Pengumuman', cols: 'id, title, body, category, authorId, createdAt, targetClassId, pinned', count: state.announcements.length },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Database Google Sheets
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Penghubung aman antara aplikasi RuangAjar (AI Studio & Vercel), Google Apps Script, dan Google Sheets.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshStatus}
          className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Periksa Status
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#0F766E]/30 bg-[#F0FDFA] text-[#0F766E]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Connection Status & Sync Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Status Penghubung Server (/api/sheets)</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              {configured === null
                ? 'Memeriksa konfigurasi server...'
                : reachable === false
                ? 'Endpoint Server Tidak Terjangkau'
                : configured
                ? spreadsheetName
                  ? `Terhubung: ${spreadsheetName}`
                  : 'URL Apps Script Terkonfigurasi'
                : 'Belum Dikonfigurasi'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {configured
                ? hasSecret
                  ? 'APPS_SCRIPT_URL dan token rahasia APPS_SCRIPT_SECRET aktif di sisi server.'
                  : 'APPS_SCRIPT_URL aktif. Disarankan menambahkan APPS_SCRIPT_SECRET agar akses tulis terlindungi.'
                : configError ??
                  'Tambahkan APPS_SCRIPT_URL dan APPS_SCRIPT_SECRET pada Secrets AI Studio atau Environment Variables Vercel. Selama belum terhubung, data tetap berjalan penuh secara lokal.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!configured || !canSync || busyAction !== null}
              onClick={handlePing}
              className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              {busyAction === 'ping' ? 'Menguji...' : 'Uji Koneksi'}
            </button>
            <button
              type="button"
              disabled={!configured || role !== 'admin' || busyAction !== null}
              onClick={handleInit}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <Database className="h-3.5 w-3.5" />
              {busyAction === 'init' ? 'Menyiapkan...' : 'Siapkan 9 Tab'}
            </button>
            <button
              type="button"
              disabled={!configured || !canSync || busyAction !== null}
              onClick={() => setShowPullConfirm(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {busyAction === 'pull' ? 'Menarik...' : 'Tarik dari Sheets'}
            </button>
            <button
              type="button"
              disabled={!configured || !canSync || busyAction !== null}
              onClick={() => setShowPushConfirm(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              {busyAction === 'push' ? 'Mengirim...' : 'Kirim ke Sheets'}
            </button>
          </div>
        </div>

        {/* Architecture flow */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '01', title: 'Aplikasi LMS (Frontend)', desc: 'React + Vite dibangun di Google AI Studio & di-host di Vercel' },
            { step: '02', title: 'Serverless Proxy (/api/sheets)', desc: 'Menyimpan APPS_SCRIPT_URL & token rahasia aman di server' },
            { step: '03', title: 'Google Apps Script', desc: 'Web App REST JSON dengan LockService & filter keamanan sel' },
            { step: '04', title: 'Google Sheets (9 Tab)', desc: 'Database spreadsheet terstruktur untuk seluruh data akademik' },
          ].map((item) => (
            <div key={item.step} className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
              <span className="font-mono text-xs text-slate-400 tabular-nums">{item.step}</span>
              <p className="mt-1 text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Google Sheets & Excel Template Section */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Template Google Sheets & Excel (Panduan + 9 Tab)
            </p>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              Siapkan Template Google Sheets Secara Instan
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Pilih dua cara cepat: <strong>(1)</strong> unduh file <span className="font-mono">.xlsx</span> lalu unggah ke Google Drive → buka di Google Sheets → <em>File → Simpan sebagai Google Sheets</em>, atau <strong>(2)</strong> tempel <span className="font-mono">Code.gs</span> ke Apps Script lalu jalankan fungsi <span className="font-mono">buatTemplateGoogleSheet</span> untuk membuat tab <span className="font-mono">Panduan</span> + 9 tab lengkap dengan header beku & dropdown validasi otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleDownloadTemplate(false)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {busyAction === 'xls-blank' ? 'Menyiapkan...' : 'Template Kosong (.xlsx)'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleDownloadTemplate(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              {busyAction === 'xls-data' ? 'Menyiapkan...' : 'Unduh Data LMS (.xlsx)'}
            </button>
            {canSync && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                {busyAction === 'xls-import' ? 'Mengimpor...' : 'Impor Excel'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Deployment Guide & Schema */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Langkah Menghubungkan ke Vercel & Sheets
            </h2>
          </div>
          <ol className="divide-y divide-slate-100 text-sm">
            {[
              {
                num: '1',
                title: 'Buat Spreadsheet Google Baru',
                desc: 'Buka Google Sheets, buat dokumen kosong (misal: Database RuangAjar LMS).',
              },
              {
                num: '2',
                title: 'Pasang & Jalankan Template Otomatis',
                desc: 'Pilih Ekstensi → Apps Script, tempel isi Code.gs di bawah, lalu jalankan fungsi buatTemplateGoogleSheet (atau gunakan menu RuangAjar LMS setelah refresh).',
              },
              {
                num: '3',
                title: 'Atur Token Keamanan (Disarankan)',
                desc: 'Buka Pengaturan Proyek → Properti Skrip → tambahkan LMS_SYNC_SECRET dengan kata sandi acak.',
              },
              {
                num: '4',
                title: 'Deploy sebagai Aplikasi Web',
                desc: 'Klik Terapkan → Deployment Baru → Aplikasi Web. Jalankan sebagai "Saya" dan akses "Siapa saja", lalu salin URL /exec.',
              },
              {
                num: '5',
                title: 'Isi Environment Variables',
                desc: 'Masukkan APPS_SCRIPT_URL dan APPS_SCRIPT_SECRET di Secrets AI Studio dan Environment Variables Vercel, lalu klik Kirim ke Sheets.',
              },
            ].map((s) => (
              <li key={s.num} className="flex gap-3 px-5 py-3.5">
                <span className="mt-0.5 font-mono text-xs font-semibold text-[#0F766E] tabular-nums">
                  {s.num}.
                </span>
                <div>
                  <p className="font-medium text-slate-900">{s.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{s.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Skema 9 Tab Google Sheets
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kata sandi pengguna tidak disimpan di Google Sheets agar tetap aman.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Nama Tab</th>
                  <th className="px-4 py-2.5 font-medium">Kolom Header</th>
                  <th className="px-5 py-2.5 text-right font-medium">Baris Lokal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheetSchema.map((row) => (
                  <tr key={row.tab}>
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono font-medium text-slate-900">
                      {row.tab}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                      {row.cols}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                      {row.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Embedded Apps Script Code.gs Viewer */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Kode Google Apps Script (google-apps-script/Code.gs)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Salin atau unduh berkas ini ke editor Apps Script pada Spreadsheet Anda.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCode}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Code.gs
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F766E] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#115E59] transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Disalin' : 'Salin Kode'}
            </button>
          </div>
        </div>
        <pre className="max-h-96 overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
          <code>{appsScriptCode}</code>
        </pre>
      </section>

      <ConfirmModal
        open={showPullConfirm}
        title="Tarik data dari Google Sheets?"
        description="Data lokal di browser ini akan digantikan oleh data terbaru yang tersimpan pada 9 tab Google Sheets."
        confirmLabel="Tarik Data"
        onCancel={() => setShowPullConfirm(false)}
        onConfirm={handlePull}
      />

      <ConfirmModal
        open={showPushConfirm}
        title="Kirim data lokal ke Google Sheets?"
        description="Seluruh isi 9 tab di Google Sheets akan diperbarui mengikuti data RuangAjar LMS saat ini."
        confirmLabel="Kirim Data"
        onCancel={() => setShowPushConfirm(false)}
        onConfirm={handlePush}
      />
    </div>
  );
};
