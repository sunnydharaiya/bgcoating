// src/components/ProjectContextBar.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { FolderKanban, Plus, Check, X, Sparkles, MapPin, Building2 } from 'lucide-react';
import {
  getProjects,
  createProject,
  getActiveProject,
  setActiveProject,
} from '../services/projectService';

/**
 * Compact CoatingOS banner for linking and applying a shared UserProject
 * across Coating Procedure, Unit Rate Estimation, and Inspection Reporting.
 */
export default function ProjectContextBar({ onApplyProject, className = '' }) {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState(() => {
    const active = getActiveProject();
    return active?.id !== undefined && active?.id !== null ? String(active.id) : '';
  });
  const [loading, setLoading] = useState(false);

  // Quick-create popover state
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [draft, setDraft] = useState({ name: '', client_name: '', location: '' });

  // Brief feedback after clicking "Apply to Form"
  const [appliedFlash, setAppliedFlash] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getProjects();
      setProjects(list);
      const active = getActiveProject();
      if (active && list.some((p) => String(p.id) === String(active.id))) {
        setSelectedId(String(active.id));
      } else if (active && active.id) {
        // Keep active project in list if it was created locally/elsewhere
        setProjects((prev) =>
          prev.some((p) => String(p.id) === String(active.id)) ? prev : [active, ...prev]
        );
        setSelectedId(String(active.id));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // Listen for cross-module active project changes
  useEffect(() => {
    const handleActiveChange = (e) => {
      const proj = e.detail;
      if (proj && proj.id !== undefined && proj.id !== null) {
        setSelectedId(String(proj.id));
        setProjects((prev) =>
          prev.some((p) => String(p.id) === String(proj.id)) ? prev : [proj, ...prev]
        );
      } else {
        setSelectedId('');
      }
    };
    window.addEventListener('bg_active_project_changed', handleActiveChange);
    return () => window.removeEventListener('bg_active_project_changed', handleActiveChange);
  }, []);

  const selectedProject = projects.find((p) => String(p.id) === String(selectedId)) || null;

  const handleSelectChange = (e) => {
    const nextId = e.target.value;
    setSelectedId(nextId);
    const found = projects.find((p) => String(p.id) === String(nextId)) || null;
    setActiveProject(found);
  };

  const handleApply = () => {
    if (!selectedProject) return;
    setActiveProject(selectedProject);
    if (typeof onApplyProject === 'function') {
      onApplyProject(selectedProject);
    }
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setCreateError('Project name is required.');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const created = await createProject({
        name: draft.name.trim(),
        client_name: draft.client_name.trim(),
        location: draft.location.trim(),
      });
      setProjects((prev) => [created, ...prev.filter((p) => String(p.id) !== String(created.id))]);
      setSelectedId(String(created.id));
      setActiveProject(created);
      setDraft({ name: '', client_name: '', location: '' });
      setShowCreate(false);
    } catch (err) {
      setCreateError(err?.message || 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className={`relative bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white rounded-xl border border-slate-700/80 px-3.5 py-2.5 shadow-sm ${className}`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        {/* Left: Label + Active Project Meta */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
            <FolderKanban className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Project Context
              </span>
              {selectedProject && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-300 truncate">
                  {selectedProject.client_name && (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Building2 className="w-3 h-3 text-slate-400" />
                      {selectedProject.client_name}
                    </span>
                  )}
                  {selectedProject.location && (
                    <span className="inline-flex items-center gap-1 text-slate-400 ml-1.5">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {selectedProject.location}
                    </span>
                  )}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Link a saved CoatingOS project to sync name, client &amp; location across modules.
            </p>
          </div>
        </div>

        {/* Right: Dropdown + New Project + Apply */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Select saved project"
            value={selectedId}
            onChange={handleSelectChange}
            disabled={loading && projects.length === 0}
            className="bg-slate-900/90 border border-slate-600/80 text-slate-100 text-xs rounded-lg px-2.5 py-1.5 min-w-[190px] max-w-[260px] focus:outline-none focus:ring-2 focus:ring-amber-400/60"
          >
            <option value="">
              {loading && projects.length === 0
                ? 'Loading projects...'
                : projects.length === 0
                ? 'No saved projects yet'
                : '— Select UserProject —'}
            </option>
            {projects.map((p) => {
              const label = p.name || p.title || `Project #${p.id}`;
              const sub = p.client_name ? ` (${p.client_name})` : '';
              return (
                <option key={p.id} value={String(p.id)}>
                  {label}
                  {sub}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={() => {
              setShowCreate((v) => !v);
              setCreateError('');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>New Project</span>
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={!selectedProject}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              appliedFlash
                ? 'bg-emerald-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {appliedFlash ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Applied</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Apply to Form</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline "+ New Project" Quick-Create Popover */}
      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="mt-2.5 pt-2.5 border-t border-slate-700/80 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
        >
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="e.g. Refinery Tank Farm Phase II"
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Client Name
            </label>
            <input
              type="text"
              value={draft.client_name}
              onChange={(e) => setDraft((d) => ({ ...d, client_name: e.target.value }))}
              placeholder="e.g. IOCL / Reliance"
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Location
            </label>
            <input
              type="text"
              value={draft.location}
              onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
              placeholder="e.g. Jamnagar, Gujarat"
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{creating ? 'Saving...' : 'Create'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setCreateError('');
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 cursor-pointer"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {createError && (
            <div className="sm:col-span-4 text-[11px] text-rose-400 font-medium">
              {createError}
            </div>
          )}
        </form>
      )}
    </div>
  );
}
