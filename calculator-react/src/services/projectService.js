// src/services/projectService.js
import { getApiBaseUrl, getAuthToken } from '../utils/api';

const PROJECTS_CACHE_KEY = 'bg_user_projects_v1';
const ACTIVE_PROJECT_KEY = 'bg_active_project_v1';

function buildHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Token ${token}`;
  }
  return headers;
}

/**
 * Normalize a UserProject record so both backend (`title`, `facility_location`)
 * and frontend (`name`, `location`) field aliases are always available.
 */
export function normalizeProject(proj) {
  if (!proj || typeof proj !== 'object') return null;
  const resolvedName = proj.name ?? proj.title ?? '';
  const resolvedLocation = proj.location ?? proj.facility_location ?? '';
  return {
    ...proj,
    id: proj.id,
    title: proj.title ?? resolvedName,
    name: resolvedName,
    client_name: proj.client_name ?? '',
    facility_location: proj.facility_location ?? resolvedLocation,
    location: resolvedLocation,
    description: proj.description ?? '',
  };
}

function readLocalProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeProject).filter(Boolean) : [];
  } catch (e) {
    console.warn('[projectService] Failed to read cached projects:', e);
    return [];
  }
}

function writeLocalProjects(projects) {
  try {
    localStorage.setItem(PROJECTS_CACHE_KEY, JSON.stringify(projects));
  } catch (e) {
    console.warn('[projectService] Failed to cache projects:', e);
  }
}

/**
 * Fetch saved UserProjects from /api/v1/calculator/projects/ with localStorage fallback.
 */
export async function getProjects() {
  const url = `${getApiBaseUrl()}/api/v1/calculator/projects/`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: buildHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const rawList = Array.isArray(data) ? data : (data.results || []);
      const normalized = rawList.map(normalizeProject).filter(Boolean);
      writeLocalProjects(normalized);
      return normalized;
    }
  } catch (err) {
    console.warn('[projectService] Network error on getProjects, using localStorage:', err);
  }
  return readLocalProjects();
}

/**
 * Create a new UserProject via POST /api/v1/calculator/projects/ (with offline local fallback).
 */
export async function createProject({
  name,
  title,
  client_name = '',
  location = '',
  facility_location = '',
  description = '',
} = {}) {
  const resolvedName = String(name ?? title ?? '').trim();
  const resolvedClient = String(client_name ?? '').trim();
  const resolvedLocation = String(location ?? facility_location ?? '').trim();
  const resolvedDescription = String(description ?? '').trim();

  if (!resolvedName) {
    throw new Error('Project name is required.');
  }

  const payload = {
    title: resolvedName,
    client_name: resolvedClient,
    facility_location: resolvedLocation,
  };

  const url = `${getApiBaseUrl()}/api/v1/calculator/projects/`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created = normalizeProject({
        ...(await res.json()),
        description: resolvedDescription,
      });
      const existing = readLocalProjects().filter((p) => String(p.id) !== String(created.id));
      writeLocalProjects([created, ...existing]);
      return created;
    }
  } catch (err) {
    console.warn('[projectService] Network error on createProject, saving locally:', err);
  }

  // Offline / fallback local creation
  const now = new Date().toISOString();
  const localProject = normalizeProject({
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: resolvedName,
    name: resolvedName,
    client_name: resolvedClient,
    facility_location: resolvedLocation,
    location: resolvedLocation,
    description: resolvedDescription,
    created_at: now,
    updated_at: now,
    _local: true,
  });

  const existing = readLocalProjects();
  writeLocalProjects([localProject, ...existing]);
  return localProject;
}

/**
 * Retrieve the currently selected active project from localStorage.
 */
export function getActiveProject() {
  try {
    const raw = localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (!raw) return null;
    return normalizeProject(JSON.parse(raw));
  } catch (e) {
    console.warn('[projectService] Failed to read active project:', e);
    return null;
  }
}

/**
 * Persist the active project in localStorage and broadcast cross-module change event.
 */
export function setActiveProject(proj) {
  const normalized = proj ? normalizeProject(proj) : null;
  try {
    if (normalized) {
      localStorage.setItem(ACTIVE_PROJECT_KEY, JSON.stringify(normalized));
    } else {
      localStorage.removeItem(ACTIVE_PROJECT_KEY);
    }
  } catch (e) {
    console.warn('[projectService] Failed to save active project:', e);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bg_active_project_changed', { detail: normalized }));
  }
  return normalized;
}

export const projectService = {
  getProjects,
  createProject,
  getActiveProject,
  setActiveProject,
  normalizeProject,
};

export default projectService;
