import ExcelJS from 'exceljs';
import type {
  Announcement,
  Assignment,
  AttendanceRecord,
  ClassRoom,
  InstitutionInfo,
  LMSState,
  LearningModule,
  Subject,
  UserProfile,
} from '../types/lms';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F766E' },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: 'FFFFFFFF' },
  size: 11,
};

const BORDER_STYLE: Partial<ExcelJS.Borders> = {
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = BORDER_STYLE;
  });
}

function autoFitColumns(sheet: ExcelJS.Worksheet, headers: string[]) {
  sheet.columns = headers.map((header) => {
    const isLong =
      header.includes('Json') ||
      header === 'description' ||
      header === 'instructions' ||
      header === 'answerText' ||
      header === 'body' ||
      header === 'objective' ||
      header === 'email';
    return {
      header,
      key: header,
      width: isLong ? 38 : Math.max(16, header.length + 6),
    };
  });
}

export async function downloadExcelTemplate(
  state: LMSState,
  includeData: boolean
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RuangAjar LMS';
  workbook.created = new Date();

  // Tab 0: Panduan singkat pengisian
  const guideSheet = workbook.addWorksheet('Panduan');
  guideSheet.columns = [
    { header: 'Tab', key: 'tab', width: 20 },
    { header: 'Fungsi', key: 'fungsi', width: 42 },
    { header: 'Catatan Pengisian', key: 'catatan', width: 50 },
  ];
  styleHeaderRow(guideSheet);
  const guideRows = [
    ['Institusi', 'Profil sekolah, tahun ajaran, semester, KKM, & tingkat', 'Cukup 1 baris data. gradeLevels dipisah koma (misal: 10,11,12).'],
    ['Pengguna', 'Data Admin, Guru, dan Siswa', 'Kolom role: admin, teacher, atau student.'],
    ['Kelas', 'Rombongan belajar / kelas aktif', 'Kolom gradeLevel bebas (misal: 10, 11, 12, X, XI, XII, atau 7–9).'],
    ['MataPelajaran', 'Daftar mata pelajaran per kelas', 'classId dan teacherId harus sesuai tab Kelas & Pengguna.'],
    ['Modul', 'Bab & aktivitas materi belajar', 'lessonsJson berisi array JSON daftar aktivitas (opsional).'],
    ['Tugas', 'Daftar tugas & rubrik penilaian', 'rubricJson berisi array JSON kriteria rubrik.'],
    ['Pengumpulan', 'Jawaban & nilai tugas siswa', 'status: Menunggu, Dinilai, Terlambat, atau Revisi.'],
    ['Presensi', 'Kehadiran harian siswa', 'date format YYYY-MM-DD; status: Hadir, Izin, Sakit, Alpha.'],
    ['Pengumuman', 'Informasi resmi sekolah', 'category: Akademik, Ujian, Kegiatan, Sistem; pinned: TRUE/FALSE.'],
  ];
  guideRows.forEach((r) => guideSheet.addRow({ tab: r[0], fungsi: r[1], catatan: r[2] }));

  // Tab 1: Institusi
  const instHeaders = ['name', 'academicYear', 'semester', 'npsn', 'curriculum', 'kkmDefault', 'gradeLevels', 'logo'];
  const instSheet = workbook.addWorksheet('Institusi');
  autoFitColumns(instSheet, instHeaders);
  styleHeaderRow(instSheet);
  if (includeData) {
    instSheet.addRow({
      ...state.institution,
      logo:
        state.institution.logo && !state.institution.logo.startsWith('data:')
          ? state.institution.logo
          : '',
      gradeLevels: (state.gradeLevels && state.gradeLevels.length > 0
        ? state.gradeLevels
        : ['10', '11', '12']
      ).join(','),
    });
  } else {
    instSheet.addRow({
      name: 'YP SANUDIN PANGKALAN BALAI',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      npsn: '20100001',
      curriculum: 'Kurikulum Merdeka',
      kkmDefault: 75,
      gradeLevels: '10,11,12',
      logo: '',
    });
  }

  // Tab 2: Pengguna
  const userHeaders = ['id', 'name', 'identifier', 'email', 'role', 'classId', 'specialty', 'status', 'phone'];
  const userSheet = workbook.addWorksheet('Pengguna');
  autoFitColumns(userSheet, userHeaders);
  styleHeaderRow(userSheet);
  if (includeData) {
    state.users.forEach((u) => userSheet.addRow(u));
  } else {
    userSheet.addRow({
      id: 'usr-admin-1',
      name: 'Nama Admin',
      identifier: '198001012005011001',
      email: 'admin@sekolah.sch.id',
      role: 'admin',
      classId: '',
      specialty: 'Wakil Kurikulum',
      status: 'Aktif',
      phone: '0812-0000-0001',
    });
    userSheet.addRow({
      id: 'usr-tchr-1',
      name: 'Nama Guru',
      identifier: '198501012010012001',
      email: 'guru@sekolah.sch.id',
      role: 'teacher',
      classId: 'cls-10a',
      specialty: 'Matematika',
      status: 'Aktif',
      phone: '0812-0000-0002',
    });
    userSheet.addRow({
      id: 'usr-stu-1',
      name: 'Nama Siswa',
      identifier: '0090000001',
      email: 'siswa@sekolah.sch.id',
      role: 'student',
      classId: 'cls-10a',
      specialty: '',
      status: 'Aktif',
      phone: '0812-0000-0003',
    });
  }

  // Tab 3: Kelas
  const classHeaders = ['id', 'name', 'gradeLevel', 'track', 'homeroomTeacherId', 'room', 'capacity'];
  const classSheet = workbook.addWorksheet('Kelas');
  autoFitColumns(classSheet, classHeaders);
  styleHeaderRow(classSheet);
  if (includeData) {
    state.classes.forEach((c) => classSheet.addRow(c));
  } else {
    classSheet.addRow({
      id: 'cls-10a',
      name: 'X Fase E-1',
      gradeLevel: '10',
      track: 'Sains & Teknologi',
      homeroomTeacherId: 'usr-tchr-1',
      room: 'Gedung A · R.101',
      capacity: 32,
    });
  }

  // Tab 4: MataPelajaran
  const subHeaders = ['id', 'code', 'name', 'classId', 'teacherId', 'credits', 'kkm', 'schedule', 'description', 'coverImage'];
  const subSheet = workbook.addWorksheet('MataPelajaran');
  autoFitColumns(subSheet, subHeaders);
  styleHeaderRow(subSheet);
  if (includeData) {
    state.subjects.forEach((s) => subSheet.addRow(s));
  } else {
    subSheet.addRow({
      id: 'sub-mtk',
      code: 'MAT-10',
      name: 'Matematika',
      classId: 'cls-10a',
      teacherId: 'usr-tchr-1',
      credits: 4,
      kkm: 75,
      schedule: 'Senin 07:30 · Rabu 09:15',
      description: 'Deskripsi singkat capaian pembelajaran mata pelajaran.',
      coverImage: '',
    });
  }

  // Tab 5: Modul
  const modHeaders = ['id', 'subjectId', 'chapterNumber', 'title', 'objective', 'status', 'updatedAt', 'lessonsJson'];
  const modSheet = workbook.addWorksheet('Modul');
  autoFitColumns(modSheet, modHeaders);
  styleHeaderRow(modSheet);
  if (includeData) {
    state.modules.forEach((m) =>
      modSheet.addRow({
        id: m.id,
        subjectId: m.subjectId,
        chapterNumber: m.chapterNumber,
        title: m.title,
        objective: m.objective,
        status: m.status,
        updatedAt: m.updatedAt,
        lessonsJson: JSON.stringify(m.lessons),
      })
    );
  } else {
    modSheet.addRow({
      id: 'mod-1',
      subjectId: 'sub-mtk',
      chapterNumber: 1,
      title: 'Judul Bab 1',
      objective: 'Tujuan pembelajaran bab ini.',
      status: 'Terbit',
      updatedAt: '2026-12-22',
      lessonsJson: '[]',
    });
  }

  // Tab 6: Tugas
  const asgHeaders = ['id', 'subjectId', 'moduleId', 'title', 'instructions', 'dueDate', 'weightPercent', 'maxScore', 'status', 'rubricJson'];
  const asgSheet = workbook.addWorksheet('Tugas');
  autoFitColumns(asgSheet, asgHeaders);
  styleHeaderRow(asgSheet);
  if (includeData) {
    state.assignments.forEach((a) =>
      asgSheet.addRow({
        id: a.id,
        subjectId: a.subjectId,
        moduleId: a.moduleId ?? '',
        title: a.title,
        instructions: a.instructions,
        dueDate: a.dueDate,
        weightPercent: a.weightPercent,
        maxScore: a.maxScore,
        status: a.status,
        rubricJson: JSON.stringify(a.rubric),
      })
    );
  } else {
    asgSheet.addRow({
      id: 'asg-1',
      subjectId: 'sub-mtk',
      moduleId: 'mod-1',
      title: 'Judul Tugas 1',
      instructions: 'Instruksi pengerjaan tugas.',
      dueDate: '2026-12-30',
      weightPercent: 25,
      maxScore: 100,
      status: 'Aktif',
      rubricJson: JSON.stringify([
        { id: 'r1', label: 'Pemahaman Konsep', description: 'Ketepatan materi', weightPercent: 50 },
        { id: 'r2', label: 'Kerapian', description: 'Penyajian rapi', weightPercent: 50 },
      ]),
    });
  }

  // Tab 7: Pengumpulan
  const submHeaders = ['id', 'assignmentId', 'studentId', 'submittedAt', 'answerText', 'attachmentLink', 'status', 'rubricScoresJson', 'finalScore', 'feedback'];
  const submSheet = workbook.addWorksheet('Pengumpulan');
  autoFitColumns(submSheet, submHeaders);
  styleHeaderRow(submSheet);
  if (includeData) {
    state.submissions.forEach((s) =>
      submSheet.addRow({
        id: s.id,
        assignmentId: s.assignmentId,
        studentId: s.studentId,
        submittedAt: s.submittedAt,
        answerText: s.answerText,
        attachmentLink: s.attachmentLink ?? '',
        status: s.status,
        rubricScoresJson: JSON.stringify(s.rubricScores),
        finalScore: s.finalScore ?? '',
        feedback: s.feedback ?? '',
      })
    );
  } else {
    submSheet.addRow({
      id: 'subm-1',
      assignmentId: 'asg-1',
      studentId: 'usr-stu-1',
      submittedAt: '2026-12-22',
      answerText: 'Ringkasan jawaban siswa.',
      attachmentLink: '',
      status: 'Menunggu',
      rubricScoresJson: '{}',
      finalScore: '',
      feedback: '',
    });
  }

  // Tab 8: Presensi
  const attHeaders = ['id', 'date', 'classId', 'studentId', 'status', 'note'];
  const attSheet = workbook.addWorksheet('Presensi');
  autoFitColumns(attSheet, attHeaders);
  styleHeaderRow(attSheet);
  if (includeData) {
    state.attendance.forEach((a) => attSheet.addRow(a));
  } else {
    attSheet.addRow({
      id: 'att-1',
      date: '2026-12-22',
      classId: 'cls-10a',
      studentId: 'usr-stu-1',
      status: 'Hadir',
      note: '',
    });
  }

  // Tab 9: Pengumuman
  const annHeaders = ['id', 'title', 'body', 'category', 'authorId', 'createdAt', 'targetClassId', 'pinned'];
  const annSheet = workbook.addWorksheet('Pengumuman');
  autoFitColumns(annSheet, annHeaders);
  styleHeaderRow(annSheet);
  if (includeData) {
    state.announcements.forEach((a) =>
      annSheet.addRow({
        id: a.id,
        title: a.title,
        body: a.body,
        category: a.category,
        authorId: a.authorId,
        createdAt: a.createdAt,
        targetClassId: a.targetClassId ?? '',
        pinned: Boolean(a.pinned),
      })
    );
  } else {
    annSheet.addRow({
      id: 'ann-1',
      title: 'Judul Pengumuman',
      body: 'Isi pengumuman akademik.',
      category: 'Akademik',
      authorId: 'usr-admin-1',
      createdAt: '2026-12-22',
      targetClassId: '',
      pinned: true,
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = includeData
    ? `ruangajar-lms-data-${state.institution.academicYear.replace('/', '-')}.xlsx`
    : 'template-database-ruangajar-lms.xlsx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text;
    if ('result' in val && val.result !== undefined) return String(val.result);
    if (val instanceof Date) return val.toISOString().slice(0, 10);
    return '';
  }
  return String(val).trim();
}

function sheetToObjects(sheet?: ExcelJS.Worksheet): Record<string, string>[] {
  if (!sheet || sheet.rowCount <= 1) return [];
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[colNumber] = cellToString(cell.value);
  });
  const rows: Record<string, string>[] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const obj: Record<string, string> = {};
    let hasData = false;
    headers.forEach((h, colNumber) => {
      if (!h) return;
      const val = cellToString(row.getCell(colNumber).value);
      if (val) hasData = true;
      obj[h] = val;
    });
    if (hasData) rows.push(obj);
  }
  return rows;
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function importExcelToState(file: File, fallback: LMSState): Promise<LMSState> {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const instRows = sheetToObjects(workbook.getWorksheet('Institusi'));
  const userRows = sheetToObjects(workbook.getWorksheet('Pengguna'));
  const classRows = sheetToObjects(workbook.getWorksheet('Kelas'));
  const subRows = sheetToObjects(workbook.getWorksheet('MataPelajaran'));
  const modRows = sheetToObjects(workbook.getWorksheet('Modul'));
  const asgRows = sheetToObjects(workbook.getWorksheet('Tugas'));
  const submRows = sheetToObjects(workbook.getWorksheet('Pengumpulan'));
  const attRows = sheetToObjects(workbook.getWorksheet('Presensi'));
  const annRows = sheetToObjects(workbook.getWorksheet('Pengumuman'));

  if (instRows.length === 0 && userRows.length === 0 && classRows.length === 0) {
    throw new Error('File Excel tidak memiliki data yang sesuai dengan 9 tab RuangAjar LMS.');
  }

  const institution: InstitutionInfo = instRows[0]
    ? {
        name: instRows[0].name || fallback.institution.name,
        academicYear: instRows[0].academicYear || fallback.institution.academicYear,
        semester: instRows[0].semester === 'Genap' ? 'Genap' : 'Ganjil',
        npsn: instRows[0].npsn || fallback.institution.npsn,
        curriculum: instRows[0].curriculum || fallback.institution.curriculum,
        kkmDefault: Number(instRows[0].kkmDefault) || fallback.institution.kkmDefault,
        logo: instRows[0].logo || fallback.institution.logo,
      }
    : fallback.institution;

  const parsedGradeLevels = instRows[0]?.gradeLevels
    ? instRows[0].gradeLevels
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  const gradeLevels =
    parsedGradeLevels && parsedGradeLevels.length > 0
      ? parsedGradeLevels
      : fallback.gradeLevels;

  const users: UserProfile[] =
    userRows.length > 0
      ? userRows.map((r, i) => ({
          id: r.id || `usr-xls-${i}`,
          name: r.name || 'Tanpa Nama',
          identifier: r.identifier || `000${i}`,
          email: r.email || `user${i}@sekolah.sch.id`,
          role: r.role === 'admin' || r.role === 'teacher' ? r.role : 'student',
          classId: r.classId || undefined,
          specialty: r.specialty || undefined,
          status: r.status === 'Cuti' || r.status === 'Alumni' ? r.status : 'Aktif',
          phone: r.phone || '-',
        }))
      : fallback.users;

  const classes: ClassRoom[] =
    classRows.length > 0
      ? classRows.map((r, i) => ({
          id: r.id || `cls-xls-${i}`,
          name: r.name || `Kelas ${i + 1}`,
          gradeLevel: (r.gradeLevel || '10').trim(),
          track: r.track || 'Umum',
          homeroomTeacherId: r.homeroomTeacherId || '',
          room: r.room || '-',
          capacity: Number(r.capacity) || 32,
        }))
      : fallback.classes;

  const subjects: Subject[] =
    subRows.length > 0
      ? subRows.map((r, i) => ({
          id: r.id || `sub-xls-${i}`,
          code: r.code || `MAP-${i + 1}`,
          name: r.name || `Mata Pelajaran ${i + 1}`,
          classId: r.classId || classes[0]?.id || '',
          teacherId: r.teacherId || '',
          credits: Number(r.credits) || 3,
          kkm: Number(r.kkm) || institution.kkmDefault,
          schedule: r.schedule || '-',
          description: r.description || '',
          coverImage: r.coverImage || undefined,
        }))
      : fallback.subjects;

  const modules: LearningModule[] = modRows.map((r, i) => ({
    id: r.id || `mod-xls-${i}`,
    subjectId: r.subjectId || subjects[0]?.id || '',
    chapterNumber: Number(r.chapterNumber) || i + 1,
    title: r.title || `Bab ${i + 1}`,
    objective: r.objective || '',
    status: r.status === 'Draf' ? 'Draf' : 'Terbit',
    updatedAt: r.updatedAt || '2026-12-22',
    lessons: parseJsonSafe(r.lessonsJson, []),
  }));

  const assignments: Assignment[] = asgRows.map((r, i) => ({
    id: r.id || `asg-xls-${i}`,
    subjectId: r.subjectId || subjects[0]?.id || '',
    moduleId: r.moduleId || undefined,
    title: r.title || `Tugas ${i + 1}`,
    instructions: r.instructions || '',
    dueDate: r.dueDate || '2026-12-30',
    weightPercent: Number(r.weightPercent) || 20,
    maxScore: Number(r.maxScore) || 100,
    status: r.status === 'Ditutup' || r.status === 'Draf' ? r.status : 'Aktif',
    rubric: parseJsonSafe(r.rubricJson, []),
  }));

  const submissions = submRows.map((r, i) => ({
    id: r.id || `subm-xls-${i}`,
    assignmentId: r.assignmentId || '',
    studentId: r.studentId || '',
    submittedAt: r.submittedAt || '2026-12-22',
    answerText: r.answerText || '',
    attachmentLink: r.attachmentLink || undefined,
    status: (r.status === 'Dinilai' || r.status === 'Terlambat' || r.status === 'Revisi'
      ? r.status
      : 'Menunggu') as 'Dinilai' | 'Menunggu' | 'Terlambat' | 'Revisi',
    rubricScores: parseJsonSafe<Record<string, number>>(r.rubricScoresJson, {}),
    finalScore: r.finalScore ? Number(r.finalScore) : undefined,
    feedback: r.feedback || undefined,
  }));

  const attendance: AttendanceRecord[] = attRows.map((r, i) => ({
    id: r.id || `att-xls-${i}`,
    date: r.date || '2026-12-22',
    classId: r.classId || '',
    studentId: r.studentId || '',
    status:
      r.status === 'Izin' || r.status === 'Sakit' || r.status === 'Alpha'
        ? r.status
        : 'Hadir',
    note: r.note || undefined,
  }));

  const announcements: Announcement[] = annRows.map((r, i) => ({
    id: r.id || `ann-xls-${i}`,
    title: r.title || 'Pengumuman',
    body: r.body || '',
    category:
      r.category === 'Ujian' || r.category === 'Kegiatan' || r.category === 'Sistem'
        ? r.category
        : 'Akademik',
    authorId: r.authorId || '',
    createdAt: r.createdAt || '2026-12-22',
    targetClassId: r.targetClassId || undefined,
    pinned: r.pinned.toLowerCase() === 'true',
  }));

  return {
    institution,
    ...(gradeLevels && gradeLevels.length > 0 ? { gradeLevels } : {}),
    users,
    classes,
    subjects,
    modules: modRows.length > 0 ? modules : fallback.modules,
    assignments: asgRows.length > 0 ? assignments : fallback.assignments,
    submissions: submRows.length > 0 ? submissions : fallback.submissions,
    attendance: attRows.length > 0 ? attendance : fallback.attendance,
    announcements: annRows.length > 0 ? announcements : fallback.announcements,
  };
}
