/**
 * RuangAjar LMS — Template & Backend Google Apps Script untuk Google Sheets
 *
 * Cara Membuat Template Google Sheets Otomatis:
 * 1. Buat Google Spreadsheet baru (kosong) di Google Drive.
 * 2. Klik menu Ekstensi -> Apps Script.
 * 3. Hapus kode bawaan, tempel seluruh kode ini ke Code.gs, lalu simpan (Ctrl+S).
 * 4. Pilih fungsi "buatTemplateGoogleSheet" (kosong) atau "buatTemplateDenganContoh"
 *    pada dropdown toolbar atas lalu klik "Jalankan" (Run), setujui izin sekali saja.
 *    - Atau tutup tab, muat ulang Spreadsheet -> muncul menu "RuangAjar LMS" di toolbar atas!
 *
 * Cara Menghubungkan ke Aplikasi LMS (AI Studio & Vercel):
 * 5. (Direkomendasikan) Pengaturan Proyek -> Properti Skrip -> tambahkan:
 *      Nama: LMS_SYNC_SECRET
 *      Nilai: (kata sandi acak yang sama dengan APPS_SCRIPT_SECRET di Vercel/AI Studio)
 * 6. Klik Terapkan -> Deployment Baru -> Jenis: Aplikasi Web
 *      - Jalankan sebagai: Saya (pemilik Spreadsheet)
 *      - Yang memiliki akses: Siapa saja
 * 7. Salin URL Aplikasi Web (.../exec) ke APPS_SCRIPT_URL di Vercel & AI Studio.
 */

var HEADER_BG = '#0F766E';
var HEADER_FG = '#FFFFFF';
var SUBTLE_BORDER = '#E2E8F0';
var GUIDE_BG = '#F8FAFC';

var TAB_CONFIG = {
  institution: {
    name: 'Institusi',
    headers: ['name', 'academicYear', 'semester', 'npsn', 'curriculum', 'kkmDefault', 'gradeLevels', 'logo'],
  },
  users: {
    name: 'Pengguna',
    headers: ['id', 'name', 'identifier', 'email', 'role', 'classId', 'specialty', 'status', 'phone'],
  },
  classes: {
    name: 'Kelas',
    headers: ['id', 'name', 'gradeLevel', 'track', 'homeroomTeacherId', 'room', 'capacity'],
  },
  subjects: {
    name: 'MataPelajaran',
    headers: ['id', 'code', 'name', 'classId', 'teacherId', 'credits', 'kkm', 'schedule', 'description', 'coverImage'],
  },
  modules: {
    name: 'Modul',
    headers: ['id', 'subjectId', 'chapterNumber', 'title', 'objective', 'status', 'updatedAt', 'lessonsJson', 'coverImage'],
  },
  assignments: {
    name: 'Tugas',
    headers: ['id', 'subjectId', 'moduleId', 'title', 'instructions', 'dueDate', 'weightPercent', 'maxScore', 'status', 'rubricJson'],
  },
  submissions: {
    name: 'Pengumpulan',
    headers: ['id', 'assignmentId', 'studentId', 'submittedAt', 'answerText', 'attachmentLink', 'status', 'rubricScoresJson', 'finalScore', 'feedback'],
  },
  attendance: {
    name: 'Presensi',
    headers: ['id', 'date', 'classId', 'studentId', 'status', 'note'],
  },
  announcements: {
    name: 'Pengumuman',
    headers: ['id', 'title', 'body', 'category', 'authorId', 'createdAt', 'targetClassId', 'pinned'],
  },
};

