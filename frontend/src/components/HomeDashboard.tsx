import React, { useState } from 'react';
import type { TabType } from './Navbar';
import type { CandidateProfile, AuthUser } from '../types';
import { COMPANY_HIRING_CYCLES, ALL_FLAGSHIP_HACKATHONS, ALL_STUDENT_PROGRAMS } from '../data/hiringData';
import { Check, ArrowRight } from 'lucide-react';

interface HomeDashboardProps {
  user: AuthUser | null;
  profile: CandidateProfile | null;
  onNavigate: (tab: TabType, extraState?: { searchQuery?: string; company?: string; role?: string }) => void;
  onOpenAuth: () => void;
  onSelectCompanyForPitch?: (company: string, role: string) => void;
  applicationsCount: number;
  liveStats?: { openCount: number; freshCount: number };
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  profile,
  onNavigate,
  onOpenAuth,
  onSelectCompanyForPitch,
  applicationsCount,
  liveStats,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  // Live Date formatting
  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const candidateName = user?.name ? user.name.trim().split(' ')[0] : profile?.fullName ? profile.fullName.trim().split(' ')[0] : 'Zero';

  // Profile setup checks
  const hasBatchBranch = !!(profile?.targetBatch && (profile?.degree || profile?.college));
  const hasResume = !!profile?.hasResume;
  const setupDoneCount = (hasBatchBranch ? 1 : 0) + (hasResume ? 1 : 0) + (user ? 1 : 0);

