import React, { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  X,
  Info,
  Sparkles,
  Send,
  Calendar,
  MapPin,
} from 'lucide-react';
import { COMPANY_HIRING_CYCLES, type CompanyHiringCycle } from '../data/hiringData';

interface CompanyHiringCyclesProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MonthSegment {
  start: number; // 1-12 inclusive
  end: number;   // 1-12 inclusive
}

function getMonthSegments(months: number[]): MonthSegment[] {
  if (!months || months.length === 0) return [];
  const sorted = Array.from(new Set(months.filter((m) => m >= 1 && m <= 12))).sort((a, b) => a - b);
  if (sorted.length === 0) return [];

  const segments: MonthSegment[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      segments.push({ start, end: prev });
      start = sorted[i];
      prev = sorted[i];
    }
  }
  segments.push({ start, end: prev });
  return segments;
}

function formatShortStatus(company: CompanyHiringCycle): string {
  if (company.currentStatus === 'OPEN_NOW') return 'Hiring now';
  if (company.currentStatus === 'CLOSED_WAIT_NEXT') return 'Closed';
  const reopen = company.nextCycleReopens?.trim();
  if (!reopen) return 'Opens later';
  if (reopen.toLowerCase().includes('periodic')) {
    return `Opens ${company.primaryIntakeMonths.split('(')[0].trim()}`;
  }
  return reopen.length > 18 ? `Opens ${company.primaryIntakeMonths.split(/[,/–(]/)[0].trim()}` : reopen;
}