var GUIDE_ROWS = [
  ['Institusi', 'Profil sekolah, tahun ajaran, semester, KKM, & daftar tingkat', 'Cukup 1 baris data. Kolom gradeLevels dipisah koma, misal: 10,11,12 atau X,XI,XII.'],
  ['Pengguna', 'Data akun Admin, Guru, dan Siswa', 'role: admin / teacher / student. status: Aktif / Cuti / Alumni.'],
  ['Kelas', 'Daftar rombongan belajar / kelas aktif', 'gradeLevel bebas sesuai tingkat sekolah (misal 10, 11, 12, 7–9, atau XII).'],
  ['MataPelajaran', 'Daftar mata pelajaran per kelas', 'classId & teacherId harus mengacu ke id pada tab Kelas dan Pengguna.'],
  ['Modul', 'Bab & materi belajar per mata pelajaran', 'status: Terbit / Draf. lessonsJson berisi array JSON aktivitas belajar.'],
  ['Tugas', 'Instruksi tugas & kriteria rubrik penilaian', 'status: Aktif / Ditutup / Draf. rubricJson berisi array JSON rubrik berbobot.'],
  ['Pengumpulan', 'Jawaban & nilai rubrik tugas siswa', 'status: Dinilai / Menunggu / Terlambat / Revisi. File biner lokal tidak disimpan di sel.'],
  ['Presensi', 'Catatan kehadiran harian per siswa', 'date format YYYY-MM-DD. status: Hadir / Izin / Sakit / Alpha.'],
  ['Pengumuman', 'Informasi resmi sekolah atau kelas', 'category: Akademik / Ujian / Kegiatan / Sistem. pinned: TRUE / FALSE.'],
];

var SAMPLE_DATA = {
  institution: {
    name: 'YP SANUDIN PANGKALAN BALAI',
    academicYear: '2026/2027',
    semester: 'Ganjil',
    npsn: '20100001',
    curriculum: 'Kurikulum Merdeka',
    kkmDefault: 75,
    gradeLevels: ['10', '11', '12'],
  },
  users: [
    {
      id: 'usr-admin-1',
      name: 'Riadi, S.Pd.',
      identifier: '197109062006041011',
      email: 'smp.sanudin@gmail.com',
      role: 'admin',
      classId: '',
      specialty: 'Kepala Sekolah',
      status: 'Aktif',
      phone: '0821-7934-7096',
    },
    {
      id: 'usr-tchr-1',
      name: 'Fredy Siswanto, S.Komp.',
      identifier: '1234567',
      email: 'fredyfsis@gmail.com',
      role: 'teacher',
      classId: 'cls-10a',
      specialty: 'Informatika',
      status: 'Aktif',
      phone: '0812-0000-0002',
    },
    {
      id: 'usr-teacher-2',
      name: 'Firmansyah Ahmat, S.Pd',
      identifier: '0090000001',
      email: 'firmansyahahmat88@gmail.com',
      role: 'teacher',
      classId: 'cls-10a',
      specialty: 'Waka Kurikulum',
      status: 'Aktif',
      phone: '0812-0000-0003',
    },
  ],
  classes: [
    {
      id: 'cls-10a',
      name: 'X Fase E-1',
      gradeLevel: '10',
      track: 'Sains & Teknologi',
      homeroomTeacherId: 'usr-tchr-1',
      room: 'Gedung A · R.101',
      capacity: 32,
    },
  ],
  subjects: [
    {
      id: 'sub-mtk',
      code: 'MAT-10',
      name: 'Matematika',
      classId: 'cls-10a',
      teacherId: 'usr-tchr-1',
      credits: 4,
      kkm: 75,
      schedule: 'Senin 07:30 · Rabu 09:15',
      description: 'Penguatan aljabar, fungsi, trigonometri dasar, dan statistika.',
      coverImage: '',
    },
  ],
  modules: [
    {
      id: 'mod-1',
      subjectId: 'sub-mtk',
      chapterNumber: 1,
      title: 'Eksponen dan Logaritma',
      objective: 'Memahami sifat eksponen dan menyelesaikan persamaan logaritma.',
      status: 'Terbit',
      updatedAt: '2026-12-22',
      lessons: [
        {
          id: 'les-1',
          title: 'Konsep Dasar Eksponen',
          type: 'Bacaan',
          durationMinutes: 25,
          content: 'Ringkasan sifat pangkat bulat dan pangkat pecahan beserta contoh soal.',
          resourceLabel: 'Modul PDF',
          completedByStudentIds: [],
        },
      ],
    },
  ],
  assignments: [
    {
      id: 'asg-1',
      subjectId: 'sub-mtk',
      moduleId: 'mod-1',
      title: 'Latihan Persamaan Eksponen',
      instructions: 'Selesaikan 5 soal persamaan eksponen berikut lengkap dengan langkah kerja.',
      dueDate: '2026-12-30',
      weightPercent: 25,
      maxScore: 100,
      status: 'Aktif',
      rubric: [
        { id: 'rub-1', label: 'Pemahaman Konsep', description: 'Ketepatan rumus', weightPercent: 40 },
        { id: 'rub-2', label: 'Langkah Penyelesaian', description: 'Alur logis & rapi', weightPercent: 35 },
        { id: 'rub-3', label: 'Hasil Akhir', description: 'Akurasi perhitungan', weightPercent: 25 },
      ],
    },
  ],
  submissions: [
    {
      id: 'subm-1',
      assignmentId: 'asg-1',
      studentId: 'usr-stu-1',
      submittedAt: '2026-12-22',
      answerText: 'Seluruh langkah penyelesaian telah dikerjakan di buku latihan.',
      attachmentLink: '',
      status: 'Menunggu',
      rubricScores: {},
      finalScore: '',
      feedback: '',
    },
  ],
  attendance: [
    {
      id: 'att-1',
      date: '2026-12-22',
      classId: 'cls-10a',
      studentId: 'usr-stu-1',
      status: 'Hadir',
      note: '',
    },
  ],
  announcements: [
    {
      id: 'ann-1',
      title: 'Selamat Datang di RuangAjar LMS',
      body: 'Database Google Sheets telah siap digunakan untuk sinkronisasi pembelajaran.',
      category: 'Sistem',
      authorId: 'usr-admin-1',
      createdAt: '2026-12-22',
      targetClassId: '',
      pinned: true,
    },
  ],
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('RuangAjar LMS')
    .addItem('Buat Template Kosong (Panduan + 9 Tab)', 'buatTemplateGoogleSheet')
    .addItem('Buat Template + Data Contoh', 'buatTemplateDenganContoh')
    .addSeparator()
    .addItem('Format Ulang Header & Validasi', 'formatSemuaTab')
    .addToUi();
}

