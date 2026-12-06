// src/tools/inspection/InspectionMasterList.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  ArrowRight,
  Search,
  X,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { brandingService } from '../../services/brandingService';

const DEFAULT_MASTER_SYSTEMS = [
  {
    id: 'SYS-01',
    name: 'Offshore Marine CX Heavy Duty 3-Coat System',
    env: 'ISO 12944 CX / Offshore Marine',
    totalNdft: 320,
    isDefault: true,
    coats: [
      { stage: 'Primer', generic: 'Zinc Rich Epoxy', brand: 'Barrier 80 (Jotun)', minDft: 60, maxDft: 80, shade: 'Grey' },
      { stage: '1st Inter', generic: 'Epoxy MIO High Build', brand: 'Penguard MIO (Jotun)', minDft: 140, maxDft: 180, shade: 'MIO Grey' },
      { stage: 'Topcoat', generic: 'Aliphatic Acrylic Polyurethane', brand: 'Hardtop AX (Jotun)', minDft: 50, maxDft: 70, shade: 'RAL 9010 White' }
    ]
  },
  {
    id: 'SYS-02',
    name: 'Crude Oil Storage Tank Internal Lining (2-Coat)',
    env: 'NACE SP0198 / Immersion',
    totalNdft: 300,
    isDefault: true,
    coats: [
      { stage: '1st Coat', generic: 'Epoxy Novolac Tank Lining', brand: 'Interline 850 (AkzoNobel)', minDft: 125, maxDft: 175, shade: 'Light Grey' },
      { stage: '2nd Coat', generic: 'Epoxy Novolac Tank Lining', brand: 'Interline 850 (AkzoNobel)', minDft: 125, maxDft: 175, shade: 'White' }
    ]
  },
  {
    id: 'SYS-03',
    name: 'Industrial Plant Structural Steel C4 (3-Coat)',
    env: 'ISO 12944 C4 Industrial',
    totalNdft: 275,
    isDefault: true,
    coats: [
      { stage: 'Primer', generic: 'Inorganic Zinc Silicate', brand: 'Apcodur Zinc Silicate (Asian Paints)', minDft: 65, maxDft: 75, shade: 'Grey' },
      { stage: '1st Inter', generic: 'Epoxy MIO High Build', brand: 'Apcodur MIO (Asian Paints)', minDft: 125, maxDft: 160, shade: 'Dark Grey' },
      { stage: 'Topcoat', generic: 'Aliphatic Polyurethane', brand: 'Apcocthane PU (Asian Paints)', minDft: 45, maxDft: 60, shade: 'RAL 5015 Blue' }
    ]
  }
];

const LOCAL_SYSTEMS_KEY = 'bg_master_coating_systems';

const EMPTY_COAT = () => ({
  stage: 'Primer',
  generic: '',
  brand: '',
  minDft: 60,
  maxDft: 80,
  shade: 'Grey'
});

function normalizeSystem(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const code =
    raw.system_id ||
    raw.system_code ||
    (typeof raw.id === 'string' ? raw.id : `SYS-${String(idx + 1).padStart(2, '0')}`);
  const coats = Array.isArray(raw.coats)
    ? raw.coats.map((c) => ({
        stage: c.stage || 'Coat',
        generic: c.generic || '',
        brand: c.brand || '',
        minDft: Number(c.minDft ?? c.min_dft ?? 0),
        maxDft: Number(c.maxDft ?? c.max_dft ?? 0),
        shade: c.shade || '-'
      }))
    : [];
  const computedNdft = coats.reduce(
    (sum, c) => sum + Math.round(((Number(c.minDft) || 0) + (Number(c.maxDft) || 0)) / 2),
    0
  );
  return {
    dbId: typeof raw.id === 'number' ? raw.id : null,
    id: code,
    name: raw.name || raw.system_name || 'Untitled Coating System',
    env: raw.env || raw.environment || 'General Industrial',
    totalNdft: Number(raw.totalNdft ?? raw.total_ndft ?? computedNdft) || computedNdft,
    coats,
    isDefault: Boolean(raw.isDefault || raw.is_standard),
    stages: raw.stages || null
  };
}