export const CompanyHiringCycles: React.FC<CompanyHiringCyclesProps> = ({
  onSelectCompanyForPitch,
}) => {
  const currentMonth = new Date().getMonth() + 1; // 1..12
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'OPEN_NOW' | 'UPCOMING_SOON' | 'CLOSED_WAIT_NEXT'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeModalCompany, setActiveModalCompany] = useState<CompanyHiringCycle | null>(null);

  const categories = useMemo(() => {
    const set = new Set(COMPANY_HIRING_CYCLES.map((c) => c.category));
    return ['ALL', ...Array.from(set)];
  }, []);

  const counts = useMemo(() => {
    const hiringNow = COMPANY_HIRING_CYCLES.filter((c) => c.currentStatus === 'OPEN_NOW').length;
    const opensNext = COMPANY_HIRING_CYCLES.filter((c) => c.currentStatus === 'UPCOMING_SOON').length;
    const closed = COMPANY_HIRING_CYCLES.filter((c) => c.currentStatus === 'CLOSED_WAIT_NEXT').length;
    const janFebCount = COMPANY_HIRING_CYCLES.filter(
      (c) => c.activeMonths.includes(1) || c.activeMonths.includes(2) || (c.upcomingMonths || []).some((m) => m === 1 || m === 2)
    ).length;
    return {
      all: COMPANY_HIRING_CYCLES.length,
      hiringNow,
      opensNext,
      closed,
      janFebCount,
    };
  }, []);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return COMPANY_HIRING_CYCLES.filter((c) => {
      const matchesStatus = selectedStatus === 'ALL' || c.currentStatus === selectedStatus;
      const matchesCategory = selectedCategory === 'ALL' || c.category === selectedCategory;
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.locations.some((l) => l.toLowerCase().includes(q)) ||
        c.primaryIntakeMonths.toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesSearch;
    }).sort((a, b) => {
      const rank = { OPEN_NOW: 0, UPCOMING_SOON: 1, CLOSED_WAIT_NEXT: 2 };
      if (rank[a.currentStatus] !== rank[b.currentStatus]) {
        return rank[a.currentStatus] - rank[b.currentStatus];
      }
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, selectedStatus, selectedCategory]);

  return (
    <div className="space-y-5 pb-16 font-sans text-zinc-900 bg-white">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-zinc-900 leading-tight">
            Hiring cycles
          </h1>
          <p className="text-[15px] text-zinc-500 mt-1">
            Who is hiring this month, and when others typically open again.
          </p>
        </div>

        <div className="text-sm text-zinc-500 tabular-nums shrink-0">
          <strong className="text-zinc-900 font-semibold">{counts.hiringNow}</strong> hiring now
          <span className="mx-2 text-zinc-300">·</span>
          <strong className="text-zinc-900 font-semibold">{counts.janFebCount}</strong> open in Jan – Feb
        </div>
      </div>

      {/* Prominent Historical Estimate & Caveat Note for Students */}
      <div className="bg-[#FFFBEB] border border-[#F3E2A6] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <div className="text-[13px] text-zinc-800 leading-relaxed space-y-1">
          <p>
            <strong className="font-semibold text-zinc-950">How this timeline is calculated:</strong>{' '}
            These hiring windows show when each company <em>usually</em> opens campus and off-campus hiring based on previous years' recruitment patterns. Click any row to see its past interview rounds and preparation tips.
          </p>
          <p className="text-zinc-700">
            <strong className="font-semibold text-zinc-900">Keep in mind — dates are not fixed:</strong>{' '}
            Actual openings change year-to-year based on new project pipelines, team budgets, hiring freezes, layoffs, or roles filling early. Do not stick only to this calendar — check <strong className="font-semibold">Openings</strong> regularly and send direct <strong className="font-semibold">Outreach</strong> messages throughout the year.
          </p>
        </div>
      </div>

      {/* Filter Pills + Category & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'ALL' as const, label: 'All', count: counts.all },
            { id: 'OPEN_NOW' as const, label: 'Hiring now', count: counts.hiringNow },
            { id: 'UPCOMING_SOON' as const, label: 'Opens next', count: counts.opensNext },
            { id: 'CLOSED_WAIT_NEXT' as const, label: 'Closed', count: counts.closed },
          ].map((chip) => {
            const active = selectedStatus === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => setSelectedStatus(chip.id)}
                className={`h-[34px] px-3.5 rounded-full text-[13px] font-medium border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#141210] border-[#141210] text-white'
                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                <span>{chip.label}</span>
                <span className={`text-xs ${active ? 'text-zinc-300' : 'text-zinc-400'}`}>
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-[13px] text-zinc-700 focus:outline-none focus:border-zinc-400 cursor-pointer"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'All categories' : cat}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-[230px]">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search company"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search company"
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-zinc-200 bg-white text-[13.5px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
            />
          </div>
        </div>
      </div>

      {/* 12-Month Timeline Table Card */}
      <div className="bg-white border border-zinc-200 rounded-[14px] overflow-x-auto">
        <div className="min-w-[820px]">
          {/* Table Header */}
          <div className="grid grid-cols-[210px_135px_1fr] gap-4 items-center min-h-[44px] px-5 bg-white border-b border-zinc-200">
            <div className="text-xs font-semibold text-zinc-500">Company</div>
            <div className="text-xs font-semibold text-zinc-500">Status</div>
            <div className="grid grid-cols-12 text-center text-xs font-semibold text-zinc-500">
              {MONTHS.map((m, idx) => {
                const isNow = idx + 1 === currentMonth;
                return (
                  <span
                    key={m}
                    className={
                      isNow
                        ? 'text-zinc-950 font-bold border-b-[3px] border-[#F5B400] pb-1'
                        : 'py-1'
                    }
                  >
                    {m}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Company Rows */}
          {filteredCompanies.length === 0 ? (
            <div className="py-12 text-center bg-white">
              <Calendar className="h-7 w-7 text-zinc-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-700">No matching hiring cycles found</p>
              <p className="text-xs text-zinc-400 mt-1">Try resetting the filter chips or search term.</p>
            </div>
          ) : (
            filteredCompanies.map((company) => {
              const targetMonths =
                company.currentStatus === 'UPCOMING_SOON' && company.upcomingMonths?.length
                  ? company.upcomingMonths
                  : company.activeMonths;
              const segments = getMonthSegments(targetMonths);

              return (
                <div
                  key={company.id}
                  onClick={() => setActiveModalCompany(company)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveModalCompany(company);
                    }
                  }}
                  className="grid grid-cols-[210px_135px_1fr] gap-4 items-center min-h-[54px] px-5 border-t border-zinc-100 hover:bg-[#FFFBEB] transition cursor-pointer"
                >
                  {/* Company */}
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-[30px] h-[30px] rounded-lg bg-zinc-50 border border-zinc-200 text-zinc-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {company.initials}
                    </span>
                    <span className="font-semibold text-[14px] text-zinc-900 truncate">
                      {company.name}
                    </span>
                  </div>

                  {/* Status */}
                  <div className="text-[13px] truncate">
                    {company.currentStatus === 'OPEN_NOW' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <span className="w-[7px] h-[7px] rounded-full bg-emerald-600 shrink-0" />
                        <span>Hiring now</span>
                      </span>
                    ) : (
                      <span className="text-zinc-500 font-medium">
                        {formatShortStatus(company)}
                      </span>
                    )}
                  </div>

                  {/* 12-Month Track (solid #FFFBEB current-month highlight, zero gradients) */}
                  <div className="relative grid grid-cols-12 items-center h-[54px]">
                    {/* Solid column grid backdrop */}
                    <div className="absolute inset-0 grid grid-cols-12 pointer-events-none">
                      {MONTHS.map((m, idx) => (
                        <div
                          key={m}
                          className={
                            idx + 1 === currentMonth
                              ? 'bg-[#FFFBEB] h-full'
                              : 'h-full'
                          }
                        />
                      ))}
                    </div>

                    {/* Timeline Bar Segments */}
                    {segments.map((seg, i) => {
                      const barClass =
                        company.currentStatus === 'OPEN_NOW'
                          ? 'bg-[#F5B400]'
                          : company.currentStatus === 'UPCOMING_SOON'
                          ? 'bg-white border-2 border-[#141210]'
                          : 'bg-zinc-300';

                      return (
                        <div
                          key={`${company.id}-seg-${i}`}
                          style={{
                            gridColumn: `${seg.start} / ${seg.end + 1}`,
                            gridRow: 1,
                          }}
                          className={`relative z-10 h-4 rounded-full mx-0.5 ${barClass}`}
                          title={`${company.name}: ${company.primaryIntakeMonths}`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Legend Footer */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-zinc-500 pt-1">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-[18px] h-[10px] rounded-full bg-[#F5B400]" />
          <span>Hiring now</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-[18px] h-[10px] rounded-full bg-white border-2 border-[#141210]" />
          <span>Opens later</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-[18px] h-[10px] rounded-full bg-zinc-300" />
          <span>Closed</span>
        </span>
        <span className="text-zinc-400">
          Historical pattern estimates — click any company to inspect its interview rounds.
        </span>
      </div>

      {/* Detailed Interview Rounds Modal */}
      {activeModalCompany && (
        <div
          className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4"
          onClick={() => setActiveModalCompany(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl border border-zinc-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-zinc-50 border border-zinc-200 font-bold text-sm text-zinc-800 flex items-center justify-center shrink-0">
                  {activeModalCompany.initials}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-bold text-zinc-900">
                      {activeModalCompany.name}
                    </h3>
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                      {activeModalCompany.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 mt-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{activeModalCompany.locations.join(' · ')}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setActiveModalCompany(null)}
                className="p-2 rounded-lg hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Summary */}
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#F3E2A6] text-xs sm:text-sm text-zinc-800 leading-relaxed">
              <strong className="text-zinc-950 block mb-1">Overview & Historical Timing:</strong>
              <p>{activeModalCompany.quickSummary}</p>
            </div>

            {/* Key Facts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block mb-0.5">
                  Usual Hiring Window
                </span>
                <span className="text-zinc-900 font-semibold">{activeModalCompany.primaryIntakeMonths}</span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block mb-0.5">
                  Target Batches
                </span>
                <span className="text-zinc-900 font-semibold">{activeModalCompany.targetBatches.join(', ')}</span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block mb-0.5">
                  Expected Compensation
                </span>
                <span className="text-zinc-900 font-semibold">{activeModalCompany.stipend}</span>
              </div>
            </div>

            {/* Rounds */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-bold text-zinc-900">
                Typical Interview Process ({activeModalCompany.rounds.length} Stages)
              </h4>
              {activeModalCompany.rounds.map((round, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-white border border-zinc-200 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-zinc-900">{round.title}</span>
                    <span className="text-zinc-500 font-medium text-[11px] px-2 py-0.5 rounded bg-zinc-100 shrink-0">
                      {round.durationOrFormat}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">{round.description}</p>
                </div>
              ))}
            </div>

            {/* Insider Tip */}
            <div className="p-3.5 rounded-xl bg-white border border-zinc-200 text-xs text-zinc-700 flex items-start gap-2.5">
              <Sparkles className="h-4 w-4 text-[#F5B400] shrink-0 mt-0.5" />
              <div>
                <strong className="text-zinc-900 block mb-0.5">Recruiter & Prep Tip:</strong>
                <span>{activeModalCompany.insiderTip}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-2 border-t border-zinc-100 flex flex-col sm:flex-row items-center justify-between gap-3">
              <a
                href={activeModalCompany.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto py-2.5 px-6 rounded-xl bg-[#141210] hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Visit Official Careers Portal</span>
                <ExternalLink className="h-3.5 w-3.5 text-zinc-300" />
              </a>

              <button
                onClick={() => {
                  onSelectCompanyForPitch(activeModalCompany.name, 'Software Engineering Intern');
                  setActiveModalCompany(null);
                }}
                className={`w-full sm:w-auto py-2.5 px-5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  activeModalCompany.category === 'Funded Startups (YC & Peak XV)'
                    ? 'bg-[#F5B400] hover:bg-[#E5A700] text-zinc-950'
                    : 'bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-800'
                }`}
              >
                {activeModalCompany.category === 'Funded Startups (YC & Peak XV)' ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Draft 5-Line Founder Pitch</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Draft Referral Request Pitch</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
