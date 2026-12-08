import React, { useMemo, useState, useEffect } from 'react';
import {
  Search,
  ExternalLink,
  X,
  Clock,
  Sparkles,
  Check,
  Share2,
  Trophy,
} from 'lucide-react';
import { ALL_FLAGSHIP_HACKATHONS, type HackathonItem } from '../data/hiringData';

interface HackathonsDirectoryProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
  userId?: string;
  syncedRegisteredIds?: string[];
  onSyncRegister?: (id: string, active: boolean) => void;
}

function shortCompanyName(company: string): string {
  return company
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\b(India|Global Tech|Systems)\b/gi, '')
    .trim() || company;
}

function getInitials(company: string): string {
  const words = shortCompanyName(company)
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || company).slice(0, 2).toUpperCase();
}

function summarizeReward(hack: HackathonItem): string {
  const r = hack.rewards;
  const lower = r.toLowerCase();
  if (lower.includes('6-month') && lower.includes('intern')) return '6-mo Intern + PPO';
  if (lower.includes('summer') && lower.includes('analyst')) return 'Summer Analyst Role';
  if (lower.includes('ppi') && lower.includes('intern')) return 'Intern + Direct PPI';
  if (lower.includes('ppi')) return 'Direct PPI Offer';
  if (lower.includes('interview') || lower.includes('fast-track')) return 'Fast-track Interview';
  if (lower.includes('full-time') || lower.includes('sde')) return 'Intern & FTE Offer';
  if (r.includes('$100,000')) return '$100k Global Prize';
  const firstClause = r.split(/[\(+–]/)[0].trim();
  return firstClause.length > 22 ? `${firstClause.slice(0, 20).trim()}...` : firstClause;
}

function summarizeEligibility(hack: HackathonItem): string {
  const t = hack.targetBatches.toLowerCase();
  if (t.includes('female') || t.includes('women')) return 'Women in tech';
  if (t.includes('1st') && t.includes('2nd')) return '1st & 2nd year';
  if (t.includes('2025') && t.includes('2027')) return '2025 – 2027';
  if (t.includes('2026') && t.includes('2027')) return '2026 – 2027';
  if (t.includes('pre-final') && t.includes('final')) return 'Pre-final & final';
  if (t.includes('all engineering') || t.includes('undergraduate') || t.includes('engineering')) {
    return 'All engineering';
  }
  const clean = hack.targetBatches.split('(')[0].trim();
  return clean.length > 20 ? 'All engineering' : clean;
}

function summarizeWhen(expectedMonth: string): string {
  const lower = expectedMonth.toLowerCase();
  if (lower.includes('year-round')) return 'Year-round';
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

export const HackathonsDirectory: React.FC<HackathonsDirectoryProps> = ({
  userId,
  syncedRegisteredIds,
  onSyncRegister,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [activeModalHackathon, setActiveModalHackathon] = useState<HackathonItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const storageKey = userId
    ? `autoreach_${userId}_registered_hackathons`
    : 'autoreach_guest_registered_hackathons';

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

  const toggleRegisterHackathon = (id: string) => {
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

  const handleShare = (e: React.MouseEvent, hack: HackathonItem) => {
    e.stopPropagation();
    const shareText = `🏆 ${hack.name} (${hack.company})\nEligibility: ${hack.targetBatches}\nRewards: ${hack.rewards}\nExpected: ${hack.expectedMonth}\nLink: ${hack.officialUrl}\n\nFound on AutoReach`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText);
    }
    setCopiedId(hack.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const filterPills = useMemo(
    () => [
      { id: 'ALL', label: 'All', count: ALL_FLAGSHIP_HACKATHONS.length },
      {
        id: 'DIRECT_PPI',
        label: 'Interview offers',
        count: ALL_FLAGSHIP_HACKATHONS.filter(
          (h) =>
            h.category === 'Hiring & PPI Challenge' ||
            h.rewards.toLowerCase().includes('ppi')
        ).length,
      },
      {
        id: 'OPEN_NOW',
        label: 'Open now',
        count: ALL_FLAGSHIP_HACKATHONS.filter((h) => h.status === 'OPEN_NOW').length,
      },
      {
        id: 'WOMEN_IN_TECH',
        label: 'Women in tech',
        count: ALL_FLAGSHIP_HACKATHONS.filter(
          (h) => h.category === 'Women in Tech & Diversity'
        ).length,
      },
      {
        id: 'GLOBAL_CUPS',
        label: 'National and global',
        count: ALL_FLAGSHIP_HACKATHONS.filter(
          (h) =>
            h.category === 'Global Cup' ||
            h.category === 'Ideation & Prototyping'
        ).length,
      },
    ],
    []
  );

  const filteredHackathons = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return ALL_FLAGSHIP_HACKATHONS.filter((h) => {
      const matchesSearch =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.company.toLowerCase().includes(q) ||
        h.overview.toLowerCase().includes(q) ||
        h.rewards.toLowerCase().includes(q) ||
        h.targetBatches.toLowerCase().includes(q);

      let matchesPill = true;
      if (selectedFilter === 'DIRECT_PPI') {
        matchesPill =
          h.category === 'Hiring & PPI Challenge' ||
          h.rewards.toLowerCase().includes('ppi');
      } else if (selectedFilter === 'OPEN_NOW') {
        matchesPill = h.status === 'OPEN_NOW';
      } else if (selectedFilter === 'WOMEN_IN_TECH') {
        matchesPill = h.category === 'Women in Tech & Diversity';
      } else if (selectedFilter === 'GLOBAL_CUPS') {
        matchesPill =
          h.category === 'Global Cup' ||
          h.category === 'Ideation & Prototyping';
      }

      return matchesSearch && matchesPill;
    }).sort((a, b) => {
      if (a.status === 'OPEN_NOW' && b.status !== 'OPEN_NOW') return -1;
      if (a.status !== 'OPEN_NOW' && b.status === 'OPEN_NOW') return 1;
      if (a.status === 'UPCOMING_SOON' && b.status === 'ANNUAL_CLOSED') return -1;
      if (a.status === 'ANNUAL_CLOSED' && b.status === 'UPCOMING_SOON') return 1;
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, selectedFilter]);

  const openNowCount = ALL_FLAGSHIP_HACKATHONS.filter((h) => h.status === 'OPEN_NOW').length;

  return (
    <div className="space-y-5 pb-16 font-sans text-zinc-900 bg-white">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-zinc-900 leading-tight">
            Hackathons
          </h1>
          <p className="text-[15px] text-zinc-500 mt-1">
            Win a company hackathon, skip the resume queue. Click any row for rounds & prep tips.
          </p>
        </div>

        <div className="text-sm text-zinc-500 tabular-nums shrink-0">
          <strong className="text-zinc-900 font-semibold">{ALL_FLAGSHIP_HACKATHONS.length}</strong> hackathons
          <span className="mx-2 text-zinc-300">·</span>
          <strong className="text-emerald-700 font-semibold">{openNowCount}</strong> open now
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
            placeholder="Search company"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search hackathons"
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-zinc-200 bg-white text-[13.5px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {/* Linear Table Card */}
      <div className="bg-white border border-zinc-200 rounded-[14px] overflow-x-auto">
        <div className="min-w-[760px]">
          {/* Table Header */}
          <div className="grid grid-cols-[1.15fr_1.45fr_1.35fr_1.05fr_0.85fr_0.9fr_84px] gap-3 items-center min-h-[42px] px-4 bg-white border-b border-zinc-200 text-xs font-semibold text-zinc-500">
            <div>Company</div>
            <div>Hackathon</div>
            <div>What you can win</div>
            <div>Who can join</div>
            <div>When</div>
            <div>Status</div>
            <div />
          </div>

          {/* Rows (concise single-line glanceable content) */}
          {filteredHackathons.length === 0 ? (
            <div className="py-12 text-center bg-white">
              <Trophy className="h-7 w-7 text-zinc-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-700">No matching hackathons found</p>
              <p className="text-xs text-zinc-400 mt-1">Try another filter chip or clear your search.</p>
            </div>
          ) : (
            filteredHackathons.map((hack) => {
              const isReg = registeredIds.includes(hack.id);
              return (
                <div
                  key={hack.id}
                  onClick={() => setActiveModalHackathon(hack)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveModalHackathon(hack);
                    }
                  }}
                  className="grid grid-cols-[1.15fr_1.45fr_1.35fr_1.05fr_0.85fr_0.9fr_84px] gap-3 items-center min-h-[60px] px-4 border-t border-zinc-100 hover:bg-[#FFFBEB] transition cursor-pointer"
                >
                  {/* Company */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-[30px] h-[30px] rounded-lg bg-zinc-50 border border-zinc-200 text-zinc-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {getInitials(hack.company)}
                    </span>
                    <span className="font-semibold text-[13.5px] text-zinc-900 truncate">
                      {shortCompanyName(hack.company)}
                    </span>
                  </div>

                  {/* Hackathon Name */}
                  <div className="font-semibold text-[13.5px] text-zinc-900 truncate">
                    {hack.name}
                  </div>

                  {/* Short Tag for What You Can Win */}
                  <div className="min-w-0">
                    <span className="inline-block max-w-full truncate px-2.5 py-1 rounded-md bg-[#FFF1C2] text-zinc-900 font-semibold text-[12px]">
                      {summarizeReward(hack)}
                    </span>
                  </div>

                  {/* Short Eligibility */}
                  <div className="text-[13px] text-zinc-500 truncate">
                    {summarizeEligibility(hack)}
                  </div>

                  {/* Concise Window */}
                  <div className="text-[13px] text-zinc-800 whitespace-nowrap">
                    {summarizeWhen(hack.expectedMonth)}
                  </div>

                  {/* Status */}
                  <div className="text-[12.5px] whitespace-nowrap">
                    {hack.status === 'OPEN_NOW' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <span className="w-[7px] h-[7px] rounded-full bg-emerald-600 shrink-0" />
                        <span>Open now</span>
                      </span>
                    ) : hack.status === 'UPCOMING_SOON' ? (
                      <span className="text-zinc-500 font-medium">Opens soon</span>
                    ) : (
                      <span className="text-zinc-500">Annual cycle</span>
                    )}
                    {isReg && (
                      <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">✓</span>
                    )}
                  </div>

                  {/* Register CTA */}
                  <div className="flex justify-end">
                    <a
                      href={hack.officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="h-8 px-3.5 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-zinc-950 font-semibold text-[12.5px] inline-flex items-center justify-center transition whitespace-nowrap"
                    >
                      Register
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Detailed Modal (Full Rounds, Eligibility, Strategy & Registration Tracking) */}
      {activeModalHackathon && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/50"
          onClick={() => setActiveModalHackathon(null)}
        >
          <div
            className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveModalHackathon(null)}
              className="absolute top-5 right-5 p-2 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 mb-5 pr-8">
              <div className="w-11 h-11 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(activeModalHackathon.company)}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    {activeModalHackathon.company}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 text-zinc-700">
                    {activeModalHackathon.category}
                  </span>
                  {activeModalHackathon.status === 'OPEN_NOW' && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Open now
                    </span>
                  )}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-zinc-900">
                  {activeModalHackathon.name}
                </h3>
              </div>
            </div>

            {/* Overview */}
            <div className="p-4 rounded-xl bg-white border border-zinc-200 mb-5">
              <p className="text-sm text-zinc-700 leading-relaxed">
                {activeModalHackathon.overview}
              </p>
            </div>

            {/* Key Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div className="p-3.5 rounded-xl border border-zinc-200 bg-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Expected Timeline
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalHackathon.expectedMonth}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 bg-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Eligibility & Batches
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalHackathon.targetBatches}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-[#F3E2A6] bg-[#FFFBEB] sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  Rewards, PPI Offers & Cash Prizes
                </span>
                <span className="text-sm font-semibold text-zinc-900">
                  {activeModalHackathon.rewards}
                </span>
              </div>
            </div>

            {/* Rounds */}
            <div className="mb-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#F5B400]" /> Competition Rounds & Stages
              </h4>
              {activeModalHackathon.rounds && activeModalHackathon.rounds.length > 0 ? (
                <div className="space-y-2">
                  {activeModalHackathon.rounds.map((rnd, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-zinc-200 bg-white flex items-start gap-2.5 text-xs text-zinc-800"
                    >
                      <span className="px-2 py-0.5 rounded bg-[#FFF1C2] text-zinc-950 font-bold text-[10px] shrink-0">
                        Stage {idx + 1}
                      </span>
                      <span className="font-medium">{rnd}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-zinc-200 bg-white text-xs text-zinc-700 font-medium">
                  {activeModalHackathon.format}
                </div>
              )}
            </div>

            {/* Insider Tips */}
            {activeModalHackathon.tips && (
              <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#F3E2A6] mb-6">
                <h4 className="text-xs font-bold text-zinc-950 mb-1 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#D97706]" /> Winning Strategy & Recruiter Tip
                </h4>
                <p className="text-xs text-zinc-700 leading-relaxed">
                  {activeModalHackathon.tips}
                </p>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => toggleRegisterHackathon(activeModalHackathon.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    registeredIds.includes(activeModalHackathon.id)
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {registeredIds.includes(activeModalHackathon.id)
                      ? 'Registered (Click to unmark)'
                      : 'Mark as Registered'}
                  </span>
                </button>

                <button
                  onClick={(e) => handleShare(e, activeModalHackathon)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{copiedId === activeModalHackathon.id ? 'Copied!' : 'Copy Summary'}</span>
                </button>
              </div>

              <a
                href={activeModalHackathon.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-zinc-950 font-semibold text-xs transition cursor-pointer"
              >
                <span>Register on Official Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
