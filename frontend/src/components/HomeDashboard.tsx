import React, { useMemo, useState } from 'react';
import type { TabType } from './Navbar';
import type { AuthUser, CandidateProfile, LiveListingItem, QuotaInfo } from '../types';
import {
  ALL_FLAGSHIP_HACKATHONS,
  ALL_STUDENT_PROGRAMS,
  COMPANY_HIRING_CYCLES,
} from '../data/hiringData';
import { ArrowRight, Check, RefreshCw } from 'lucide-react';

interface HomeDashboardProps {
  user: AuthUser | null;
  profile: CandidateProfile | null;
  onNavigate: (
    tab: TabType,
    extraState?: { searchQuery?: string; company?: string; role?: string }
  ) => void;
  onOpenAuth: () => void;
  applicationsCount: number;
  quotaInfo: QuotaInfo | null;
  hasGmailConfig: boolean;
  liveStats: { openCount: number; freshCount: number };
  liveListings: LiveListingItem[];
  lastFetchedAt?: string | null;
  onRefreshListings?: () => Promise<void>;
  syncedArchivedIds?: string[];
  syncedAppliedIds?: string[];
}

function getCompanyMonogram(name: string): string {
  if (!name) return 'CO';
  const clean = name.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || 'CO';
}

function readStoredIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  profile,
  onNavigate,
  onOpenAuth,
  applicationsCount,
  quotaInfo,
  hasGmailConfig,
  liveStats,
  liveListings,
  lastFetchedAt,
  onRefreshListings,
  syncedArchivedIds,
  syncedAppliedIds,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Live Date formatting
  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const candidateName = user?.name
    ? user.name.trim().split(' ')[0]
    : profile?.fullName
    ? profile.fullName.trim().split(' ')[0]
    : 'Zero';

  // Profile setup checks
  const hasBatchBranch = !!(profile?.targetBatch && (profile?.degree || profile?.college));
  const hasResume = !!profile?.hasResume;
  const setupDoneCount =
    (hasBatchBranch ? 1 : 0) + (hasResume ? 1 : 0) + (hasGmailConfig ? 1 : 0);

  // Respect per-user synced DB archived & applied items (fallback to localStorage for guests)
  const userPrefix = user?.id ? `autoreach_${user.id}` : 'autoreach_guest';
  const archivedIdSet = useMemo(
    () => (syncedArchivedIds ? new Set(syncedArchivedIds) : readStoredIdSet(`${userPrefix}_archived_jobs`)),
    [syncedArchivedIds, userPrefix, liveListings]
  );
  const appliedIdSet = useMemo(
    () => (syncedAppliedIds ? new Set(syncedAppliedIds) : readStoredIdSet(`${userPrefix}_applied_jobs`)),
    [syncedAppliedIds, userPrefix, liveListings]
  );

  // Live open roles sorted by student batch relevance then newest (<48h fresh roles on top)
  const preferredBatch = profile?.targetBatch || 2027;
  const openRoles = useMemo(() => {
    return liveListings
      .filter(
        (item) =>
          item.status === 'open' &&
          !archivedIdSet.has(item.id) &&
          !appliedIdSet.has(item.id)
      )
      .sort((a, b) => {
        const aFresh = a.isUrgentFresh || a.hoursOld <= 48 ? 1 : 0;
        const bFresh = b.isUrgentFresh || b.hoursOld <= 48 ? 1 : 0;
        if (bFresh !== aFresh) return bFresh - aFresh;
        const aStudent = a.eligibleBatches.some((yr) => yr >= 2025 || yr === preferredBatch) ? 1 : 0;
        const bStudent = b.eligibleBatches.some((yr) => yr >= 2025 || yr === preferredBatch) ? 1 : 0;
        if (bStudent !== aStudent) return bStudent - aStudent;
        return a.hoursOld - b.hoursOld;
      });
  }, [liveListings, archivedIdSet, appliedIdSet, preferredBatch]);

  const freshRoles = useMemo(
    () => openRoles.filter((item) => item.isUrgentFresh || item.hoursOld <= 48),
    [openRoles]
  );

  const featuredRole = freshRoles[0] || openRoles[0] || null;
  const secondaryRoles = useMemo(
    () => (featuredRole ? openRoles.filter((r) => r.id !== featuredRole.id).slice(0, 3) : []),
    [openRoles, featuredRole]
  );
  const recentDrops = useMemo(
    () => (freshRoles.length > 0 ? freshRoles : openRoles).slice(0, 4),
    [freshRoles, openRoles]
  );

  // Dynamic directory counts from hiringData.ts
  const totalOpenings = liveListings.length > 0 ? openRoles.length : liveStats.openCount;
  const freshOpeningsCount = liveListings.length > 0 ? freshRoles.length : liveStats.freshCount;

  const hiringStats = useMemo(() => {
    const currentMonth = new Date().getMonth() + 1;
    const nextMonth = (currentMonth % 12) + 1;
    const twoMonthsOut = ((currentMonth + 1) % 12) + 1;

    const openNow = COMPANY_HIRING_CYCLES.filter((c) => c.currentStatus === 'OPEN_NOW').length;
    const activeThisMonth = COMPANY_HIRING_CYCLES.filter(
      (c) => c.currentStatus !== 'OPEN_NOW' && (c.upcomingMonths.includes(nextMonth) || c.upcomingMonths.includes(twoMonthsOut))
    ).length;

    return { openNow, upcomingCount: activeThisMonth };
  }, []);

  const hackathonStats = useMemo(() => {
    const openNow = ALL_FLAGSHIP_HACKATHONS.filter((h) => h.status === 'OPEN_NOW').length;
    const directPpi = ALL_FLAGSHIP_HACKATHONS.filter(
      (h) =>
        h.category === 'Hiring & PPI Challenge' ||
        h.rewards.toLowerCase().includes('ppi') ||
        h.rewards.toLowerCase().includes('interview')
    ).length;
    return {
      displayCount: openNow > 0 ? openNow : ALL_FLAGSHIP_HACKATHONS.length,
      directPpi,
    };
  }, []);

  const programStats = useMemo(() => {
    const openOrAnnual = ALL_STUDENT_PROGRAMS.filter(
      (p) => p.status === 'OPEN_NOW' || p.status === 'ANNUAL'
    ).length;
    const earlyYearCount = ALL_STUDENT_PROGRAMS.filter((p) => {
      const t = p.targetBatches.toLowerCase();
      return t.includes('1st') || t.includes('2nd') || t.includes('all') || t.includes('freshm');
    }).length;
    return {
      displayCount: openOrAnnual > 0 ? openOrAnnual : ALL_STUDENT_PROGRAMS.length,
      earlyYearCount,
    };
  }, []);

  const sentToday = quotaInfo?.sentToday ?? 0;
  const dailyLimit = quotaInfo?.dailySafeLimit ?? 50;
  const remainingToday = quotaInfo?.remainingSafe ?? Math.max(0, dailyLimit - sentToday);

  const lastSyncLabel = useMemo(() => {
    if (!lastFetchedAt) return 'Live ATS feed active';
    const d = new Date(lastFetchedAt);
    if (isNaN(d.getTime())) return 'Live ATS feed active';
    return `Last synced ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }, [lastFetchedAt]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onNavigate('live', { searchQuery: searchQuery.trim() });
    } else {
      onNavigate('live');
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshListings || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefreshListings();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="w-full text-[#18181B] font-sans antialiased">
      {/* 1. Header: Greeting & Quick Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#18181B] mb-1">
            {greeting}, {candidateName}
          </h1>
          <div className="text-sm font-medium text-[#71717A] flex items-center gap-2 flex-wrap">
            <span>{todayFormatted}</span>
            <span>·</span>
            <span className="text-xs">{lastSyncLabel}</span>
            {onRefreshListings && (
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#18181B] hover:text-[#F5B400] transition-colors cursor-pointer disabled:opacity-50"
                title="Refresh live ATS feed"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Syncing…' : 'Sync'}</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search companies or roles"
            aria-label="Search"
            className="h-[38px] w-full sm:w-[280px] bg-white border border-[#D4D4D8] rounded-[7px] px-3.5 text-sm text-[#18181B] placeholder-[#A1A1AA] outline-none focus:border-[#18181B] focus:ring-1 focus:ring-[#18181B] transition-all"
          />
        </form>
      </div>

      {/* 2. Top Grid: Fresh Live Hero Card (2fr) + Profile Setup Card (1fr) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-7">
        {/* Left Hero Card (2 columns wide) */}
        <section
          aria-label="Fresh openings"
          className="lg:col-span-2 bg-[#111111] text-white rounded-xl p-6 flex flex-col justify-between shadow-sm border border-[#27272A]"
        >
          {featuredRole ? (
            <div>
              <div className="text-[#F5B400] font-semibold text-[13px] mb-1.5 flex items-center justify-between gap-2">
                <span>{freshRoles.length > 0 ? 'Posted in the last 48 hours' : 'Top open role right now'}</span>
                <button
                  onClick={() => onNavigate('live')}
                  className="text-xs text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                >
                  View all {totalOpenings} &rarr;
                </button>
              </div>
              <div className="text-xl sm:text-[22px] font-bold tracking-tight mb-4">
                {freshRoles.length > 0
                  ? `${freshRoles.length} ${freshRoles.length === 1 ? 'role' : 'roles'} freshly posted (<48h)`
                  : `${totalOpenings} open student roles active`}
              </div>

              {/* Featured Live Role Tile */}
              <div className="bg-[#1C1C1C] border border-[#333333] rounded-[10px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-[7px] bg-[#2A2A2A] border border-[#3A3A3A] text-[#D4D4D8] text-xs font-bold flex items-center justify-center shrink-0">
                    {getCompanyMonogram(featuredRole.company)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-base text-white mb-0.5 truncate">
                      {featuredRole.company}
                    </div>
                    <div className="text-[#A1A1AA] text-xs sm:text-[13px] truncate">
                      {featuredRole.title} · {featuredRole.locations[0] || 'India / Remote'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-end">
                  <div className="text-right">
                    <div className="text-xl sm:text-[26px] font-bold text-[#F5B400] tracking-tight leading-none font-mono">
                      {featuredRole.postedAgoLabel}
                    </div>
                    <div className="text-[#A1A1AA] text-xs mt-1">
                      {featuredRole.eligibleBatchesLabel || 'Verified open'}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      window.open(featuredRole.url, '_blank', 'noopener,noreferrer')
                    }
                    className="h-11 px-6 rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer shrink-0"
                  >
                    Apply
                  </button>
                </div>
              </div>

              {/* Also open now */}
              {secondaryRoles.length > 0 && (
                <>
                  <div className="mt-4 text-[13px] text-[#A1A1AA] font-semibold mb-2">
                    Also open right now
                  </div>

                  <div className="space-y-1">
                    {secondaryRoles.map((role) => (
                      <div
                        key={role.id}
                        className="flex items-center justify-between py-2 border-t border-[#2E2E2E] text-[13.5px] text-[#D4D4D8] gap-3"
                      >
                        <span className="truncate">
                          <b className="text-white font-semibold mr-2">{role.company}</b>
                          <span className="text-[#D4D4D8]">{role.title}</span>
                        </span>
                        <span className="shrink-0 ml-2 flex items-center gap-3">
                          <span className="text-[#A1A1AA] text-xs font-mono">
                            {role.postedAgoLabel}
                          </span>
                          <button
                            onClick={() =>
                              window.open(role.url, '_blank', 'noopener,noreferrer')
                            }
                            className="text-[#F5B400] hover:underline font-semibold cursor-pointer"
                          >
                            Apply
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="py-10 flex flex-col items-start justify-center">
              <div className="text-[#F5B400] font-semibold text-[13px] mb-1">Live ATS Radar</div>
              <div className="text-xl font-bold mb-2">Fetching verified open roles…</div>
              <p className="text-[#A1A1AA] text-sm mb-4">
                All closed drives are automatically filtered out of your priority feed.
              </p>
              <button
                onClick={() => onNavigate('live')}
                className="h-10 px-5 rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer"
              >
                Open feed
              </button>
            </div>
          )}
        </section>

        {/* Right Setup Profile Card (1 column wide) */}
        <section className="bg-white border border-[#E4E4E7] rounded-[10px] p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <h3 className="text-base font-semibold text-[#18181B] mb-1">Set up your profile</h3>
            <p className="text-[#71717A] text-[13px] leading-relaxed mb-3.5">
              {setupDoneCount} of 3 done. Then you only see roles that fit you.
            </p>

            {/* Progress bar */}
            <div className="h-1.5 w-full bg-[#E4E4E7] rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-[#F5B400] rounded-full transition-all duration-300"
                style={{ width: `${(setupDoneCount / 3) * 100}%` }}
              />
            </div>

            {/* Checklist */}
            <div className="space-y-0.5">
              <button
                onClick={() => onNavigate('profile')}
                className="w-full flex items-center gap-3 py-2.5 border-t border-[#E4E4E7] text-[13.5px] font-medium text-left hover:text-[#18181B] transition-colors cursor-pointer group"
              >
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    hasBatchBranch
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#D4D4D8] group-hover:border-[#A1A1AA]'
                  }`}
                >
                  {hasBatchBranch && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className={hasBatchBranch ? 'line-through text-[#71717A]' : 'text-[#3F3F46]'}>
                  Add your batch and branch
                </span>
              </button>

              <button
                onClick={() => onNavigate('profile')}
                className="w-full flex items-center gap-3 py-2.5 border-t border-[#E4E4E7] text-[13.5px] font-medium text-left hover:text-[#18181B] transition-colors cursor-pointer group"
              >
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    hasResume
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#D4D4D8] group-hover:border-[#A1A1AA]'
                  }`}
                >
                  {hasResume && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className={hasResume ? 'line-through text-[#71717A]' : 'text-[#3F3F46]'}>
                  Upload your resume
                </span>
              </button>

              <button
                onClick={() => onNavigate('settings')}
                className="w-full flex items-center gap-3 py-2.5 border-t border-[#E4E4E7] text-[13.5px] font-medium text-left hover:text-[#18181B] transition-colors cursor-pointer group"
              >
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    hasGmailConfig
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#D4D4D8] group-hover:border-[#A1A1AA]'
                  }`}
                >
                  {hasGmailConfig && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className={hasGmailConfig ? 'line-through text-[#71717A]' : 'text-[#3F3F46]'}>
                  Connect Gmail to send emails
                </span>
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              if (!user) onOpenAuth();
              else if (!hasResume || !hasBatchBranch) onNavigate('profile');
              else if (!hasGmailConfig) onNavigate('settings');
              else onNavigate('profile');
            }}
            className="w-full h-11 mt-4 rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer"
          >
            {!user
              ? 'Sign in to save setup'
              : !hasResume
              ? 'Add resume'
              : !hasBatchBranch
              ? 'Complete profile'
              : !hasGmailConfig
              ? 'Connect Gmail'
              : 'View profile'}
          </button>
        </section>
      </div>

      {/* 3. Section: What is open now (4 Stat Cards) */}
      <div className="mb-7">
        <h2 className="text-base font-semibold text-[#18181B] mb-3.5">What is open now</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Openings */}
          <button
            onClick={() => onNavigate('live')}
            className="bg-white border border-[#E4E4E7] hover:border-[#18181B] rounded-[10px] p-5 text-left transition-colors cursor-pointer group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {totalOpenings}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Openings</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className={`text-xs font-semibold ${freshOpeningsCount > 0 ? 'text-[#DC2626]' : 'text-[#71717A]'}`}>
              {freshOpeningsCount > 0 ? `${freshOpeningsCount} posted in <48h` : 'Direct ATS verified'}
            </div>
          </button>

          {/* Card 2: Companies hiring now */}
          <button
            onClick={() => onNavigate('cycles')}
            className="bg-white border border-[#E4E4E7] hover:border-[#18181B] rounded-[10px] p-5 text-left transition-colors cursor-pointer group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {hiringStats.openNow}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Companies hiring now</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              {hiringStats.upcomingCount} opening next cycle
            </div>
          </button>

          {/* Card 3: Hackathons open */}
          <button
            onClick={() => onNavigate('hackathons')}
            className="bg-white border border-[#E4E4E7] hover:border-[#18181B] rounded-[10px] p-5 text-left transition-colors cursor-pointer group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {hackathonStats.displayCount}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Hackathons open</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              {hackathonStats.directPpi} give interview calls
            </div>
          </button>

          {/* Card 4: Programs open */}
          <button
            onClick={() => onNavigate('programs')}
            className="bg-white border border-[#E4E4E7] hover:border-[#18181B] rounded-[10px] p-5 text-left transition-colors cursor-pointer group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {programStats.displayCount}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Programs open</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              {programStats.earlyYearCount} for 1st and 2nd year
            </div>
          </button>
        </div>
      </div>

      {/* 4. Bottom Grid: New in last 48 hours (2fr) + Email recruiter (1fr) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        {/* New in the last 48 hours table */}
        <section className="lg:col-span-2 bg-white border border-[#E4E4E7] rounded-[10px] overflow-hidden shadow-xs">
          <div className="p-4 sm:px-5 sm:pt-4 sm:pb-3 border-b border-[#E4E4E7] flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#18181B]">
              {freshRoles.length > 0 ? 'New in the last 48 hours' : 'Latest open roles'}
            </h3>
            <button
              onClick={() => onNavigate('live')}
              className="text-xs font-semibold text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
            >
              See all &rarr;
            </button>
          </div>

          {recentDrops.length > 0 ? (
            <div className="divide-y divide-[#E4E4E7]">
              {recentDrops.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onNavigate('live', { searchQuery: item.company })}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-[180px] sm:w-[200px] shrink-0">
                    <span className="w-[30px] h-[30px] rounded-[7px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {getCompanyMonogram(item.company)}
                    </span>
                    <span className="font-semibold text-[14.5px] text-[#18181B] truncate">
                      {item.company}
                    </span>
                  </div>
                  <div className="text-sm text-[#3F3F46] flex-1 truncate">{item.title}</div>
                  <div className="text-sm text-[#71717A] sm:w-36 truncate">
                    {item.locations[0] || 'India / Remote'}
                  </div>
                  <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
                    <span className="text-xs font-mono text-[#71717A]">{item.postedAgoLabel}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(item.url, '_blank', 'noopener,noreferrer');
                      }}
                      className="h-9 px-4 rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-8 text-sm text-[#71717A]">
              Checking official ATS portals for new openings…
            </div>
          )}
        </section>

        {/* Email a recruiter card */}
        <section className="bg-white border border-[#E4E4E7] rounded-[10px] p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <h3 className="text-base font-semibold text-[#18181B] mb-1.5">Email a recruiter</h3>
            <p className="text-[#71717A] text-[13px] leading-relaxed mb-4">
              Paste a recruiter’s post. Get an email you can send in about 10 seconds.
            </p>
            <button
              onClick={() => onNavigate('outreach')}
              className="w-full h-11 rounded-[7px] bg-[#18181B] hover:bg-[#27272A] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Write an email
            </button>
          </div>

          <div className="pt-4 mt-4 border-t border-[#E4E4E7] text-xs text-[#71717A] flex items-center justify-between">
            <span>
              Sent today: <b className="text-[#18181B]">{sentToday}</b> of {dailyLimit}
              {applicationsCount > 0 ? ` (${applicationsCount} total)` : ''}
            </span>
            <span className="text-emerald-700 font-semibold">{remainingToday} available</span>
          </div>
        </section>
      </div>

      {/* Footnote */}
      <div className="text-xs text-[#71717A]">
        Official ATS verified listings · Closed roles automatically excluded from Home
      </div>
    </div>
  );
};
