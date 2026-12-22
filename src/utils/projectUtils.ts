import type { Project, ProjectColorId } from '../types/chat';

export const PROJECTS_KEY = 'mariana_projects_v1';
export const CHAT_PROJECTS_KEY = 'mariana_chat_projects_v1';

export const PROJECT_COLOR_OPTIONS: Array<{
  id: ProjectColorId;
  dotClass: string;
  label: string;
}> = [
  { id: 'slate', dotClass: 'bg-slate-500', label: 'Slate' },
  { id: 'sky', dotClass: 'bg-sky-500', label: 'Sky' },
  { id: 'emerald', dotClass: 'bg-emerald-500', label: 'Emerald' },
  { id: 'amber', dotClass: 'bg-amber-500', label: 'Amber' },
  { id: 'violet', dotClass: 'bg-violet-500', label: 'Violet' },
  { id: 'rose', dotClass: 'bg-rose-500', label: 'Rose' },
];

const VALID_COLORS = new Set<ProjectColorId>(
  PROJECT_COLOR_OPTIONS.map((c) => c.id)
);

export function getProjectDotClass(color: ProjectColorId): string {
  return PROJECT_COLOR_OPTIONS.find((c) => c.id === color)?.dotClass ?? 'bg-slate-500';
}

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is Project =>
          Boolean(p) &&
          typeof (p as Project).id === 'string' &&
          typeof (p as Project).name === 'string'
      )
      .map((p) => ({
        id: p.id,
        name: p.name.trim().slice(0, 60),
        instructions:
          typeof p.instructions === 'string' ? p.instructions.slice(0, 2000) : '',
        color: VALID_COLORS.has(p.color) ? p.color : 'sky',
        createdAt:
          typeof p.createdAt === 'number' && Number.isFinite(p.createdAt)
            ? p.createdAt
            : Date.now(),
        updatedAt:
          typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt)
            ? p.updatedAt
            : Date.now(),
      }))
      .filter((p) => p.name.length > 0)
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects.slice(0, 40)));
  } catch {
    // Ignore
  }
}

export function loadChatProjectMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CHAT_PROJECTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveChatProjectMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(CHAT_PROJECTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}
