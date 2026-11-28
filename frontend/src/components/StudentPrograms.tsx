import React, { useState, useMemo, useEffect } from 'react';
import { ALL_STUDENT_PROGRAMS, type StudentProgramItem } from '../data/hiringData';
import {
  Search,
  GraduationCap,
  ExternalLink,
  X,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  Check,
  Share2,
  Calendar,
  Users,
  Flame,
  Globe,
  Award,
} from 'lucide-react';

interface StudentProgramsProps {
  onSelectCompanyForPitch?: (companyName: string, role: string) => void;
  userId?: string;
}

export const StudentPrograms: React.FC<StudentProgramsProps> = ({
  userId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [activeModalProgram, setActiveModalProgram] = useState<StudentProgramItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Registration tracking persisted in localStorage
  const REG_KEY = userId ? `autoreach_${userId}_registered_programs` : 'autoreach_guest_registered_programs';
  const [registeredIds, setRegisteredIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(REG_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(REG_KEY, JSON.stringify(registeredIds));
    } catch {}
  }, [registeredIds, REG_KEY]);

  const toggleRegisterProgram = (programId: string) => {
    setRegisteredIds((prev) =>
      prev.includes(programId) ? prev.filter((id) => id !== programId) : [...prev, programId]
    );
  };

  const handleShare = (e: React.MouseEvent, prog: StudentProgramItem) => {
    e.stopPropagation();
    const text = `🎓 *${prog.name}* (${prog.company})\n💰 *Perks/Stipend:* ${prog.stipendOrBenefit}\n🎯 *Eligibility:* ${prog.targetBatches}\n👉 View on AutoReach: https://autoreach-crgv.onrender.com\n🔗 Apply: ${prog.officialUrl}`;
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setCopiedId(prog.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // High-glance student filter pills (1-tap)
  const filterPills = [
    { id: 'ALL', label: 'All Opportunities', count: ALL_STUDENT_PROGRAMS.length, icon: null },
    {
      id: 'FIRST_SECOND_YEAR',
      label: '🌱 1st & 2nd Year Special',
      count: ALL_STUDENT_PROGRAMS.filter((p) => p.targetBatches.toLowerCase().includes('1st') || p.targetBatches.toLowerCase().includes('2nd') || p.name.toLowerCase().includes('step') || p.name.toLowerCase().includes('star')).length,
      icon: null,
    },
    {
      id: 'HIGH_STIPEND',
      label: '💰 High Stipend (₹50k+)',
      count: ALL_STUDENT_PROGRAMS.filter((p) => p.stipendOrBenefit.includes('₹') || p.stipendOrBenefit.includes('$')).length,
      icon: null,
    },
    {
      id: 'OPEN_SOURCE',
      label: '🌐 Open Source Fellowships',
      count: ALL_STUDENT_PROGRAMS.filter((p) => p.name.toLowerCase().includes('gsoc') || p.name.toLowerCase().includes('lfx') || p.name.toLowerCase().includes('mlh') || p.name.toLowerCase().includes('outreachy') || p.overview.toLowerCase().includes('open-source')).length,
      icon: Globe,
    },
    {
      id: 'AMBASSADORS',
      label: '👑 Campus Ambassadors',
      count: ALL_STUDENT_PROGRAMS.filter((p) => p.type === 'Leadership & Community Programs').length,
      icon: Award,
    },
    {
      id: 'OPEN_NOW',
      label: '🟢 Open Right Now',
      count: ALL_STUDENT_PROGRAMS.filter((p) => p.status === 'OPEN_NOW').length,
      icon: Flame,
    },
  ];

  const filteredPrograms = useMemo(() => {
    return ALL_STUDENT_PROGRAMS.filter((prog) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        prog.name.toLowerCase().includes(q) ||
        prog.company.toLowerCase().includes(q) ||
        prog.overview.toLowerCase().includes(q) ||
        prog.stipendOrBenefit.toLowerCase().includes(q) ||
        prog.targetBatches.toLowerCase().includes(q);

      let matchesPill = true;
      if (selectedFilter === 'FIRST_SECOND_YEAR') {
        matchesPill = prog.targetBatches.toLowerCase().includes('1st') || prog.targetBatches.toLowerCase().includes('2nd') || prog.name.toLowerCase().includes('step') || prog.name.toLowerCase().includes('star');
      } else if (selectedFilter === 'HIGH_STIPEND') {
        matchesPill = prog.stipendOrBenefit.includes('₹') || prog.stipendOrBenefit.includes('$');
      } else if (selectedFilter === 'OPEN_SOURCE') {
        matchesPill = prog.name.toLowerCase().includes('gsoc') || prog.name.toLowerCase().includes('lfx') || prog.name.toLowerCase().includes('mlh') || prog.name.toLowerCase().includes('outreachy') || prog.overview.toLowerCase().includes('open-source');
      } else if (selectedFilter === 'AMBASSADORS') {
        matchesPill = prog.type === 'Leadership & Community Programs';
      } else if (selectedFilter === 'OPEN_NOW') {
        matchesPill = prog.status === 'OPEN_NOW';
      }

      return matchesSearch && matchesPill;
    }).sort((a, b) => {
      if (a.status === 'OPEN_NOW' && b.status !== 'OPEN_NOW') return -1;
      if (a.status !== 'OPEN_NOW' && b.status === 'OPEN_NOW') return 1;
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, selectedFilter]);

  const openNowCount = ALL_STUDENT_PROGRAMS.filter((p) => p.status === 'OPEN_NOW').length;

  return (
    <div className="space-y-6 pb-20 font-sans">
      {/* 80% Clean SaaS Header + 20% Enhanced Warm Accent */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-6 sm:p-8 shadow-xs relative overflow-hidden">
        {/* Subtle Pastel Yellow Accent Ribbon Glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-amber-200/35 via-yellow-100/20 to-transparent rounded-bl-full pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-xs font-semibold border border-amber-300">
              <GraduationCap className="h-3.5 w-3.5 text-amber-600" />
              <span>College Opportunities & Student Fellowships</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Early Internships, Open Source Fellowships & Leadership
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Curated for college students: <strong>14 Flagship Internships & Career Pathways</strong> (Google STEP, Uber STAR, LinkedIn CoachIN, Amazon WoW, GSoC) and <strong>14 Campus Leadership & Ambassador Fellowships</strong> (GitHub Campus Expert, MLSA, GDSC, Millennium Fellowship).
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
            <div className="p-3.5 rounded-xl bg-[#fbfbfa] border border-stone-200 text-center min-w-[110px]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">Active Now</span>
              <span className="text-xl font-bold text-emerald-700">{openNowCount} Open</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#fbfbfa] border border-stone-200 text-center min-w-[110px]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">Curated</span>
              <span className="text-xl font-bold text-stone-900">28 Programs</span>
            </div>
          </div>
        </div>

        {/* 1-Tap Fast Filter Chips Bar */}
        <div className="mt-6 pt-5 border-t border-stone-100 flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between relative z-10">
          {/* Quick Pill Filter Selector */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {filterPills.map((pill) => {
              const isSelected = selectedFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => setSelectedFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'
                  }`}
                >
                  {pill.icon && <pill.icon className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{pill.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-stone-700 text-white' : 'bg-stone-200 text-stone-700'}`}>
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
            <input
              type="text"
              placeholder="Search programs or skills..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-amber-500 focus:bg-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 8-15 Second Glance Student Programs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredPrograms.map((prog) => {
          const isOpen = prog.status === 'OPEN_NOW';
          const isEarlyYear = prog.targetBatches.toLowerCase().includes('1st') || prog.targetBatches.toLowerCase().includes('2nd') || prog.name.toLowerCase().includes('step') || prog.name.toLowerCase().includes('star');
          const isOpenSource = prog.name.toLowerCase().includes('gsoc') || prog.name.toLowerCase().includes('lfx') || prog.name.toLowerCase().includes('mlh') || prog.name.toLowerCase().includes('outreachy');
          const isAmbassador = prog.type === 'Leadership & Community Programs';

          return (
            <div
              key={prog.id}
              onClick={() => setActiveModalProgram(prog)}
              className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-2xs hover:shadow-md hover:border-amber-300 transition-all duration-200 flex flex-col justify-between group cursor-pointer relative overflow-hidden"
            >
              {/* Top Accent Strip on hover */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-200 opacity-0 group-hover:opacity-100 transition-opacity" />

              <div>
                {/* 1. Header: Company Tag + Status Badge */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-stone-900 text-amber-400 font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {prog.company.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="text-xs font-bold text-stone-800 uppercase tracking-wide truncate">
                      {prog.company}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {registeredIds.includes(prog.id) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <Check className="w-3 h-3 text-emerald-700" /> Done
                      </span>
                    )}

                    {isOpen ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Active Now
                      </span>
                    ) : prog.status === 'UPCOMING_SOON' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        Upcoming
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-500">
                        Annual Cycle
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. Hero Target & Perk Badges (Scannable in 1s) */}
                <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                  {isEarlyYear ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                      🌱 1st & 2nd Year Special
                    </span>
                  ) : isOpenSource ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      🌐 Remote Open Source
                    </span>
                  ) : isAmbassador ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                      👑 Campus Ambassador
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                      👩‍💻 Diversity Program
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100/70 text-emerald-950 border border-emerald-300">
                    {prog.stipendOrBenefit.split('+')[0].trim()}
                  </span>
                </div>

                {/* 3. Program Name */}
                <h3 className="text-base font-bold text-stone-900 group-hover:text-amber-800 transition line-clamp-1 mb-2">
                  {prog.name}
                </h3>

                {/* 4. Single-Sentence Punchy Hook */}
                <p className="text-xs text-stone-600 line-clamp-2 mb-4 leading-relaxed">
                  {prog.overview.split('.')[0]}.
                </p>

                {/* 5. The 3 Fast Glance Chips */}
                <div className="space-y-1.5 p-3 rounded-xl bg-[#faf9f8] border border-stone-200/80 mb-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Users className="w-3 h-3" /> Target Batches:
                    </span>
                    <span className="font-semibold text-stone-800 truncate max-w-[170px] text-right">
                      {prog.targetBatches}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Expected Window:
                    </span>
                    <span className="font-semibold text-stone-800">
                      {prog.expectedMonth}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-200/60">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" /> Core Benefit:
                    </span>
                    <span className="font-bold text-emerald-700 truncate max-w-[170px] text-right">
                      {prog.stipendOrBenefit}
                    </span>
                  </div>
                </div>
              </div>

              {/* 6. Card Footer: Roadmap Trigger + Quick WhatsApp Share */}
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-800 flex items-center gap-1 group-hover:gap-1.5 transition-all">
                  Selection Roadmap <ChevronRight className="h-3.5 w-3.5" />
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={(e) => handleShare(e, prog)}
                    title="Share to WhatsApp group"
                    className={`p-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      copiedId === prog.id
                        ? 'text-emerald-700 bg-emerald-100/80 font-bold'
                        : 'text-stone-400 hover:text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {copiedId === prog.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={prog.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer"
                    title="Open official program portal"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* "Box-Opening" Dossier Modal (Detailed breakdown on demand) */}
      {activeModalProgram && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative p-6 sm:p-8">
            <button
              onClick={() => setActiveModalProgram(null)}
              className="absolute top-5 right-5 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 mb-6 pr-8">
              <div className="w-12 h-12 rounded-xl bg-stone-900 text-amber-400 font-bold text-lg flex items-center justify-center shrink-0 shadow-xs">
                {activeModalProgram.company.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    {activeModalProgram.company}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-700">
                    {activeModalProgram.type}
                  </span>
                  {activeModalProgram.status === 'OPEN_NOW' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ● Active Now
                    </span>
                  )}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-stone-900">
                  {activeModalProgram.name}
                </h3>
              </div>
            </div>

            {/* Overview */}
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 mb-6">
              <p className="text-sm text-stone-700 leading-relaxed">
                {activeModalProgram.overview}
              </p>
            </div>

            {/* Key Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Expected Timeline
                </span>
                <span className="text-sm font-semibold text-stone-800">
                  {activeModalProgram.expectedMonth}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Target Batches / Eligibility
                </span>
                <span className="text-sm font-semibold text-stone-800">
                  {activeModalProgram.targetBatches}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa] sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Stipend, Perks & Offer Trajectory
                </span>
                <span className="text-sm font-bold text-emerald-700">
                  {activeModalProgram.stipendOrBenefit}
                </span>
              </div>
            </div>

            {/* Selection Process */}
            <div className="mb-6">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400 mb-2 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Selection Process & Interview Stages
              </h4>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-700 font-medium leading-relaxed">
                {activeModalProgram.selectionProcess}
              </div>
            </div>

            {/* Key Requirements Checklist */}
            <div className="mb-8">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Core Requirements & Profile Fit
              </h4>
              <ul className="space-y-2">
                {activeModalProgram.keyRequirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-stone-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Modal Actions */}
            <div className="pt-5 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              {/* Registration Tracking Action */}
              {registeredIds.includes(activeModalProgram.id) ? (
                <button
                  onClick={() => toggleRegisterProgram(activeModalProgram.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-100 hover:bg-emerald-200 text-xs font-bold text-emerald-900 transition cursor-pointer"
                  title="Click to unmark registration"
                >
                  <Check className="h-4 w-4 text-emerald-700" />
                  <span>✓ Registered (Click to unmark)</span>
                </button>
              ) : (
                <button
                  onClick={() => toggleRegisterProgram(activeModalProgram.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-900 transition cursor-pointer shadow-2xs"
                  title="Mark that you registered on the official portal"
                >
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span>✓ I Registered for this Program</span>
                </button>
              )}

              {/* Direct Official Program Portal Link */}
              <a
                href={activeModalProgram.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-black text-white font-bold text-xs shadow-xs hover:shadow transition cursor-pointer"
              >
                <span>Official Program Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
