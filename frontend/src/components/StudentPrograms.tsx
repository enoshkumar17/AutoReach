import React, { useMemo, useState, useEffect } from 'react';
import {
  Search,
  ExternalLink,
  X,
  Info,
  Sparkles,
  CheckCircle2,
  Check,
  Share2,
  GraduationCap,
} from 'lucide-react';
import { ALL_STUDENT_PROGRAMS, type StudentProgramItem } from '../data/hiringData';

interface StudentProgramsProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
  userId?: string;
  syncedRegisteredIds?: string[];
  onSyncRegister?: (id: string, active: boolean) => void;
}

function getInitials(company: string): string {
  const words = company
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\b(India|Global|Foundation)\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || company).slice(0, 2).toUpperCase();
}

function summarizeFor(prog: StudentProgramItem): string {
  const t = prog.targetBatches.toLowerCase();
  if (t.includes('1st') && t.includes('2nd') && (t.includes('women') || t.includes('female'))) {
    return '1st–2nd yr women students';
  }
  if (t.includes('1st') && t.includes('2nd')) return '1st & 2nd year students';
  if (t.includes('2nd') && (t.includes('women') || t.includes('female'))) return '2nd yr women students';
  if (t.includes('1st') && (t.includes('women') || t.includes('female'))) return '1st yr women students';
  if (t.includes('women') || t.includes('female')) return 'Women in engineering';
  if (t.includes('open source') || t.includes('college')) return 'College students (all years)';
  const clean = prog.targetBatches.split('(')[0].trim();
  return clean.length > 28 ? `${clean.slice(0, 26).trim()}...` : clean;
}

function summarizeWhen(expectedMonth: string): string {
  const lower = expectedMonth.toLowerCase();
  if (lower.includes('year-round') || lower.includes('rolling')) return 'Year-round';
  return expectedMonth
    .replace('January', 'Jan')
    .replace('February', 'Feb')
    .replace('March', 'Mar')
    .replace('April', 'Apr')
    .replace('June', 'Jun')
    .replace('July', 'Jul')
    .replace('August', 'Aug')
    .replace('September', 'Sep')
    .replace('October', 'Oct')
    .replace('November', 'Nov')
    .replace('December', 'Dec')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
}

