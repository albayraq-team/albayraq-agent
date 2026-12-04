import type {
  BuildArtifact,
  BuildPreferences,
  ElectricalArtifact,
  ExportFormat,
  PrintSettings,
  ProjectSummary,
  RobotIdentification,
  RobotType,
  TargetPlatform,
  Difficulty,
} from '@/src/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const json = (await res.json()) as { detail?: string };
      if (json.detail) detail = json.detail;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

export const api = {
  identifyRobot(description: string): Promise<RobotIdentification> {
    return request('/api/v1/intent/identify', {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
  },
  listProjects(): Promise<{ items: ProjectSummary[]; total: number }> {
    return request('/api/v1/projects');
  },
  getProject(id: string): Promise<ProjectSummary> {
    return request(`/api/v1/projects/${id}`);
  },
  createProject(payload: {
    name: string;
    description: string;
    robot_type: RobotType;
    difficulty: Difficulty;
    target_platform: TargetPlatform;
    budget_max_jod?: number;
  }): Promise<ProjectSummary> {
    return request('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  savePreferences(projectId: string, prefs: BuildPreferences): Promise<BuildPreferences> {
    return request(`/api/v1/projects/${projectId}/preferences`, {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },
  runBuild(projectId: string, force = false): Promise<BuildArtifact> {
    return request(`/api/v1/projects/${projectId}/build`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },
  getBuild(projectId: string): Promise<BuildArtifact> {
    return request(`/api/v1/projects/${projectId}/build`);
  },
  getElectrical(projectId: string): Promise<ElectricalArtifact> {
    return request(`/api/v1/projects/${projectId}/electrical`);
  },
  updatePrintSettings(projectId: string, settings: PrintSettings): Promise<BuildArtifact> {
    return request(`/api/v1/projects/${projectId}/print-settings`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  },
  exportUrl(projectId: string, format: ExportFormat): string {
    return `/api/v1/projects/${projectId}/electrical/export/${format}`;
  },
};