function mergeSystemsWithDefaults(fetchedList) {
  const normalizedFetched = (Array.isArray(fetchedList) ? fetchedList : [])
    .map((item, idx) => normalizeSystem(item, idx))
    .filter(Boolean);

  const seenIds = new Set(normalizedFetched.map((s) => String(s.id).toUpperCase()));
  const merged = [...normalizedFetched];

  for (const def of DEFAULT_MASTER_SYSTEMS) {
    if (!seenIds.has(String(def.id).toUpperCase())) {
      merged.push(def);
    }
  }
  return merged;
}

function buildStagesFromCoats(sys) {
  if (sys.stages) return sys.stages;
  const stageKeys = ['s1', 's2', 's3', 's4'];
  const stages = {};
  (sys.coats || []).slice(0, stageKeys.length).forEach((coat, index) => {
    const key = stageKeys[index];
    stages[key] = {
      stageName: coat.stage || `Coat ${index + 1}`,
      paintName: coat.brand
        ? `${coat.brand}${coat.generic ? ` (${coat.generic})` : ''}`
        : coat.generic || '',
      ral: coat.shade || '',
      dftMin: Number(coat.minDft) || 0,
      dftMax: Number(coat.maxDft) || 0
    };
  });
  return stages;
}

export default function InspectionMasterList({ onApplyPreset }) {
  const { addToast } = useToast();

  const [systems, setSystems] = useState(DEFAULT_MASTER_SYSTEMS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [formState, setFormState] = useState({
    id: 'SYS-04',
    name: '',
    env: 'ISO 12944 C5-M Marine',
    totalNdft: '',
    coats: [EMPTY_COAT()]
  });

  const loadMasterSystems = useCallback(async () => {
    setIsLoading(true);
    try {
      const remoteOrLocal = await brandingService.getMasterCoatingSystems();
      setSystems(mergeSystemsWithDefaults(remoteOrLocal));
    } catch (err) {
      console.warn('[InspectionMasterList] Failed to load master systems:', err);
      setSystems(DEFAULT_MASTER_SYSTEMS);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMasterSystems();

    const handleUserUpdated = () => {
      loadMasterSystems();
    };
    window.addEventListener('bg_user_updated', handleUserUpdated);
    return () => window.removeEventListener('bg_user_updated', handleUserUpdated);
  }, [loadMasterSystems]);

  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return systems;
    return systems.filter((sys) => {
      if (
        String(sys.id).toLowerCase().includes(q) ||
        String(sys.name).toLowerCase().includes(q) ||
        String(sys.env).toLowerCase().includes(q)
      ) {
        return true;
      }
      return (sys.coats || []).some(
        (c) =>
          String(c.stage).toLowerCase().includes(q) ||
          String(c.generic).toLowerCase().includes(q) ||
          String(c.brand).toLowerCase().includes(q) ||
          String(c.shade).toLowerCase().includes(q)
      );
    });
  }, [systems, searchQuery]);

  const handleOpenAddForm = () => {
    const nextNum = systems.length + 1;
    setFormState({
      id: `SYS-${String(nextNum).padStart(2, '0')}`,
      name: '',
      env: 'ISO 12944 C5-M Marine',
      totalNdft: '',
      coats: [EMPTY_COAT()]
    });
    setShowAddForm(true);
  };

  const handleCoatChange = (index, field, value) => {
    setFormState((prev) => {
      const nextCoats = prev.coats.map((c, i) => (i === index ? { ...c, [field]: value } : c));
      return { ...prev, coats: nextCoats };
    });
  };

  const handleAddCoatRow = () => {
    const stageSuggestions = ['Primer', '1st Inter', '2nd Inter', 'Topcoat'];
    setFormState((prev) => ({
      ...prev,
      coats: [
        ...prev.coats,
        {
          ...EMPTY_COAT(),
          stage: stageSuggestions[prev.coats.length] || `Coat ${prev.coats.length + 1}`
        }
      ]
    }));
  };

  const handleRemoveCoatRow = (index) => {
    setFormState((prev) => {
      if (prev.coats.length <= 1) return prev;
      return { ...prev, coats: prev.coats.filter((_, i) => i !== index) };
    });
  };

  const handleSaveSystem = async (e) => {
    e.preventDefault();
    const trimmedName = formState.name.trim();
    const trimmedCode = formState.id.trim() || `SYS-${String(systems.length + 1).padStart(2, '0')}`;
    if (!trimmedName) {
      addToast('Missing Name', 'Please enter a coating system name.', 'error');
      return;
    }

    const cleanedCoats = formState.coats.map((c) => ({
      stage: (c.stage || 'Coat').trim(),
      generic: (c.generic || 'Epoxy').trim(),
      brand: (c.brand || 'Manufacturer Std').trim(),
      minDft: Number(c.minDft) || 0,
      maxDft: Number(c.maxDft) || 0,
      shade: (c.shade || 'Grey').trim()
    }));

    const autoNdft = cleanedCoats.reduce(
      (sum, c) => sum + Math.round((c.minDft + c.maxDft) / 2),
      0
    );
    const totalNdft = formState.totalNdft !== '' ? Number(formState.totalNdft) || autoNdft : autoNdft;

    const systemPayload = {
      system_id: trimmedCode,
      name: trimmedName,
      environment: formState.env.trim() || 'General Industrial',
      total_ndft: totalNdft,
      coats: cleanedCoats
    };

    setIsSaving(true);
    try {
      const saved = await brandingService.saveMasterCoatingSystem(systemPayload);
      const normalized = normalizeSystem(saved || systemPayload, systems.length);
      setSystems((prev) => {
        const filtered = prev.filter(
          (s) => String(s.id).toUpperCase() !== String(normalized.id).toUpperCase()
        );
        return [normalized, ...filtered];
      });
      setShowAddForm(false);
      addToast('System Saved', `${normalized.id}: ${normalized.name} added to Master Library.`, 'success');
    } catch (err) {
      console.warn('[InspectionMasterList] Error saving coating system:', err);
      addToast('Save Failed', 'Unable to save coating system.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSystem = (sys) => {
    if (sys.isDefault) return;
    if (!window.confirm(`Remove "${sys.id} — ${sys.name}" from your custom library?`)) return;

    setSystems((prev) => prev.filter((item) => item.id !== sys.id));
    try {
      const raw = localStorage.getItem(LOCAL_SYSTEMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const next = parsed.filter(
            (item) =>
              String(item.system_id || item.system_code || item.id).toUpperCase() !==
              String(sys.id).toUpperCase()
          );
          localStorage.setItem(LOCAL_SYSTEMS_KEY, JSON.stringify(next));
        }
      }
    } catch (e) {}

    addToast('System Removed', `Removed ${sys.id} from local library.`, 'info');
  };

  const handleApplyToReport = (sys) => {
    if (!onApplyPreset) return;
    onApplyPreset({
      ...sys,
      title: sys.name,
      systemNDFT: sys.totalNdft,
      stages: buildStagesFromCoats(sys)
    });
  };

  return (
    <div className="space-y-6 w-full animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 md:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-mono font-bold uppercase">
              Specification Master (PRO)
            </span>
            <h2 className="text-base md:text-lg font-extrabold text-slate-900">
              Master Paint Systems &amp; Multi-Coat DFT Build-Up Library
            </h2>
            {isLoading && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing...
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Pre-configured industrial coating specifications, layer-by-layer thickness build-up guidelines, and TDS validation matrices.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, paint, or spec..."
              className="w-full sm:w-56 pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => (showAddForm ? setShowAddForm(false) : handleOpenAddForm())}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAddForm ? 'Cancel' : 'Add Custom System'}
          </button>
        </div>
      </div>

      {/* Add Custom Coating System Form */}
      {showAddForm && (
        <form
          onSubmit={handleSaveSystem}
          className="bg-white border border-amber-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-extrabold text-slate-900">
                Create Custom Master Coating System
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Syncs to Cloud Library &amp; Offline Cache
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                System Code
              </label>
              <input
                type="text"
                value={formState.id}
                onChange={(e) => setFormState((prev) => ({ ...prev, id: e.target.value }))}
                placeholder="SYS-04"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                System Name *
              </label>
              <input
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Pipeline External 3-Coat Epoxy/PU System"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Total NDFT (µm)
              </label>
              <input
                type="number"
                min="0"
                value={formState.totalNdft}
                onChange={(e) => setFormState((prev) => ({ ...prev, totalNdft: e.target.value }))}
                placeholder="Auto from coats"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Environment / Standard
            </label>
            <input
              type="text"
              value={formState.env}
              onChange={(e) => setFormState((prev) => ({ ...prev, env: e.target.value }))}
              placeholder="e.g. ISO 12944 C5-M / Offshore Marine"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Coats Builder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 uppercase">
                Coat Layers ({formState.coats.length})
              </span>
              <button
                type="button"
                onClick={handleAddCoatRow}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Coat Layer
              </button>
            </div>

            <div className="space-y-2">
              {formState.coats.map((coat, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-2xl items-center"
                >
                  <input
                    type="text"
                    value={coat.stage}
                    onChange={(e) => handleCoatChange(idx, 'stage', e.target.value)}
                    placeholder="Stage (e.g. Primer)"
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={coat.generic}
                    onChange={(e) => handleCoatChange(idx, 'generic', e.target.value)}
                    placeholder="Generic Chemistry"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={coat.brand}
                    onChange={(e) => handleCoatChange(idx, 'brand', e.target.value)}
                    placeholder="Product & TDS Ref"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      value={coat.minDft}
                      onChange={(e) => handleCoatChange(idx, 'minDft', e.target.value)}
                      placeholder="Min"
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                    <span className="text-slate-400 text-xs">–</span>
                    <input
                      type="number"
                      min="0"
                      value={coat.maxDft}
                      onChange={(e) => handleCoatChange(idx, 'maxDft', e.target.value)}
                      placeholder="Max"
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={coat.shade}
                    onChange={(e) => handleCoatChange(idx, 'shade', e.target.value)}
                    placeholder="Shade / RAL"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveCoatRow(idx)}
                      disabled={formState.coats.length <= 1}
                      className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                      title="Remove layer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {isSaving ? 'Saving...' : 'Save to Master Library'}
            </button>
          </div>
        </form>
      )}

      {/* Coating Systems Grid */}
      <div className="space-y-4">
        {filteredSystems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center text-xs text-slate-500">
            No coating systems match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          filteredSystems.map((sys) => (
            <div key={sys.id} className="bg-white border border-slate-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md text-xs">
                      {sys.id}
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900">{sys.name}</h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">Environment: {sys.env}</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-black font-mono text-slate-900 bg-slate-100 px-3 py-1 rounded-xl">
                    Total NDFT: {sys.totalNdft} µm
                  </span>

                  {onApplyPreset && (
                    <button
                      type="button"
                      onClick={() => handleApplyToReport(sys)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition cursor-pointer"
                    >
                      Apply to Report
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {!sys.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSystem(sys)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete custom system"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Coats Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-xs text-left border-collapse min-w-[650px]">
                  <thead className="bg-slate-900 text-white font-mono text-[10.5px] uppercase">
                    <tr>
                      <th className="py-2 px-3 w-28">Layer Stage</th>
                      <th className="py-2 px-3 w-56">Generic Paint Chemistry</th>
                      <th className="py-2 px-3">Product Name &amp; TDS Reference</th>
                      <th className="py-2 px-3 w-32 text-center">Specified DFT (µm)</th>
                      <th className="py-2 px-3 w-36">Standard Shade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {(sys.coats || []).map((coat, i) => (
                      <tr key={i} className="hover:bg-slate-50/80">
                        <td className="py-2 px-3 font-mono font-bold text-slate-800 bg-slate-50/50">
                          {coat.stage}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {coat.generic}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {coat.brand}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-900">
                          {coat.minDft} – {coat.maxDft} µm
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {coat.shade}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
