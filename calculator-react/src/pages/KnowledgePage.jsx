import React, { useState, useEffect } from 'react';
import { 
  BookOpen, 
  ShieldCheck, 
  Search, 
  ExternalLink, 
  Clock
} from 'lucide-react';
import {
  STATIC_STANDARDS,
  STATIC_ARTICLES,
  fetchKnowledgeData,
} from '../utils/knowledgeApi';

export default function KnowledgePage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [standardsList, setStandardsList] = useState(STATIC_STANDARDS);
  const [articlesList, setArticlesList] = useState(STATIC_ARTICLES);

  useEffect(() => {
    const controller = new AbortController();
    fetchKnowledgeData(controller.signal)
      .then(({ standards, articles }) => {
        if (!controller.signal.aborted) {
          setStandardsList(standards);
          setArticlesList(articles);
        }
      })
      .catch(() => {
        // Static fallback already initialized
      });
    return () => controller.abort();
  }, []);

  const categories = [
    { id: 'all', label: 'All Standards' },
    { id: 'surface_prep', label: 'Surface Preparation' },
    { id: 'coating_systems', label: 'Paint Systems & ISO 12944' },
    { id: 'qa_inspection', label: 'QA/QC & Inspection' },
    { id: 'safety', label: 'Safety & Environment' }
  ];

  const filtered = standardsList.filter(s => {
    const matchCat = activeCategory === 'all' || s.cat === activeCategory;
    const q = searchTerm.toLowerCase();
    const matchSearch = (s.code || '').toLowerCase().includes(q) || 
                        (s.title || '').toLowerCase().includes(q) ||
                        (s.desc || '').toLowerCase().includes(q) ||
                        (s.tags || []).some(t => t.toLowerCase().includes(q));
    return matchCat && matchSearch;
  });

  const filteredArticles = articlesList.filter(a => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (a.title || '').toLowerCase().includes(q) ||
           (a.excerpt || '').toLowerCase().includes(q) ||
           (a.category_name || '').toLowerCase().includes(q) ||
           (a.search_keywords || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 w-full pb-12 animate-in fade-in duration-200 font-sans">
      
      {/* Header Banner */}
      <div className="bg-white border border-[#D8DEE5] rounded-2xl p-5 md:p-6 shadow-[0_2px_8px_rgba(20,24,32,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg md:text-xl font-extrabold text-[#1B222C] font-rajdhani tracking-wide">
              Coating Standards &amp; Technical Reference Library
            </h1>
          </div>
          <p className="text-xs text-[#7E8B99] mt-1 font-sans">
            Official ISO, AMPP / NACE, SSPC, ASTM, and NORSOK coating frameworks, surface preparation rules, and inspection benchmarks.
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search standards (e.g. ISO 12944)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-1.5 bg-[#FFF9EE] border border-[#E6B878] text-[#8B3A00] placeholder-[#8B3A00]/50 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#E87B1E]"
          />
        </div>
      </div>

      {/* Category Pills Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
              activeCategory === cat.id
                ? 'bg-gradient-to-r from-[#E87B1E] to-[#9E1B1E] text-white shadow-xs font-rajdhani uppercase tracking-wider'
                : 'bg-white text-[#4E5B6A] hover:bg-[#F7F8FA] border border-[#D8DEE5]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Standards Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((s, idx) => (
          <div 
            key={s.id || s.code || idx} 
            className="bg-white border border-[#D8DEE5] rounded-2xl p-5 shadow-[0_2px_8px_rgba(20,24,32,0.06)] space-y-3 hover:border-[#F3D2A0] transition"
          >
            <div className="flex items-center justify-between">
              <span className="bg-[#FFF4E3] text-[#E87B1E] font-mono text-xs font-bold px-2.5 py-0.5 rounded-md border border-[#F3D2A0]">
                {s.code}
              </span>
              <ShieldCheck className="w-4 h-4 text-[#2E7D32]" />
            </div>

            <h3 className="text-sm font-extrabold text-[#1B222C] font-rajdhani leading-snug">{s.title}</h3>
            <p className="text-xs text-[#7E8B99] leading-relaxed font-sans">{s.desc}</p>

            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#E6E8EC]">
              {(s.tags || []).map((t, ti) => (
                <span key={ti} className="bg-[#F7F8FA] text-[#4E5B6A] text-[10px] font-mono font-medium px-2 py-0.5 rounded-md border border-[#D8DEE5]">
                  #{t}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Technical Articles & Blog Posts */}
      {filteredArticles.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm md:text-base font-extrabold text-[#1B222C] font-rajdhani uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#E87B1E]" />
              Technical Articles &amp; Field Guides
            </h2>
            <span className="text-[11px] font-mono text-[#7E8B99]">
              {filteredArticles.length} {filteredArticles.length === 1 ? 'article' : 'articles'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredArticles.map((article, idx) => (
              <a
                key={article.id || article.slug || idx}
                href={article.external_url || 'https://bgcoating.com/#blog'}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-[#D8DEE5] rounded-2xl p-5 shadow-[0_2px_8px_rgba(20,24,32,0.06)] space-y-3 hover:border-[#F3D2A0] hover:shadow-md transition flex flex-col justify-between group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bg-[#FFF4E3] text-[#E87B1E] font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border border-[#F3D2A0] truncate">
                      {article.category_name}
                    </span>
                    <span className="text-[10px] font-mono text-[#7E8B99] flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" /> {article.read_time_minutes || 5} min
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#1B222C] font-rajdhani leading-snug group-hover:text-[#E87B1E] transition">
                    {article.title}
                  </h3>
                  <p className="text-xs text-[#7E8B99] leading-relaxed font-sans line-clamp-3">
                    {article.excerpt}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E6E8EC] text-[11px] font-mono">
                  <span className="text-[#7E8B99]">{article.formatted_date || 'BG TECHNICAL'}</span>
                  <span className="font-bold text-[#E87B1E] flex items-center gap-1">
                    Read <ExternalLink className="w-3 h-3" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