function getColumnWidth(header) {
  if (header.indexOf('Json') !== -1) return 280;
  if (
    header === 'description' ||
    header === 'instructions' ||
    header === 'answerText' ||
    header === 'body' ||
    header === 'objective' ||
    header === 'feedback' ||
    header === 'email'
  ) {
    return 240;
  }
  return Math.max(130, header.length * 10 + 36);
}

function applyDropdown(sheet, colIndex, lastRow, values) {
  if (!sheet || colIndex < 1) return;
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values, true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange(2, colIndex, Math.max(200, lastRow), 1).setDataValidation(rule);
}

function styleTemplateSheet(sheet, headers) {
  var colCount = headers.length;
  var headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange
    .setValues([headers])
    .setBackground(HEADER_BG)
    .setFontColor(HEADER_FG)
    .setFontWeight('bold')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left')
    .setBorder(true, true, true, true, false, false, HEADER_BG, SpreadsheetApp.BorderStyle.SOLID);

  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 30);

  for (var i = 0; i < colCount; i++) {
    sheet.setColumnWidth(i + 1, getColumnWidth(headers[i]));
  }
  sheet.getRange(1, 1, Math.min(sheet.getMaxRows(), 200), colCount)
    .setBorder(null, null, true, null, null, true, SUBTLE_BORDER, SpreadsheetApp.BorderStyle.SOLID);
}

