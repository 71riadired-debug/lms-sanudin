/**
 * RuangAjar LMS — Google Apps Script Backend for Google Sheets Database
 *
 * Cara Pasang:
 * 1. Buat Google Spreadsheet baru.
 * 2. Klik menu Ekstensi -> Apps Script.
 * 3. Hapus kode bawaan, tempel seluruh kode ini ke Code.gs, lalu simpan.
 * 4. (Direkomendasikan) Buka Pengaturan Proyek -> Properti Skrip, tambahkan:
 *      Nama: LMS_SYNC_SECRET
 *      Nilai: (buat kata sandi acak yang sama dengan APPS_SCRIPT_SECRET di Vercel/AI Studio)
 * 5. Klik Terapkan -> Deployment Baru -> Jenis: Aplikasi Web
 *      - Jalankan sebagai: Saya (pemilik Spreadsheet)
 *      - Yang memiliki akses: Siapa saja
 * 6. Salin URL Aplikasi Web (.../exec) ke variabel APPS_SCRIPT_URL di Vercel & AI Studio.
 */

const TAB_CONFIG = {
  institution: {
    name: 'Institusi',
    headers: ['name', 'academicYear', 'semester', 'npsn', 'curriculum', 'kkmDefault'],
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
    headers: ['id', 'subjectId', 'chapterNumber', 'title', 'objective', 'status', 'updatedAt', 'lessonsJson'],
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
    sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);
    sheet.getRange(1, 1, 1, config.headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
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
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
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
  var institution = instRows[0]
    ? {
        name: String(instRows[0].name || ''),
        academicYear: String(instRows[0].academicYear || '2026/2027'),
        semester: instRows[0].semester === 'Genap' ? 'Genap' : 'Ganjil',
        npsn: String(instRows[0].npsn || ''),
        curriculum: String(instRows[0].curriculum || 'Kurikulum Merdeka'),
        kkmDefault: Number(instRows[0].kkmDefault) || 75,
      }
    : null;

  if (!institution) {
    return { empty: true, message: 'Spreadsheet masih kosong. Klik "Kirim Data ke Sheets" terlebih dahulu.' };
  }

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

  return {
    empty: false,
    data: {
      institution: institution,
      users: users,
      classes: classes,
      subjects: subjects,
      modules: modules,
      assignments: assignments,
      submissions: submissions,
      attendance: attendance,
      announcements: announcements,
    },
  };
}

function pushFullState(ss, data) {
  writeTable(ensureSheet(ss, TAB_CONFIG.institution), TAB_CONFIG.institution.headers, [data.institution]);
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
      return jsonResponse({
        ok: true,
        message: '9 tab struktur LMS berhasil disiapkan di Google Sheets.',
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
