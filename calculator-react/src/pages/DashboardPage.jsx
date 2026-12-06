// src/pages/DashboardPage.jsx
import React, { useState, useEffect } from 'react';
import { 
  Calculator, 
  FileText, 
  ClipboardCheck, 
  Coins, 
  Users, 
  Building2, 
  Sparkles, 
  ArrowRight, 
  ChevronRight, 
  BookOpen, 
  LifeBuoy, 
  Clock, 
  Folder, 
  Layers, 
  Eye, 
  CheckCircle2, 
  X, 
  Send, 
  FileSpreadsheet, 
  ShieldCheck
} from 'lucide-react';
import { getApiBaseUrl, getAuthToken } from '../utils/api';

const getKolkataGreetingInfo = (now = new Date()) => {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false
  }).format(now);
  const hours = Number(hourStr) % 24;

  let greeting = 'GOOD MORNING';
  if (hours >= 12 && hours < 17) {
    greeting = 'GOOD AFTERNOON';
  } else if (hours >= 17) {
    greeting = 'GOOD EVENING';
  }

  const dateStr = now
    .toLocaleDateString('en-US', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
    .toUpperCase();

  return { greeting, dateStr };
};

export default function DashboardPage({ setActivePage }) {
  // Dynamic Date and Greeting (Asia/Kolkata)
  const [greetingInfo, setGreetingInfo] = useState(() => getKolkataGreetingInfo());

  // AI Assistant Modal State
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState([
    {
      sender: 'ai',
      text: 'Hello! I am your BG CoatingOS™ AI Assistant. Ask me anything about coating specifications, DFT limits per SSPC-PA 2, dew point margins, or blast profile criteria.'
    }
  ]);

  // Ecosystem Overview Modal State
  const [ecosystemModalOpen, setEcosystemModalOpen] = useState(false);

  // Live Dashboard Summary State
  const [summary, setSummary] = useState({
    scope: 'guest',
    counts: {},
    total_records: 0,
    recent_activity: []
  });
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      setGreetingInfo(getKolkataGreetingInfo());
    };
    updateTime();

    let isMounted = true;
    let activeController = null;

    const fetchDashboardSummary = async () => {
      if (activeController) {
        activeController.abort();
      }
      activeController = new AbortController();
      setSummaryLoading(true);
      setSummaryError(false);

      try {
        const token = getAuthToken();
        const headers = {};
        if (token) {
          headers.Authorization = `Token ${token}`;
        }
        const res = await fetch(`${getApiBaseUrl()}/api/v1/dashboard/summary/`, {
          method: 'GET',
          headers,
          signal: activeController.signal
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        if (!isMounted) return;
        setSummary({
          scope: data.scope || 'guest',
          counts: data.counts && typeof data.counts === 'object' ? data.counts : {},
          total_records: Number(data.total_records || 0),
          recent_activity: Array.isArray(data.recent_activity) ? data.recent_activity : []
        });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (isMounted) {
          setSummaryError(true);
        }
      } finally {
        if (isMounted) {
          setSummaryLoading(false);
        }
      }
    };

    fetchDashboardSummary();

    const handleOpenAi = () => setAiModalOpen(true);
    const handleOpenEcosystem = () => setEcosystemModalOpen(true);
    const handleUserUpdated = () => fetchDashboardSummary();
    window.addEventListener('bg_open_ai_modal', handleOpenAi);
    window.addEventListener('bg_open_ecosystem_modal', handleOpenEcosystem);
    window.addEventListener('bg_user_updated', handleUserUpdated);
    return () => {
      isMounted = false;
      if (activeController) {
        activeController.abort();
      }
      window.removeEventListener('bg_open_ai_modal', handleOpenAi);
      window.removeEventListener('bg_open_ecosystem_modal', handleOpenEcosystem);
      window.removeEventListener('bg_user_updated', handleUserUpdated);
    };
  }, []);

  const handleNav = (targetPage) => {
    if (setActivePage) {
      setActivePage(targetPage);
    }
  };

  const getModuleSavedCount = (modId) => {
    const c = summary.counts || {};
    switch (modId) {
      case 'coating-calculator':
        return Number(c.coating_calculator || 0);
      case 'specification-reading':
        return Number(c.specification_reading || 0);
      case 'coating-procedure':
        return Number(c.coating_procedure || 0);
      case 'estimation':
        return Number(c.unit_rate_estimation || 0) + Number(c.manpower_estimation || 0);
      case 'documentation-report':
        return (
          Number(c.inspection_reporting || 0) +
          Number(c.blaster_qualification || 0) +
          Number(c.painter_qualification || 0) +
          Number(c.tsa_qualification || 0)
        );
      case 'contractor-management':
        return Number(c.contractor_management || 0);
      default:
        return 0;
    }
  };

  const getActivityVisual = (moduleKey) => {
    switch (moduleKey) {
      case 'coating_calculator':
        return { Icon: Calculator, boxClass: 'bg-blue-50 text-blue-600' };
      case 'specification_reading':
        return { Icon: FileText, boxClass: 'bg-cyan-50 text-cyan-600' };
      case 'coating_procedure':
        return { Icon: ClipboardCheck, boxClass: 'bg-emerald-50 text-emerald-600' };
      case 'unit_rate_estimation':
      case 'manpower_estimation':
        return { Icon: Coins, boxClass: 'bg-indigo-50 text-indigo-600' };
      case 'blaster_qualification':
      case 'painter_qualification':
      case 'tsa_qualification':
        return { Icon: ShieldCheck, boxClass: 'bg-amber-50 text-amber-600' };
      case 'inspection_reporting':
        return { Icon: Folder, boxClass: 'bg-orange-50 text-orange-600' };
      case 'contractor_management':
        return { Icon: Users, boxClass: 'bg-blue-50 text-blue-600' };
      default:
        return { Icon: Clock, boxClass: 'bg-slate-100 text-slate-600' };
    }
  };

  const formatActivityTime = (isoStr) => {
    if (!isoStr) return '';
    try {
      const dt = new Date(isoStr);
      if (Number.isNaN(dt.getTime())) return '';
      return dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    } catch {
      return '';
    }
  };

  const handleSendAi = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiLoading) return;
    const userMsg = aiPrompt.trim();
    const updatedHistory = [...aiMessages, { sender: 'user', text: userMsg }];
    setAiMessages(updatedHistory);
    setAiPrompt('');
    setAiLoading(true);

    try {
      const token = getAuthToken();
      const headers = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Token ${token}`;
      }
      const res = await fetch(`${getApiBaseUrl()}/api/v1/ai/assistant/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: userMsg,
          history: updatedHistory.slice(-6),
          context: {
            page: 'dashboard',
            scope: summary.scope,
            total_records: summary.total_records,
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      const replyText = data.reply || data.answer || 'No response received from CoatingOS AI Assistant.';
      setAiMessages(prev => [...prev, { sender: 'ai', text: replyText, source: data.source }]);
    } catch (err) {
      setAiMessages(prev => [
        ...prev,
        {
          sender: 'ai',
          text: 'Could not reach the AI Assistant service. Quick reference: per ISO 8502-4 keep steel ≥ 3°C above dew point, and per SSPC-PA 2 Level 3 keep spot DFT averages within 80%–120% of NDFT.',
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // Organogram Modules Data matching media_1791308020542.png
  const organogramModules = [
    {
      id: 'coating-calculator',
      title: 'Coating Calculator',
      subtitle: 'Smart calculators for accurate engineering results.',
      icon: Calculator,
      color: 'blue',
      badgeBg: 'bg-blue-600',
      badgeBorder: 'border-blue-500',
      lineColor: 'border-blue-500',
      bullets: [
        'Area Calculator',
        'Paint Consumption',
        'WFT / DFT Calculator',
        'Cost Estimation',
        'Surface Roughness',
        'Unit Conversion'
      ],
      target: 'coating-calculator'
    },
    {
      id: 'specification-reading',
      title: 'Specification Reading',
      subtitle: 'Read, interpret & manage coating specifications.',
      icon: FileText,
      color: 'cyan',
      badgeBg: 'bg-cyan-600',
      badgeBorder: 'border-cyan-500',
      lineColor: 'border-cyan-500',
      bullets: [
        'Specification Upload',
        'MNC Specifications',
        'Project Standards',
        'Clause Library',
        'Search & Filter',
        'Revision History'
      ],
      target: 'specification-reading'
    },
    {
      id: 'coating-procedure',
      title: 'Coating Procedure',
      subtitle: 'Create, manage & approve painting procedures.',
      icon: ClipboardCheck,
      color: 'emerald',
      badgeBg: 'bg-emerald-600',
      badgeBorder: 'border-emerald-500',
      lineColor: 'border-emerald-500',
      bullets: [
        'Procedure Templates',
        'Step-by-Step Builder',
        'Revision Control',
        'Workflow Approval',
        'Coating System Annexures',
        'Procedure Register'
      ],
      target: 'coating-procedure'
    },
    {
      id: 'estimation',
      title: 'Estimation',
      subtitle: 'Quick & detailed estimation with cost breakdown.',
      icon: Coins,
      color: 'indigo',
      badgeBg: 'bg-indigo-600',
      badgeBorder: 'border-indigo-500',
      lineColor: 'border-indigo-500',
      bullets: [
        'Quick Estimation',
        'Detailed Estimation',
        'Material Estimation',
        'Manpower Estimation',
        'Equipment Estimation',
        'Cost Summary'
      ],
      target: 'unit-rate-estimation'
    },
    {
      id: 'documentation-report',
      title: 'Documentation / Report',
      subtitle: 'Digital reports, records & data management made easy.',
      icon: Folder,
      color: 'amber',
      badgeBg: 'bg-amber-500',
      badgeBorder: 'border-amber-400',
      lineColor: 'border-amber-500',
      bullets: [
        'Coating Inspection & Reporting',
        'Spray Painter Qualification (PQR)',
        'Blaster Qualification (OQR)',
        'TSA Operator Qualification',
        'Quality & Compliance Records',
        'Export & Share'
      ],
      target: 'inspection-reporting'
    },
    {
      id: 'contractor-management',
      title: 'Contractor Management Module',
      subtitle: 'Manage contractors, performance & compliance.',
      icon: Users,
      color: 'blue',
      badgeBg: 'bg-blue-600',
      badgeBorder: 'border-blue-500',
      lineColor: 'border-blue-500',
      bullets: [
        'Contractor Register',
        'Performance Tracking',
        'Competency Matrix',
        'Document Verification',
        'Compliance Status',
        'Rating & Evaluation'
      ],
      target: 'contractor-management'
    }
  ];

  const coreModulesCount = organogramModules.length;
  const activeModulesCount = organogramModules.filter((mod) => !mod.disabled).length;
  const totalModuleTools = organogramModules.reduce(
    (total, mod) => total + (mod.bullets?.length || 0),
    0
  );

  return (
    <div className="space-y-6 w-full pb-16 font-sans text-slate-800 animate-in fade-in duration-200">
      
      {/* ========================================================
          1. HEADER GREETING BANNER
          Matches media_1791308020542.png
          ======================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Welcome to BG CoatingOS™
            </h1>
            <span className="bg-[#FFF5EA] text-[#D97706] border border-[#FDE3C7] text-[10px] md:text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md inline-flex items-center uppercase tracking-wider">
              {greetingInfo.greeting} · {greetingInfo.dateStr}
            </span>
          </div>
          <p className="text-xs md:text-[13px] text-slate-500 max-w-4xl leading-relaxed">
            Complete digital operating system for coating engineering, surface treatment, corrosion protection, inspection, estimation, planning and asset integrity management.
          </p>
        </div>

        <button
          onClick={() => setEcosystemModalOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-[#D97706] text-xs font-semibold shadow-2xs transition cursor-pointer shrink-0"
        >
          <Eye className="w-3.5 h-3.5 text-[#D97706]" />
          <span>View Ecosystem Overview</span>
        </button>
      </div>

      {/* ========================================================
          2. COMPLETE MODULE ORGANOGRAM
          Matches media_1791308020542.png
          ======================================================== */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-6 overflow-hidden">
        
        {/* Header Label */}
        <div>
          <h2 className="text-xs font-mono font-bold text-slate-700 uppercase tracking-widest">
            BG COATING OS – COMPLETE MODULE ORGANOGRAM
          </h2>
          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
            One Platform. All Coating Operations.
          </p>
        </div>

        {/* Central Tree Diagram Container */}
        <div className="relative pt-2">
          
          {/* ROOT CENTRAL NODE */}
          <div className="flex justify-center mb-8 relative z-10">
            <div className="bg-white border-2 border-[#F7941D] rounded-2xl px-5 py-3 shadow-md flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F7941D] text-white flex items-center justify-center font-bold text-lg shadow-sm">
                <img
                  src="/logo-2.png"
                  alt="BG Logo"
                  className="w-7 h-7 object-contain brightness-0 invert"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.style.display = 'none';
                  }}
                />
              </div>
              <div className="text-left leading-tight">
                <span className="font-extrabold text-sm md:text-base text-slate-900 tracking-wider font-mono block">
                  BG COATING OS
                </span>
                <span className="text-[10px] text-slate-400 font-medium block">
                  Complete Digital Operating System
                </span>
              </div>
            </div>
          </div>

          {/* SVG CONNECTOR LINES (Connecting Central Node to all 8 Module Columns) */}
          <div className="hidden lg:block absolute top-[52px] left-0 right-0 h-16 pointer-events-none">
            {/* Center vertical stem down from root */}
            <div className="absolute left-1/2 -translate-x-1/2 top-0 h-8 w-[2px] bg-slate-300" />
            
            {/* Horizontal cross bar extending across all columns */}
            <div className="absolute top-8 left-[8.3333%] right-[8.3333%] h-[2px] bg-slate-300" />
            
            {/* 6 Vertical drops into each card */}
            <div className="absolute top-8 left-[8.3333%] h-8 w-[2px] bg-slate-300" />
            <div className="absolute top-8 left-[25%] h-8 w-[2px] bg-slate-300" />
            <div className="absolute top-8 left-[41.6667%] h-8 w-[2px] bg-slate-300" />
            <div className="absolute top-8 left-[58.3333%] h-8 w-[2px] bg-slate-300" />
            <div className="absolute top-8 left-[75%] h-8 w-[2px] bg-slate-300" />
            <div className="absolute top-8 left-[91.6667%] h-8 w-[2px] bg-slate-300" />
          </div>

          {/* 6 COLUMNS GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 relative z-10 pt-2">
            {organogramModules.map((mod) => {
              const Icon = mod.icon;
              const savedCount = getModuleSavedCount(mod.id);
              return (
                <div
                  key={mod.id}
                  onClick={() => {
                    if (mod.disabled) return;
                    if (mod.target === 'ai-modal') {
                      setAiModalOpen(true);
                    } else if (mod.target) {
                      handleNav(mod.target);
                    }
                  }}
                  className={`bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-2xs transition-all flex flex-col justify-between group text-left ${
                    mod.disabled
                      ? 'opacity-65 cursor-not-allowed border-dashed'
                      : 'hover:shadow-md hover:border-amber-400/80 cursor-pointer'
                  }`}
                >
                  <div>
                    {/* Module Icon Badge */}
                    <div className="flex justify-center mb-3 relative">
                      <div className={`w-9 h-9 rounded-xl ${mod.badgeBg} text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform`}>
                        <Icon className="w-5 h-5 text-white stroke-[2]" />
                      </div>
                      {savedCount > 0 && (
                        <span className="absolute -top-1 right-0 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#D97706] text-[9px] font-mono font-bold leading-none">
                          {savedCount}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="font-bold text-xs text-slate-900 group-hover:text-[#F7941D] text-center leading-tight mb-1 transition-colors">
                      {mod.title}
                    </h3>

                    {/* Subtitle */}
                    <p className="text-[10px] text-slate-500 text-center leading-relaxed mb-3 min-h-[28px]">
                      {mod.subtitle}
                    </p>

                    {/* Bullet Points */}
                    <ul className="space-y-1.5 text-[10px] text-slate-600 border-t border-slate-100 pt-2.5">
                      {mod.bullets.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 leading-snug">
                          <span className="text-slate-400 shrink-0">•</span>
                          <span className="truncate">{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Bottom Link Button */}
                  <div className="pt-3 mt-2 border-t border-slate-100/80 text-center">
                    <span className={`text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      mod.disabled ? 'text-slate-400 font-mono uppercase' : 'text-slate-400 group-hover:text-[#F7941D]'
                    }`}>
                      {mod.disabled ? 'Disabled' : '+ More Tools'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

      </div>

      {/* ========================================================
          3. PLATFORM SUMMARY, RECENT ACTIVITY & QUICK ACCESS
          Matches media_1791308020542.png
          ======================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* CARD 1: PLATFORM SUMMARY */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <span>Platform Summary</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </h3>
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-50 text-[#D97706] border border-amber-200/80 uppercase tracking-wider">
                {summaryLoading ? 'Syncing...' : summaryError ? 'Offline Mode' : `${summary.total_records} Saved`}
              </span>
            </div>

            {/* 2x2 Metric Tiles */}
            <div className="grid grid-cols-2 gap-2.5 mb-4">
              
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-base font-extrabold text-slate-900 block leading-tight font-mono">{coreModulesCount}</span>
                  <span className="text-[10px] text-slate-500 font-medium block">Core Modules</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#F7941D] flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-base font-extrabold text-slate-900 block leading-tight font-mono">{totalModuleTools}</span>
                  <span className="text-[10px] text-slate-500 font-medium block">Integrated Tools</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-100 text-cyan-600 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-base font-extrabold text-slate-900 block leading-tight font-mono">
                    {summaryLoading ? '...' : (summary?.total_records ?? 0)}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium block">Saved Records</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-base font-extrabold text-slate-900 block leading-tight font-mono">{activeModulesCount}</span>
                  <span className="text-[10px] text-slate-500 font-medium block">Active Modules</span>
                </div>
              </div>

            </div>
          </div>

          {/* AI Banner Button */}
          <button
            onClick={() => setAiModalOpen(true)}
            className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 flex items-center justify-between text-left hover:brightness-95 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="leading-tight">
                <span className="text-xs font-bold text-slate-900 block">AI Powered Intelligence</span>
                <span className="text-[10px] text-slate-500 block">Ask, Analyze &amp; Automate</span>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
          </button>
        </div>

        {/* CARD 2: RECENT ACTIVITY */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-bold text-slate-900">Recent Activity</h3>
              <span className="text-[9px] font-mono text-slate-400 uppercase tracking-wider">
                {summaryError ? 'OFFLINE' : summary.scope === 'user' ? 'MY WORKSPACE' : 'THIS SESSION'}
              </span>
            </div>

            {summaryLoading ? (
              <div className="space-y-3 py-2">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex items-center gap-2.5 animate-pulse">
                    <div className="w-6 h-6 rounded-lg bg-slate-100 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 bg-slate-100 rounded w-3/4" />
                      <div className="h-2.5 bg-slate-100 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : summary.recent_activity.length > 0 ? (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {summary.recent_activity.map((item, idx) => {
                  const { Icon, boxClass } = getActivityVisual(item.module);
                  const timeLabel = formatActivityTime(item.updated_at);
                  return (
                    <button
                      key={`${item.module}-${item.sub_tool}-${idx}`}
                      type="button"
                      onClick={() => item.page && handleNav(item.page)}
                      className="w-full flex items-start justify-between gap-2.5 text-xs text-left p-1.5 -mx-1.5 rounded-xl hover:bg-slate-50 transition cursor-pointer group"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={`w-6 h-6 rounded-lg ${boxClass} flex items-center justify-center shrink-0 mt-0.5`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800 group-hover:text-[#F7941D] block text-xs truncate transition-colors">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-500 block font-mono truncate">
                            {item.subtitle}{item.status ? ` · ${item.status}` : ''}
                          </span>
                        </div>
                      </div>
                      {timeLabel && (
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 whitespace-nowrap">
                          {timeLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  {summaryError ? 'Dashboard summary unavailable offline' : 'No saved activity yet'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {summaryError
                    ? 'You can still launch any engineering module directly.'
                    : 'Run a calculation or save a record in any module to see it here.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 3: QUICK ACCESS */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-bold text-slate-900">Quick Access</h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              
              <button
                onClick={() => handleNav('coating-calculator')}
                className="p-3 rounded-2xl bg-slate-50 hover:bg-amber-50/50 border border-slate-100 hover:border-amber-200 flex items-center gap-2.5 transition text-left cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-xl bg-orange-100 text-[#F7941D] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Calculator className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Launch Calculator
                </span>
              </button>

              <button
                onClick={() => handleNav('specification-reading')}
                className="p-3 rounded-2xl bg-slate-50 hover:bg-cyan-50/50 border border-slate-100 hover:border-cyan-200 flex items-center gap-2.5 transition text-left cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-xl bg-cyan-100 text-cyan-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Open Specification
                </span>
              </button>

              <button
                onClick={() => handleNav('coating-procedure')}
                className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-100 hover:border-emerald-200 flex items-center gap-2.5 transition text-left cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Create Procedure
                </span>
              </button>

              <button
                onClick={() => handleNav('unit-rate-estimation')}
                className="p-3 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-slate-100 hover:border-blue-200 flex items-center gap-2.5 transition text-left cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Coins className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  New Estimation
                </span>
              </button>

              <button
                onClick={() => handleNav('inspection-reporting')}
                className="p-3 rounded-2xl bg-slate-50 hover:bg-amber-50/50 border border-slate-100 hover:border-amber-200 flex items-center gap-2.5 transition text-left cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Folder className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Create Report
                </span>
              </button>

            </div>
          </div>
        </div>

      </div>

      {/* ========================================================
          4. NEED HELP? BOTTOM RESOURCES BAR
          Matches media_1791308020542.png
          ======================================================== */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-slate-900 tracking-tight">Need Help?</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          
          <button
            onClick={() => handleNav('knowledge')}
            className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-amber-300 shadow-2xs hover:shadow-xs flex items-center gap-3 transition text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#F7941D] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <span className="text-xs font-bold text-slate-900 block group-hover:text-[#F7941D] transition-colors">
                Knowledge Base
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Guides, standards &amp; articles
              </span>
            </div>
          </button>

          <button
            onClick={() => handleNav('support')}
            className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-amber-300 shadow-2xs hover:shadow-xs flex items-center gap-3 transition text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#E8700A] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <LifeBuoy className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <span className="text-xs font-bold text-slate-900 block group-hover:text-[#F7941D] transition-colors">
                Support Center
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Raise a ticket / Get help
              </span>
            </div>
          </button>

        </div>
      </div>

      {/* ========================================================
          5. AI ASSISTANT INTERACTIVE MODAL
          ======================================================== */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl flex flex-col h-[520px] overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50 to-indigo-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Coating Intelligence AI Assistant</h3>
                  <p className="text-[10px] text-slate-500 font-mono">Specialized in AMPP, SSPC, NACE, ISO &amp; ASTM Standards</p>
                </div>
              </div>
              <button
                onClick={() => setAiModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
              {aiMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-2xs ${
                      msg.sender === 'user'
                        ? 'bg-[#181E29] text-white rounded-br-xs'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {aiLoading && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 text-slate-500 rounded-2xl rounded-bl-xs px-3.5 py-2 text-xs shadow-2xs">
                    Analyzing coating standards...
                  </div>
                </div>
              )}
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendAi} className="p-3 border-t border-slate-100 bg-white flex items-center gap-2">
              <input
                type="text"
                placeholder="Ask about dew point margin, SSPC-PA 2, blast profile..."
                value={aiPrompt}
                onChange={e => setAiPrompt(e.target.value)}
                disabled={aiLoading}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={aiLoading || !aiPrompt.trim()}
                className="p-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

          </div>
        </div>
      )}

      {/* ========================================================
          6. ECOSYSTEM OVERVIEW MODAL
          ======================================================== */}
      {ecosystemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[85vh] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#F7941D] text-white flex items-center justify-center shadow-xs">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Ecosystem Architecture &amp; Operations</h3>
                  <p className="text-[10px] text-slate-500 font-mono">BG Group Complete Industrial Coating Operating Platform</p>
                </div>
              </div>
              <button
                onClick={() => setEcosystemModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
              <p>
                <strong>BG CoatingOS™</strong> brings together the entire lifecycle of industrial surface preparation, painting application, quality control, estimation, and workforce prequalification:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {organogramModules.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                    <span className="font-bold text-slate-900 block">{m.title}</span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">{m.subtitle}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