function applyValidationsForTab(tabKey, sheet) {
  var headers = TAB_CONFIG[tabKey].headers;
  var colOf = function (name) { return headers.indexOf(name) + 1; };

  if (tabKey === 'institution') {
    applyDropdown(sheet, colOf('semester'), 20, ['Ganjil', 'Genap']);
  } else if (tabKey === 'users') {
    applyDropdown(sheet, colOf('role'), 200, ['admin', 'teacher', 'student']);
    applyDropdown(sheet, colOf('status'), 200, ['Aktif', 'Cuti', 'Alumni']);
  } else if (tabKey === 'modules') {
    applyDropdown(sheet, colOf('status'), 200, ['Terbit', 'Draf']);
  } else if (tabKey === 'assignments') {
    applyDropdown(sheet, colOf('status'), 200, ['Aktif', 'Ditutup', 'Draf']);
  } else if (tabKey === 'submissions') {
    applyDropdown(sheet, colOf('status'), 200, ['Menunggu', 'Dinilai', 'Terlambat', 'Revisi']);
  } else if (tabKey === 'attendance') {
    applyDropdown(sheet, colOf('status'), 200, ['Hadir', 'Izin', 'Sakit', 'Alpha']);
  } else if (tabKey === 'announcements') {
    applyDropdown(sheet, colOf('category'), 200, ['Akademik', 'Ujian', 'Kegiatan', 'Sistem']);
    applyDropdown(sheet, colOf('pinned'), 200, ['TRUE', 'FALSE']);
  }
}

function setupGuideSheet(ss) {
  var sheet = ss.getSheetByName('Panduan');
  if (!sheet) {
    sheet = ss.insertSheet('Panduan', 0);
  }
  var headers = ['Tab', 'Fungsi', 'Catatan Pengisian'];
  styleTemplateSheet(sheet, headers);
  sheet.setColumnWidth(1, 160);
  sheet.setColumnWidth(2, 290);
  sheet.setColumnWidth(3, 440);

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getMaxRows() - 1, 3).clearContent();
  }
  sheet.getRange(2, 1, GUIDE_ROWS.length, 3).setValues(GUIDE_ROWS);
  sheet.getRange(2, 1, GUIDE_ROWS.length, 3)
    .setBackground(GUIDE_BG)
    .setVerticalAlignment('middle')
    .setWrap(true);
  sheet.getRange(2, 1, GUIDE_ROWS.length, 1).setFontWeight('bold');
  for (var r = 0; r < GUIDE_ROWS.length; r++) {
    sheet.setRowHeight(r + 2, 28);
  }

  var tipRow = GUIDE_ROWS.length + 3;
  sheet.getRange(tipRow, 1, 1, 3)
    .merge()
    .setValue('Tips: Jangan ubah nama tab atau baris 1 (header). Untuk sinkronisasi ke RuangAjar LMS, gunakan menu Ekstensi -> Apps Script -> Terapkan -> Aplikasi Web.')
    .setFontStyle('italic')
    .setFontColor('#475569')
    .setBackground('#F0FDFA')
    .setWrap(true);
  sheet.setRowHeight(tipRow, 34);
  return sheet;
}

function removeDefaultBlankSheet(ss) {
  var defaults = ['Sheet1', 'Lembar1'];
  defaults.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1 && sh.getLastRow() === 0) {
      ss.deleteSheet(sh);
    }
  });
}

function buatTemplateGoogleSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setupGuideSheet(ss);
  Object.keys(TAB_CONFIG).forEach(function (key) {
    var sheet = ensureSheet(ss, TAB_CONFIG[key]);
    styleTemplateSheet(sheet, TAB_CONFIG[key].headers);
    applyValidationsForTab(key, sheet);
  });
  removeDefaultBlankSheet(ss);
  ss.setActiveSheet(ss.getSheetByName('Panduan'));
}

function buatTemplateDenganContoh() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setupGuideSheet(ss);
  pushFullState(ss, SAMPLE_DATA);
  Object.keys(TAB_CONFIG).forEach(function (key) {
    var sheet = ensureSheet(ss, TAB_CONFIG[key]);
    styleTemplateSheet(sheet, TAB_CONFIG[key].headers);
    applyValidationsForTab(key, sheet);
  });
  removeDefaultBlankSheet(ss);
  ss.setActiveSheet(ss.getSheetByName('Panduan'));
}

function formatSemuaTab() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setupGuideSheet(ss);
  Object.keys(TAB_CONFIG).forEach(function (key) {
    var sheet = ensureSheet(ss, TAB_CONFIG[key]);
    styleTemplateSheet(sheet, TAB_CONFIG[key].headers);
    applyValidationsForTab(key, sheet);
  });
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getExpectedSecret() {
  return PropertiesService.getScriptProperties().getProperty('LMS_SYNC_SECRET') || '';
}