  // Dynamic counts
  const totalOpenings = liveStats?.openCount || 50;
  const urgentCount = liveStats?.freshCount || 2;
  const hiringNowCount = COMPANY_HIRING_CYCLES.filter(c => c.statusLabel.includes('🟢') || c.statusLabel.toLowerCase().includes('open') || c.statusLabel.toLowerCase().includes('hiring')).length || 5;
  const hackathonsCount = ALL_FLAGSHIP_HACKATHONS.length || 5;
  const programsCount = ALL_STUDENT_PROGRAMS.length || 10;

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onNavigate('live', { searchQuery: searchQuery.trim() });
    } else {
      onNavigate('live');
    }
  };

  const handleApplyClick = (company: string, roleTitle: string, url?: string) => {
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      onNavigate('live', { searchQuery: company, role: roleTitle });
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
          <div className="text-sm font-medium text-[#71717A]">{todayFormatted}</div>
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

      {/* 2. Top Grid: Urgent Hero Card (2fr) + Profile Setup Card (1fr) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-7">
        {/* Left Hero Card (2 columns wide) */}
        <section
          aria-label="Closing soon"
          className="lg:col-span-2 bg-[#111111] text-white rounded-xl p-6 flex flex-col justify-between shadow-sm border border-[#27272A]"
        >
          <div>
            <div className="text-[#F5B400] font-semibold text-[13px] mb-1.5 flex items-center gap-1.5">
              <span>Closing soon</span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold tracking-tight mb-4">
              1 role closes in 18 hours
            </div>

            {/* Featured Urgent Role Tile */}
            <div className="bg-[#1C1C1C] border border-[#333333] rounded-[10px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="w-9 h-9 rounded-[7px] bg-[#2A2A2A] border border-[#3A3A3A] text-[#D4D4D8] text-xs font-bold flex items-center justify-center shrink-0">
                  DB
                </span>
                <div>
                  <div className="font-semibold text-base text-white mb-0.5">Deutsche Bank</div>
                  <div className="text-[#A1A1AA] text-xs sm:text-[13px]">BITS Interns Jan – June 2027 · Pune</div>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-end">
                <div className="text-right">
                  <div className="text-2xl sm:text-[32px] font-bold text-[#F5B400] tracking-tight leading-none font-mono">
                    18h
                  </div>
                  <div className="text-[#A1A1AA] text-xs">left</div>
                </div>
                <button
                  onClick={() => handleApplyClick('Deutsche Bank', 'BITS Interns Jan – June 2027', 'https://careers.db.com/')}
                  className="h-11 px-6 rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer shrink-0"
                >
                  Apply
                </button>
              </div>
            </div>

            {/* Also closing this week */}
            <div className="mt-4 text-[13px] text-[#A1A1AA] font-semibold mb-2">
              Also closing this week
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between py-2 border-t border-[#2E2E2E] text-[13.5px] text-[#D4D4D8]">
                <span>
                  <b className="text-white font-semibold mr-2">Google</b> Software Engineering Intern
                </span>
                <span className="shrink-0 ml-2">
                  <span className="text-[#A1A1AA] mr-2">2 days</span>
                  <button
                    onClick={() => handleApplyClick('Google', 'Software Engineering Intern', 'https://www.google.com/about/careers/applications/')}
                    className="text-[#F5B400] hover:underline font-semibold cursor-pointer"
                  >
                    Apply
                  </button>
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-t border-[#2E2E2E] text-[13.5px] text-[#D4D4D8]">
                <span>
                  <b className="text-white font-semibold mr-2">Microsoft</b> Software Engineer Intern
                </span>
                <span className="shrink-0 ml-2">
                  <span className="text-[#A1A1AA] mr-2">3 days</span>
                  <button
                    onClick={() => handleApplyClick('Microsoft', 'Software Engineer Intern', 'https://careers.microsoft.com/')}
                    className="text-[#F5B400] hover:underline font-semibold cursor-pointer"
                  >
                    Apply
                  </button>
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-t border-[#2E2E2E] text-[13.5px] text-[#D4D4D8]">
                <span>
                  <b className="text-white font-semibold mr-2">Rippling</b> Software Engineering Intern, 6 months
                </span>
                <span className="shrink-0 ml-2">
                  <span className="text-[#A1A1AA] mr-2">4 days</span>
                  <button
                    onClick={() => handleApplyClick('Rippling', 'Software Engineering Intern', 'https://www.rippling.com/careers')}
                    className="text-[#F5B400] hover:underline font-semibold cursor-pointer"
                  >
                    Apply
                  </button>
                </span>
              </div>
            </div>
          </div>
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
                    user
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#D4D4D8] group-hover:border-[#A1A1AA]'
                  }`}
                >
                  {user && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className={user ? 'line-through text-[#71717A]' : 'text-[#3F3F46]'}>
                  Connect Gmail to send emails
                </span>
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              if (!hasResume) onNavigate('profile');
              else if (!user) onOpenAuth();
              else onNavigate('profile');
            }}
            className="w-full h-11 mt-4 rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer"
          >
            {!hasResume ? 'Add resume' : !user ? 'Connect account' : 'View profile'}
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
            className="bg-white border border-[#E4E4E7] hover:border-[#D4D4D8] hover:bg-[#FAFAFA] rounded-[10px] p-5 text-left transition-all cursor-pointer shadow-xs group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {totalOpenings}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Openings</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-[#DC2626]">
              {urgentCount} closing soon
            </div>
          </button>

          {/* Card 2: Companies hiring now */}
          <button
            onClick={() => onNavigate('cycles')}
            className="bg-white border border-[#E4E4E7] hover:border-[#D4D4D8] hover:bg-[#FAFAFA] rounded-[10px] p-5 text-left transition-all cursor-pointer shadow-xs group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {hiringNowCount}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Companies hiring now</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              8 more open in Jan – Feb
            </div>
          </button>

          {/* Card 3: Hackathons open */}
          <button
            onClick={() => onNavigate('hackathons')}
            className="bg-white border border-[#E4E4E7] hover:border-[#D4D4D8] hover:bg-[#FAFAFA] rounded-[10px] p-5 text-left transition-all cursor-pointer shadow-xs group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {hackathonsCount}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Hackathons open</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              17 give interview calls
            </div>
          </button>

          {/* Card 4: Programs open */}
          <button
            onClick={() => onNavigate('programs')}
            className="bg-white border border-[#E4E4E7] hover:border-[#D4D4D8] hover:bg-[#FAFAFA] rounded-[10px] p-5 text-left transition-all cursor-pointer shadow-xs group"
          >
            <div className="text-[32px] font-bold tracking-tight text-[#18181B] leading-none mb-1.5 font-mono">
              {programsCount}
            </div>
            <div className="font-semibold text-sm text-[#18181B] mb-1 group-hover:text-[#F5B400] transition-colors flex items-center justify-between">
              <span>Programs open</span>
              <ArrowRight className="w-4 h-4 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs text-[#71717A]">
              9 for 1st and 2nd year
            </div>
          </button>
        </div>
      </div>

      {/* 4. Bottom Grid: New in last 48 hours (2fr) + Email recruiter (1fr) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        {/* New in the last 48 hours table */}
        <section className="lg:col-span-2 bg-white border border-[#E4E4E7] rounded-[10px] overflow-hidden shadow-xs">
          <div className="p-4 sm:px-5 sm:pt-4 sm:pb-3 border-b border-[#E4E4E7]">
            <h3 className="text-base font-semibold text-[#18181B]">New in the last 48 hours</h3>
          </div>

          <div className="divide-y divide-[#E4E4E7]">
            {/* Row 1: DB */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-[#FAFAFA] transition-colors">
              <div className="flex items-center gap-3 min-w-[200px]">
                <span className="w-[30px] h-[30px] rounded-[7px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46] text-[11px] font-bold flex items-center justify-center shrink-0">
                  DB
                </span>
                <span className="font-semibold text-[14.5px] text-[#18181B]">Deutsche Bank</span>
              </div>
              <div className="text-sm text-[#3F3F46] flex-1">BITS Interns Jan – June 2027</div>
              <div className="text-sm text-[#71717A] w-24">Pune</div>
              <button
                onClick={() => handleApplyClick('Deutsche Bank', 'BITS Interns Jan – June 2027', 'https://careers.db.com/')}
                className="h-9 px-4 rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Apply
              </button>
            </div>

            {/* Row 2: Amex */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-[#FAFAFA] transition-colors">
              <div className="flex items-center gap-3 min-w-[200px]">
                <span className="w-[30px] h-[30px] rounded-[7px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46] text-[11px] font-bold flex items-center justify-center shrink-0">
                  AE
                </span>
                <span className="font-semibold text-[14.5px] text-[#18181B]">American Express</span>
              </div>
              <div className="text-sm text-[#3F3F46] flex-1">Software Engineering Intern</div>
              <div className="text-sm text-[#71717A] w-24">Bengaluru</div>
              <button
                onClick={() => handleApplyClick('American Express', 'Software Engineering Intern', 'https://aexp.eightfold.ai/careers')}
                className="h-9 px-4 rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Apply
              </button>
            </div>

            {/* Row 3: Atlassian */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-[#FAFAFA] transition-colors">
              <div className="flex items-center gap-3 min-w-[200px]">
                <span className="w-[30px] h-[30px] rounded-[7px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46] text-[11px] font-bold flex items-center justify-center shrink-0">
                  AT
                </span>
                <span className="font-semibold text-[14.5px] text-[#18181B]">Atlassian</span>
              </div>
              <div className="text-sm text-[#3F3F46] flex-1">Software Developer Intern</div>
              <div className="text-sm text-[#71717A] w-24">Bengaluru</div>
              <button
                onClick={() => handleApplyClick('Atlassian', 'Software Developer Intern', 'https://www.atlassian.com/company/careers')}
                className="h-9 px-4 rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Apply
              </button>
            </div>
          </div>
        </section>

        {/* Email a recruiter card */}
        <section className="bg-white border border-[#E4E4E7] rounded-[10px] p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <h3 className="text-base font-semibold text-[#18181B] mb-1.5">Email a recruiter</h3>
            <p className="text-[#71717A] text-[13px] leading-relaxed mb-4">
              Paste a recruiter’s post. Get an email you can send in about 10 seconds.
            </p>
            <button
              onClick={() => {
                if (onSelectCompanyForPitch) {
                  onSelectCompanyForPitch('Deutsche Bank', 'BITS Interns Jan – June 2027');
                } else {
                  onNavigate('outreach');
                }
              }}
              className="w-full h-11 rounded-[7px] bg-[#18181B] hover:bg-[#27272A] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Write an email
            </button>
          </div>

          <div className="pt-4 mt-4 border-t border-[#E4E4E7] text-xs text-[#71717A] flex items-center justify-between">
            <span>Sent today: <b className="text-[#18181B]">{applicationsCount}</b> of 20</span>
            <span className="text-emerald-700 font-semibold">20 available</span>
          </div>
        </section>
      </div>

      {/* Footnote */}
      <div className="text-xs text-[#71717A]">
        Official ATS verified listings · Directly synchronized from company career systems
      </div>
    </div>
  );
};
