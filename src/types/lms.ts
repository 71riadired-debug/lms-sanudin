export type Role = 'admin' | 'teacher' | 'student';

export type NavSection =
  | 'overview'
  | 'structure'
  | 'classes'
  | 'modules'
  | 'assignments'
  | 'users'
  | 'attendance'
  | 'announcements'
  | 'sheets';

export interface InstitutionInfo {
  name: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  npsn: string;
  curriculum: string;
  kkmDefault: number;
  logo?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  identifier: string; // NIP or NISN
  email: string;
  role: Role;
  classId?: string; // For students (or homeroom for teachers)
  specialty?: string; // For teachers
  status: 'Aktif' | 'Cuti' | 'Alumni';
  phone: string;
}

export interface ClassRoom {
  id: string;
  name: string; // e.g., "X MIPA 1"
  gradeLevel: string;
  track: string; // e.g., "Matematika & Sains"
  homeroomTeacherId: string;
  room: string;
  capacity: number;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  classId: string;
  teacherId: string;
  credits: number; // JP per minggu
  kkm: number;
  schedule: string;
  description: string;
  coverImage?: string;
}

export type LessonType = 'Bacaan' | 'Video' | 'Praktikum' | 'Diskusi' | 'Kuis';

export interface LessonItem {
  id: string;
  title: string;
  type: LessonType;
  durationMinutes: number;
  content: string;
  resourceLabel?: string;
  imageUrl?: string;
  completedByStudentIds: string[];
}

export interface LearningModule {
  id: string;
  subjectId: string;
  chapterNumber: number;
  title: string;
  objective: string;
  status: 'Terbit' | 'Draf';
  updatedAt: string;
  coverImage?: string;
  lessons: LessonItem[];
}

export interface RubricCriterion {
  id: string;
  label: string;
  description: string;
  weightPercent: number; // Sums to 100
}

export interface SubmissionAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  submittedAt: string;
  answerText: string;
  attachmentLink?: string;
  attachmentFiles?: SubmissionAttachment[];
  status: 'Dinilai' | 'Menunggu' | 'Terlambat' | 'Revisi';
  rubricScores: Record<string, number>; // criterionId -> 1..4
  finalScore?: number; // 0..100
  feedback?: string;
}

export interface Assignment {
  id: string;
  subjectId: string;
  moduleId?: string;
  title: string;
  instructions: string;
  dueDate: string; // YYYY-MM-DD
  weightPercent: number;
  maxScore: number;
  status: 'Aktif' | 'Ditutup' | 'Draf';
  rubric: RubricCriterion[];
}

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha';

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  classId: string;
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: 'Akademik' | 'Ujian' | 'Kegiatan' | 'Sistem';
  authorId: string;
  createdAt: string; // YYYY-MM-DD
  targetClassId?: string; // undefined = Semua kelas
  pinned: boolean;
}

export interface LMSState {
  institution: InstitutionInfo;
  gradeLevels?: string[];
  users: UserProfile[];
  classes: ClassRoom[];
  subjects: Subject[];
  modules: LearningModule[];
  assignments: Assignment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  announcements: Announcement[];
}

export interface AuthAccount {
  userId: string;
  email: string;
  salt: string;
  passwordHash: string;
  lastLoginAt?: string;
}

export interface UserSession {
  userId: string;
  loggedInAt: string;
}