function isAuthorized(providedSecret) {
  var expected = getExpectedSecret();
  if (!expected) return true; // Izinkan saat secret belum diset di Script Properties
  return String(providedSecret || '') === String(expected);
}

/** Cegah formula injection pada Google Sheets */
function sanitizeCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean' || typeof value === 'number') return value;
  var str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function ensureSheet(ss, config) {
  var sheet = ss.getSheetByName(config.name);
  if (!sheet) {
    sheet = ss.insertSheet(config.name);
  }
  if (sheet.getLastRow() === 0) {
    styleTemplateSheet(sheet, config.headers);
  }
  return sheet;
}

function ensureAllTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TAB_CONFIG).forEach(function (key) {
    ensureSheet(ss, TAB_CONFIG[key]);
  });
  return ss;
}

function readRowsAsObjects(sheet, headers) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var val = row[c];
      if (typeof val === 'string' && val.length > 1 && val.charAt(0) === "'" && /^[=+\-@\t\r]/.test(val.charAt(1))) {
        val = val.substring(1);
      }
      obj[headers[c]] = val;
    }
    out.push(obj);
  }
  return out;
}

function safeParseJson(str, fallback) {
  try {
    if (!str) return fallback;
    return JSON.parse(String(str));
  } catch (e) {
    return fallback;
  }
}