export const StudentPrograms: React.FC<StudentProgramsProps> = ({
  userId,
  syncedRegisteredIds,
  onSyncRegister,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [activeModalProgram, setActiveModalProgram] = useState<StudentProgramItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const storageKey = userId
    ? `autoreach_${userId}_registered_programs`
    : 'autoreach_guest_registered_programs';

  const [registeredIds, setRegisteredIds] = useState<string[]>(() => {
    if (syncedRegisteredIds) return syncedRegisteredIds;
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (syncedRegisteredIds !== undefined) {
      setRegisteredIds(syncedRegisteredIds);
    }
  }, [syncedRegisteredIds]);

  const toggleRegisterProgram = (id: string) => {
    const isActive = !registeredIds.includes(id);
    const updated = isActive
      ? [...registeredIds, id]
      : registeredIds.filter((item) => item !== id);
    setRegisteredIds(updated);
    onSyncRegister?.(id, isActive);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleShare = (e: React.MouseEvent, prog: StudentProgramItem) => {
    e.stopPropagation();
    const shareText = `🎓 ${prog.name} (${prog.company})\nFor: ${prog.targetBatches}\nBenefit: ${prog.stipendOrBenefit}\nExpected: ${prog.expectedMonth}\nLink: ${prog.officialUrl}\n\nFound on AutoReach`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText);
    }
    setCopiedId(prog.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const filterPills = useMemo(
    () => [
      { id: 'ALL', label: 'All', count: ALL_STUDENT_PROGRAMS.length },
      {
        id: 'FIRST_SECOND_YEAR',
        label: '1st and 2nd year',
        count: ALL_STUDENT_PROGRAMS.filter(
          (p) =>
            p.targetBatches.toLowerCase().includes('1st') ||
            p.targetBatches.toLowerCase().includes('2nd') ||
            p.name.toLowerCase().includes('step') ||
            p.name.toLowerCase().includes('star')
        ).length,
      },
      {
        id: 'HIGH_STIPEND',
        label: 'Stipend ₹50k+',
        count: ALL_STUDENT_PROGRAMS.filter(
          (p) => p.stipendOrBenefit.includes('₹') || p.stipendOrBenefit.includes('$')
        ).length,
      },
      {
        id: 'OPEN_SOURCE',
        label: 'Open source',
        count: ALL_STUDENT_PROGRAMS.filter(
          (p) =>
            p.name.toLowerCase().includes('gsoc') ||
            p.name.toLowerCase().includes('lfx') ||
            p.name.toLowerCase().includes('mlh') ||
            p.name.toLowerCase().includes('outreachy') ||
            p.overview.toLowerCase().includes('open-source')
        ).length,
      },
      {
        id: 'AMBASSADORS',
        label: 'Ambassadors',
        count: ALL_STUDENT_PROGRAMS.filter(
          (p) => p.type === 'Leadership & Community Programs'
        ).length,
      },
      {
        id: 'OPEN_NOW',
        label: 'Open now',
        count: ALL_STUDENT_PROGRAMS.filter((p) => p.status === 'OPEN_NOW').length,
      },
    ],
    []
  );

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return ALL_STUDENT_PROGRAMS.filter((prog) => {
      const matchesSearch =
        !q ||
        prog.name.toLowerCase().includes(q) ||
        prog.company.toLowerCase().includes(q) ||
        prog.overview.toLowerCase().includes(q) ||
        prog.stipendOrBenefit.toLowerCase().includes(q) ||
        prog.targetBatches.toLowerCase().includes(q);

      let matchesPill = true;
      if (selectedFilter === 'FIRST_SECOND_YEAR') {
        matchesPill =
          prog.targetBatches.toLowerCase().includes('1st') ||
          prog.targetBatches.toLowerCase().includes('2nd') ||
          prog.name.toLowerCase().includes('step') ||
          prog.name.toLowerCase().includes('star');
      } else if (selectedFilter === 'HIGH_STIPEND') {
        matchesPill =
          prog.stipendOrBenefit.includes('₹') || prog.stipendOrBenefit.includes('$');
      } else if (selectedFilter === 'OPEN_SOURCE') {
        matchesPill =
          prog.name.toLowerCase().includes('gsoc') ||
          prog.name.toLowerCase().includes('lfx') ||
          prog.name.toLowerCase().includes('mlh') ||
          prog.name.toLowerCase().includes('outreachy') ||
          prog.overview.toLowerCase().includes('open-source');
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
    <div className="space-y-5 pb-16 font-sans text-zinc-900 bg-white">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-zinc-900 leading-tight">
            Programs
          </h1>
          <p className="text-[15px] text-zinc-500 mt-1">
            Early internships, scholarships and fellowships for college students.
          </p>
        </div>

        <div className="text-sm text-zinc-500 tabular-nums shrink-0">
          <strong className="text-zinc-900 font-semibold">{ALL_STUDENT_PROGRAMS.length}</strong> programs
          <span className="mx-2 text-zinc-300">·</span>
          <strong className="text-emerald-700 font-semibold">{openNowCount}</strong> open now
        </div>
      </div>

      {/* Prominent Top Note Explaining What This Section Targets */}
      <div className="bg-[#FFFBEB] border border-[#F3E2A6] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <div className="text-[13px] text-zinc-800 leading-relaxed space-y-1">
          <p>
            <strong className="font-semibold text-zinc-950">What this is & who it's for:</strong>{' '}
            These are structured fellowships, scholarships, open-source cohorts, and diversity internships built specifically for <strong className="font-semibold">college undergraduates (especially 1st, 2nd & pre-final year students)</strong> before final-year placement season begins.
          </p>
          <p className="text-zinc-700">
            <strong className="font-semibold text-zinc-900">What these programs target:</strong>{' '}
            Paid summer apprenticeships, ₹50k–₹1.5L/mo stipends or college scholarships, 1-on-1 engineer mentorship, and fast-track return internship / Pre-Placement Interview (PPI) pipelines at top product companies and global open-source foundations.
          </p>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {filterPills.map((pill) => {
            const active = selectedFilter === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => setSelectedFilter(pill.id)}
                className={`h-[34px] px-3.5 rounded-full text-[13px] font-medium border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#141210] border-[#141210] text-white'
                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                <span>{pill.label}</span>
                <span className={`text-xs ${active ? 'text-zinc-300' : 'text-zinc-400'}`}>
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-[240px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search programs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search programs"
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-zinc-200 bg-white text-[13.5px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {/* 3-Column Card Grid */}
      {filteredPrograms.length === 0 ? (
        <div className="py-12 text-center bg-white border border-zinc-200 rounded-[14px]">
          <GraduationCap className="h-7 w-7 text-zinc-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-zinc-700">No matching programs found</p>
          <p className="text-xs text-zinc-400 mt-1">Try another filter chip or clear your search.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPrograms.map((prog) => {
            const isReg = registeredIds.includes(prog.id);
            return (
              <div
                key={prog.id}
                onClick={() => setActiveModalProgram(prog)}
                className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-[14px] p-5 flex flex-col min-h-[296px] transition cursor-pointer"
              >
                {/* Card Top: Company + Status */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-[30px] h-[30px] rounded-lg bg-zinc-50 border border-zinc-200 text-zinc-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {getInitials(prog.company)}
                    </span>
                    <span className="font-semibold text-[14px] text-zinc-900 truncate">
                      {prog.company}
                    </span>
                  </div>

                  <div className="text-[12.5px] shrink-0">
                    {prog.status === 'OPEN_NOW' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <span className="w-[7px] h-[7px] rounded-full bg-emerald-600" />
                        <span>Open</span>
                      </span>
                    ) : prog.status === 'UPCOMING_SOON' ? (
                      <span className="text-zinc-500 font-medium">Opens soon</span>
                    ) : (
                      <span className="text-zinc-500">Annual</span>
                    )}
                    {isReg && (
                      <span className="ml-1.5 text-[11px] font-bold text-emerald-700">✓</span>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h3 className="text-[17px] font-bold tracking-tight text-zinc-900 mt-4 mb-3 leading-snug line-clamp-2 min-h-[44px]">
                  {prog.name}
                </h3>

                {/* Benefit Box */}
                <div className="bg-[#FFF8E1] border border-[#F3E2A6] rounded-[10px] px-3 py-2.5 text-[13px] font-semibold text-zinc-900 mb-3">
                  <span className="line-clamp-2">{prog.stipendOrBenefit}</span>
                </div>

                {/* Meta Rows */}
                <div className="flex items-center justify-between gap-3 py-1.5 border-t border-zinc-100 text-[13px]">
                  <span className="text-zinc-500 shrink-0">For</span>
                  <span className="font-semibold text-zinc-900 text-right truncate">
                    {summarizeFor(prog)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5 border-t border-zinc-100 text-[13px]">
                  <span className="text-zinc-500 shrink-0">When</span>
                  <span className="font-semibold text-zinc-900 text-right">
                    {summarizeWhen(prog.expectedMonth)}
                  </span>
                </div>

                {/* Footer Actions */}
                <div className="flex gap-2 mt-auto pt-4">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveModalProgram(prog);
                    }}
                    className="flex-1 h-9 px-4 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-[13px] font-semibold text-zinc-900 transition cursor-pointer"
                  >
                    Details
                  </button>
                  <a
                    href={prog.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 h-9 px-4 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-[13px] font-semibold text-zinc-950 inline-flex items-center justify-center transition"
                  >
                    Apply
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Program Details Modal */}
      {activeModalProgram && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/50"
          onClick={() => setActiveModalProgram(null)}
        >
          <div
            className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveModalProgram(null)}
              className="absolute top-5 right-5 p-2 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 mb-5 pr-8">
              <div className="w-11 h-11 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(activeModalProgram.company)}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    {activeModalProgram.company}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 text-zinc-700">
                    {activeModalProgram.type}
                  </span>
                  {activeModalProgram.status === 'OPEN_NOW' && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Open now
                    </span>
                  )}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-zinc-900">
                  {activeModalProgram.name}
                </h3>
              </div>
            </div>

            {/* Overview */}
            <div className="p-4 rounded-xl bg-white border border-zinc-200 mb-5">
              <p className="text-sm text-zinc-700 leading-relaxed">
                {activeModalProgram.overview}
              </p>
            </div>

            {/* Key Facts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div className="p-3.5 rounded-xl border border-zinc-200 bg-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Expected Timeline
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalProgram.expectedMonth}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 bg-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Target Batches / Eligibility
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalProgram.targetBatches}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-[#F3E2A6] bg-[#FFFBEB] sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  Stipend, Perks & Offer Trajectory
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalProgram.stipendOrBenefit}
                </span>
              </div>
            </div>

            {/* Selection Process */}
            <div className="mb-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#F5B400]" /> Selection Process & Interview Stages
              </h4>
              <div className="p-3.5 rounded-xl border border-zinc-200 bg-white text-xs text-zinc-700 font-medium leading-relaxed">
                {activeModalProgram.selectionProcess}
              </div>
            </div>

            {/* Key Requirements */}
            <div className="mb-6">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Core Requirements & Profile Fit
              </h4>
              <ul className="space-y-2">
                {activeModalProgram.keyRequirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-zinc-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F5B400] mt-1.5 shrink-0" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => toggleRegisterProgram(activeModalProgram.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    registeredIds.includes(activeModalProgram.id)
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {registeredIds.includes(activeModalProgram.id)
                      ? 'Registered (Click to unmark)'
                      : 'Mark as Registered'}
                  </span>
                </button>

                <button
                  onClick={(e) => handleShare(e, activeModalProgram)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{copiedId === activeModalProgram.id ? 'Copied!' : 'Copy Summary'}</span>
                </button>
              </div>

              <a
                href={activeModalProgram.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-zinc-950 font-semibold text-xs transition cursor-pointer"
              >
                <span>Apply on Official Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
