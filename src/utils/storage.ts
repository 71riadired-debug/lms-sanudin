import type { LMSState, RubricCriterion } from '../types/lms';

const STORAGE_KEY = 'ruangajar_lms_state_v1';

export function loadLMSState(fallback: LMSState): LMSState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LMSState>;
    if (
      !parsed ||
      !parsed.institution ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.classes) ||
      !Array.isArray(parsed.subjects) ||
      !Array.isArray(parsed.modules) ||
      !Array.isArray(parsed.assignments) ||
      !Array.isArray(parsed.submissions) ||
      !Array.isArray(parsed.attendance) ||
      !Array.isArray(parsed.announcements)
    ) {
      return fallback;
    }
    return parsed as LMSState;
  } catch {
    return fallback;
  }
}

export function saveLMSState(state: LMSState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearLMSState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function calcRubricScore(
  rubric: RubricCriterion[],
  scores: Record<string, number>,
  maxScore = 100
): number {
  const totalWeight = rubric.reduce((sum, r) => sum + r.weightPercent, 0);
  if (totalWeight <= 0) return 0;
  const weightedSum = rubric.reduce((sum, r) => {
    const level = Math.min(4, Math.max(0, scores[r.id] ?? 0));
    return sum + (level / 4) * r.weightPercent;
  }, 0);
  return Math.round((weightedSum / totalWeight) * maxScore);
}

export function calcPredicate(score: number): { label: string; desc: string } {
  if (score >= 90) return { label: 'A', desc: 'Sangat Baik' };
  if (score >= 80) return { label: 'B', desc: 'Baik' };
  if (score >= 75) return { label: 'C', desc: 'Cukup' };
  return { label: 'D', desc: 'Perlu Bimbingan' };
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const day = Number(parts[2]);
  const monthIdx = Number(parts[1]) - 1;
  const year = parts[0];
  if (Number.isNaN(day) || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${months[monthIdx]} ${year}`;
}

export function downloadJSON(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadCSV(rows: string[][], filename: string): void {
  const csvContent = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const DEFAULT_GRADE_LEVELS: string[] = ['10', '11', '12'];

export function getGradeLevels(state: Pick<LMSState, 'gradeLevels' | 'classes'>): string[] {
  const base =
    state.gradeLevels && state.gradeLevels.length > 0
      ? state.gradeLevels
      : DEFAULT_GRADE_LEVELS;
  const result: string[] = [];
  for (const level of base) {
    const trimmed = level.trim();
    if (trimmed && !result.includes(trimmed)) {
      result.push(trimmed);
    }
  }
  for (const cls of state.classes) {
    const trimmed = cls.gradeLevel.trim();
    if (trimmed && !result.includes(trimmed)) {
      result.push(trimmed);
    }
  }
  return result.length > 0 ? result : [...DEFAULT_GRADE_LEVELS];
}