function writeTable(sheet, headers, records) {
  var maxRows = sheet.getMaxRows();
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  styleTemplateSheet(sheet, headers);
  if (!records || records.length === 0) return;

  var matrix = records.map(function (rec) {
    return headers.map(function (h) {
      return sanitizeCell(rec[h]);
    });
  });
  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function pullFullState(ss) {
  var instRows = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.institution), TAB_CONFIG.institution.headers);
  var instRaw = instRows[0];
  var institution = instRaw
    ? {
        name: String(instRaw.name || ''),
        academicYear: String(instRaw.academicYear || '2026/2027'),
        semester: instRaw.semester === 'Genap' ? 'Genap' : 'Ganjil',
        npsn: String(instRaw.npsn || ''),
        curriculum: String(instRaw.curriculum || 'Kurikulum Merdeka'),
        kkmDefault: Number(instRaw.kkmDefault) || 75,
        logo: instRaw.logo ? String(instRaw.logo) : undefined,
      }
    : null;

  if (!institution) {
    return { empty: true, message: 'Spreadsheet masih kosong. Klik "Kirim Data ke Sheets" terlebih dahulu.' };
  }

  var rawLevels = instRaw && instRaw.gradeLevels ? String(instRaw.gradeLevels) : '';
  var gradeLevels = rawLevels
    ? rawLevels.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
    : undefined;

  var users = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.users), TAB_CONFIG.users.headers).map(function (r) {
    return {
      id: String(r.id),
      name: String(r.name),
      identifier: String(r.identifier),
      email: String(r.email),
      role: String(r.role || 'student'),
      classId: r.classId ? String(r.classId) : undefined,
      specialty: r.specialty ? String(r.specialty) : undefined,
      status: String(r.status || 'Aktif'),
      phone: String(r.phone || '-'),
    };
  });

  var classes = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.classes), TAB_CONFIG.classes.headers).map(function (r) {
    return {
      id: String(r.id),
      name: String(r.name),
      gradeLevel: String(r.gradeLevel || '10'),
      track: String(r.track || ''),
      homeroomTeacherId: String(r.homeroomTeacherId || ''),
      room: String(r.room || ''),
      capacity: Number(r.capacity) || 32,
    };
  });

  var subjects = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.subjects), TAB_CONFIG.subjects.headers).map(function (r) {
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      classId: String(r.classId),
      teacherId: String(r.teacherId),
      credits: Number(r.credits) || 3,
      kkm: Number(r.kkm) || 75,
      schedule: String(r.schedule || ''),
      description: String(r.description || ''),
      coverImage: r.coverImage ? String(r.coverImage) : undefined,
    };
  });

  var modules = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.modules), TAB_CONFIG.modules.headers).map(function (r) {
    return {
      id: String(r.id),
      subjectId: String(r.subjectId),
      chapterNumber: Number(r.chapterNumber) || 1,
      title: String(r.title),
      objective: String(r.objective || ''),
      status: r.status === 'Draf' ? 'Draf' : 'Terbit',
      updatedAt: String(r.updatedAt || ''),
      coverImage: r.coverImage ? String(r.coverImage) : undefined,
      lessons: safeParseJson(r.lessonsJson, []),
    };
  });

  var assignments = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.assignments), TAB_CONFIG.assignments.headers).map(function (r) {
    return {
      id: String(r.id),
      subjectId: String(r.subjectId),
      moduleId: r.moduleId ? String(r.moduleId) : undefined,
      title: String(r.title),
      instructions: String(r.instructions || ''),
      dueDate: String(r.dueDate || ''),
      weightPercent: Number(r.weightPercent) || 20,
      maxScore: Number(r.maxScore) || 100,
      status: String(r.status || 'Aktif'),
      rubric: safeParseJson(r.rubricJson, []),
    };
  });

  var submissions = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.submissions), TAB_CONFIG.submissions.headers).map(function (r) {
    return {
      id: String(r.id),
      assignmentId: String(r.assignmentId),
      studentId: String(r.studentId),
      submittedAt: String(r.submittedAt || ''),
      answerText: String(r.answerText || ''),
      attachmentLink: r.attachmentLink ? String(r.attachmentLink) : undefined,
      status: String(r.status || 'Menunggu'),
      rubricScores: safeParseJson(r.rubricScoresJson, {}),
      finalScore: r.finalScore === '' || r.finalScore === null || r.finalScore === undefined ? undefined : Number(r.finalScore),
      feedback: r.feedback ? String(r.feedback) : undefined,
    };
  });

  var attendance = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.attendance), TAB_CONFIG.attendance.headers).map(function (r) {
    return {
      id: String(r.id),
      date: String(r.date || ''),
      classId: String(r.classId),
      studentId: String(r.studentId),
      status: String(r.status || 'Hadir'),
      note: r.note ? String(r.note) : undefined,
    };
  });

  var announcements = readRowsAsObjects(ensureSheet(ss, TAB_CONFIG.announcements), TAB_CONFIG.announcements.headers).map(function (r) {
    return {
      id: String(r.id),
      title: String(r.title),
      body: String(r.body || ''),
      category: String(r.category || 'Akademik'),
      authorId: String(r.authorId || ''),
      createdAt: String(r.createdAt || ''),
      targetClassId: r.targetClassId ? String(r.targetClassId) : undefined,
      pinned: r.pinned === true || String(r.pinned).toLowerCase() === 'true',
    };
  });

  var payload = {
    institution: institution,
    users: users,
    classes: classes,
    subjects: subjects,
    modules: modules,
    assignments: assignments,
    submissions: submissions,
    attendance: attendance,
    announcements: announcements,
  };
  if (gradeLevels && gradeLevels.length > 0) {
    payload.gradeLevels = gradeLevels;
  }

  return {
    empty: false,
    data: payload,
  };
}

function pushFullState(ss, data) {
  var instRecord = Object.assign({}, data.institution, {
    gradeLevels: Array.isArray(data.gradeLevels) ? data.gradeLevels.join(',') : '',
    logo: data.institution && data.institution.logo ? String(data.institution.logo) : '',
  });
  writeTable(ensureSheet(ss, TAB_CONFIG.institution), TAB_CONFIG.institution.headers, [instRecord]);
  writeTable(ensureSheet(ss, TAB_CONFIG.users), TAB_CONFIG.users.headers, data.users || []);
  writeTable(ensureSheet(ss, TAB_CONFIG.classes), TAB_CONFIG.classes.headers, data.classes || []);
  writeTable(ensureSheet(ss, TAB_CONFIG.subjects), TAB_CONFIG.subjects.headers, data.subjects || []);
  writeTable(
    ensureSheet(ss, TAB_CONFIG.modules),
    TAB_CONFIG.modules.headers,
    (data.modules || []).map(function (m) {
      return {
        id: m.id,
        subjectId: m.subjectId,
        chapterNumber: m.chapterNumber,
        title: m.title,
        objective: m.objective,
        status: m.status,
        updatedAt: m.updatedAt,
        lessonsJson: JSON.stringify(m.lessons || []),
        coverImage: m.coverImage && String(m.coverImage).indexOf('data:') !== 0 ? m.coverImage : '',
      };
    })
  );
  writeTable(
    ensureSheet(ss, TAB_CONFIG.assignments),
    TAB_CONFIG.assignments.headers,
    (data.assignments || []).map(function (a) {
      return {
        id: a.id,
        subjectId: a.subjectId,
        moduleId: a.moduleId || '',
        title: a.title,
        instructions: a.instructions,
        dueDate: a.dueDate,
        weightPercent: a.weightPercent,
        maxScore: a.maxScore,
        status: a.status,
        rubricJson: JSON.stringify(a.rubric || []),
      };
    })
  );
  writeTable(
    ensureSheet(ss, TAB_CONFIG.submissions),
    TAB_CONFIG.submissions.headers,
    (data.submissions || []).map(function (s) {
      return {
        id: s.id,
        assignmentId: s.assignmentId,
        studentId: s.studentId,
        submittedAt: s.submittedAt,
        answerText: s.answerText,
        attachmentLink: s.attachmentLink || '',
        status: s.status,
        rubricScoresJson: JSON.stringify(s.rubricScores || {}),
        finalScore: s.finalScore === undefined ? '' : s.finalScore,
        feedback: s.feedback || '',
      };
    })
  );
  writeTable(ensureSheet(ss, TAB_CONFIG.attendance), TAB_CONFIG.attendance.headers, data.attendance || []);
  writeTable(
    ensureSheet(ss, TAB_CONFIG.announcements),
    TAB_CONFIG.announcements.headers,
    (data.announcements || []).map(function (a) {
      return {
        id: a.id,
        title: a.title,
        body: a.body,
        category: a.category,
        authorId: a.authorId,
        createdAt: a.createdAt,
        targetClassId: a.targetClassId || '',
        pinned: Boolean(a.pinned),
      };
    })
  );
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!isAuthorized(params.secret)) {
    return jsonResponse({ ok: false, error: 'Akses ditolak: token tidak cocok.' });
  }
  var action = params.action || 'ping';
  var ss = ensureAllTabs();

  if (action === 'ping') {
    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      tabs: Object.keys(TAB_CONFIG).map(function (k) { return TAB_CONFIG[k].name; }),
      timestamp: new Date().toISOString(),
    });
  }

  if (action === 'pull') {
    var result = pullFullState(ss);
    return jsonResponse({ ok: true, empty: result.empty, data: result.data, message: result.message });
  }

  return jsonResponse({ ok: false, error: 'Aksi GET tidak dikenal.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!isAuthorized(body.secret)) {
      return jsonResponse({ ok: false, error: 'Akses ditolak: token tidak cocok.' });
    }
    var action = body.action || 'push';
    var ss = ensureAllTabs();

    if (action === 'ping') {
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        tabs: Object.keys(TAB_CONFIG).map(function (k) { return TAB_CONFIG[k].name; }),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'init') {
      formatSemuaTab();
      return jsonResponse({
        ok: true,
        message: 'Template Panduan + 9 tab struktur LMS berhasil disiapkan di Google Sheets.',
        spreadsheetName: ss.getName(),
      });
    }

    if (action === 'pull') {
      var pulled = pullFullState(ss);
      return jsonResponse({ ok: true, empty: pulled.empty, data: pulled.data, message: pulled.message });
    }

    if (action === 'push') {
      if (!body.data || !body.data.institution) {
        return jsonResponse({ ok: false, error: 'Payload data LMS tidak valid.' });
      }
      pushFullState(ss, body.data);
      return jsonResponse({
        ok: true,
        message: 'Seluruh data LMS berhasil disinkronkan ke Google Sheets.',
        spreadsheetName: ss.getName(),
        syncedAt: new Date().toISOString(),
      });
    }

    return jsonResponse({ ok: false, error: 'Aksi POST tidak dikenal.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}
