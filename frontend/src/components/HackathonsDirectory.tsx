import React, { useState, useMemo, useEffect } from 'react';
import { ALL_FLAGSHIP_HACKATHONS, type HackathonItem } from '../data/hiringData';
import {
  Search,
  Trophy,
  ExternalLink,
  X,
  ChevronRight,
  Clock,
  Sparkles,
  Check,
  Zap,
  Users,
  Share2,
  Calendar,
  Flame,
} from 'lucide-react';

interface HackathonsDirectoryProps {
  onSelectCompanyForPitch?: (companyName: string, role: string) => void;
  userId?: string;
}

export const HackathonsDirectory: React.FC<HackathonsDirectoryProps> = ({
  userId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [activeModalHackathon, setActiveModalHackathon] = useState<HackathonItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Registration tracking persisted in localStorage
  const REG_KEY = userId ? `autoreach_${userId}_registered_hackathons` : 'autoreach_guest_registered_hackathons';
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

  const toggleRegisterHackathon = (hackathonId: string) => {
    setRegisteredIds((prev) =>
      prev.includes(hackathonId) ? prev.filter((id) => id !== hackathonId) : [...prev, hackathonId]
    );
  };

  const handleShare = (e: React.MouseEvent, hack: HackathonItem) => {
    e.stopPropagation();
    const text = `🚀 *${hack.name}* (${hack.company})\n⚡ *Rewards:* ${hack.rewards}\n🎓 *Eligibility:* ${hack.targetBatches}\n👉 View on AutoReach: https://autoreach-crgv.onrender.com\n🔗 Apply: ${hack.officialUrl}`;
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setCopiedId(hack.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // High-glance student filter pills (1-tap)
  const filterPills = [
    { id: 'ALL', label: 'All Hackathons', count: ALL_FLAGSHIP_HACKATHONS.length, icon: null },
    {
      id: 'DIRECT_PPI',
      label: '⚡ Direct PPI & Hiring',
      count: ALL_FLAGSHIP_HACKATHONS.filter((h) => h.category === 'Hiring & PPI Challenge' || h.rewards.toLowerCase().includes('ppi')).length,
      icon: Zap,
    },
    {
      id: 'OPEN_NOW',
      label: '🟢 Open Right Now',
      count: ALL_FLAGSHIP_HACKATHONS.filter((h) => h.status === 'OPEN_NOW').length,
      icon: Flame,
    },
    {
      id: 'WOMEN_IN_TECH',
      label: '👩‍💻 Women in Tech',
      count: ALL_FLAGSHIP_HACKATHONS.filter((h) => h.category === 'Women in Tech & Diversity').length,
      icon: null,
    },
    {
      id: 'GLOBAL_CUPS',
      label: '🏆 National & Global Cups',
      count: ALL_FLAGSHIP_HACKATHONS.filter((h) => h.category === 'Global Cup' || h.category === 'Ideation & Prototyping').length,
      icon: Trophy,
    },
  ];

  const filteredHackathons = useMemo(() => {
    return ALL_FLAGSHIP_HACKATHONS.filter((h) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.company.toLowerCase().includes(q) ||
        h.overview.toLowerCase().includes(q) ||
        h.rewards.toLowerCase().includes(q) ||
        h.targetBatches.toLowerCase().includes(q);

      let matchesPill = true;
      if (selectedFilter === 'DIRECT_PPI') {
        matchesPill = h.category === 'Hiring & PPI Challenge' || h.rewards.toLowerCase().includes('ppi');
      } else if (selectedFilter === 'OPEN_NOW') {
        matchesPill = h.status === 'OPEN_NOW';
      } else if (selectedFilter === 'WOMEN_IN_TECH') {
        matchesPill = h.category === 'Women in Tech & Diversity';
      } else if (selectedFilter === 'GLOBAL_CUPS') {
        matchesPill = h.category === 'Global Cup' || h.category === 'Ideation & Prototyping';
      }

      return matchesSearch && matchesPill;
    }).sort((a, b) => {
      if (a.status === 'OPEN_NOW' && b.status !== 'OPEN_NOW') return -1;
      if (a.status !== 'OPEN_NOW' && b.status === 'OPEN_NOW') return 1;
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, selectedFilter]);

  const openNowCount = ALL_FLAGSHIP_HACKATHONS.filter((h) => h.status === 'OPEN_NOW').length;

  return (
    <div className="space-y-6 pb-20 font-sans">
      {/* 80% Clean SaaS Header + 20% Enhanced Warm Accent */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-6 sm:p-8 shadow-xs relative overflow-hidden">
        {/* Subtle Pastel Yellow Accent Ribbon Glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-amber-200/35 via-yellow-100/20 to-transparent rounded-bl-full pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-xs font-semibold border border-amber-300">
              <Trophy className="h-3.5 w-3.5 text-amber-600" />
              <span>Flagship Tech Hackathons & Coding Competitions</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              27 Big Company Hackathons Worth Your Time
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Bypass 10,000+ standard resume portals. These verified corporate challenges (Flipkart GRiD, Walmart CodeHers, JPMC Code for Good, Juspay Challenge) offer <strong>direct pre-placement interview (PPI) calls, summer internship offers, and cash prizes</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
            <div className="p-3.5 rounded-xl bg-[#fbfbfa] border border-stone-200 text-center min-w-[110px]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">Active Now</span>
              <span className="text-xl font-bold text-emerald-700">{openNowCount} Open</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#fbfbfa] border border-stone-200 text-center min-w-[110px]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">Curated</span>
              <span className="text-xl font-bold text-stone-900">27 Challenges</span>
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
              placeholder="Search by company or role..."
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

      {/* 8-15 Second Glance Hackathons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredHackathons.map((hack) => {
          const isOpen = hack.status === 'OPEN_NOW';
          const isDirectPpi = hack.rewards.toLowerCase().includes('ppi') || hack.rewards.toLowerCase().includes('interview') || hack.category === 'Hiring & PPI Challenge';
          const isDiversity = hack.category === 'Women in Tech & Diversity';

          return (
            <div
              key={hack.id}
              onClick={() => setActiveModalHackathon(hack)}
              className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-2xs hover:shadow-md hover:border-amber-300 transition-all duration-200 flex flex-col justify-between group cursor-pointer relative overflow-hidden"
            >
              {/* Top Accent Strip on hover */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-200 opacity-0 group-hover:opacity-100 transition-opacity" />

              <div>
                {/* 1. Header: Company Tag + Status Badge */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-stone-900 text-amber-400 font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {hack.company.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="text-xs font-bold text-stone-800 uppercase tracking-wide truncate">
                      {hack.company}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {registeredIds.includes(hack.id) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <Check className="w-3 h-3 text-emerald-700" /> Done
                      </span>
                    )}

                    {isOpen ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Active Now
                      </span>
                    ) : hack.status === 'UPCOMING_SOON' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        Upcoming
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-500">
                        Annual Cycle
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. Hero Outcome Badge (Scannable in 1s) */}
                <div className="mb-2.5">
                  {isDirectPpi ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                      <Zap className="w-3 h-3 text-emerald-600 fill-emerald-600" />
                      Direct PPI & SDE Interview Offers
                    </span>
                  ) : isDiversity ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200 shadow-2xs">
                      👩‍💻 Diversity Hiring Track
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200 shadow-2xs">
                      <Trophy className="w-3 h-3 text-amber-600" />
                      National Cup & Cash Prizes
                    </span>
                  )}
                </div>

                {/* 3. Hackathon Name */}
                <h3 className="text-base font-bold text-stone-900 group-hover:text-amber-800 transition line-clamp-1 mb-2">
                  {hack.name}
                </h3>

                {/* 4. Single-Sentence Punchy Hook (No 3-line paragraph clutter) */}
                <p className="text-xs text-stone-600 line-clamp-2 mb-4 leading-relaxed">
                  {hack.overview.split('.')[0]}.
                </p>

                {/* 5. The 3 Fast Glance Chips */}
                <div className="space-y-1.5 p-3 rounded-xl bg-[#faf9f8] border border-stone-200/80 mb-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Users className="w-3 h-3" /> Eligibility:
                    </span>
                    <span className="font-semibold text-stone-800 truncate max-w-[170px] text-right">
                      {hack.targetBatches}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Window:
                    </span>
                    <span className="font-semibold text-stone-800">
                      {hack.expectedMonth}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-200/60">
                    <span className="text-[11px] text-stone-400 font-medium flex items-center gap-1">
                      <Trophy className="w-3 h-3 text-amber-500" /> Reward:
                    </span>
                    <span className="font-bold text-emerald-700 truncate max-w-[170px] text-right">
                      {hack.rewards}
                    </span>
                  </div>
                </div>
              </div>

              {/* 6. Card Footer: Details Trigger + Quick WhatsApp Share */}
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-800 flex items-center gap-1 group-hover:gap-1.5 transition-all">
                  Rounds & Strategy <ChevronRight className="h-3.5 w-3.5" />
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={(e) => handleShare(e, hack)}
                    title="Share to WhatsApp group"
                    className={`p-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      copiedId === hack.id
                        ? 'text-emerald-700 bg-emerald-100/80 font-bold'
                        : 'text-stone-400 hover:text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {copiedId === hack.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={hack.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer"
                    title="Open official portal"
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
      {activeModalHackathon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative p-6 sm:p-8">
            <button
              onClick={() => setActiveModalHackathon(null)}
              className="absolute top-5 right-5 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 mb-6 pr-8">
              <div className="w-12 h-12 rounded-xl bg-stone-900 text-amber-400 font-bold text-lg flex items-center justify-center shrink-0 shadow-xs">
                {activeModalHackathon.company.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    {activeModalHackathon.company}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-700">
                    {activeModalHackathon.category}
                  </span>
                  {activeModalHackathon.status === 'OPEN_NOW' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ● Active Now
                    </span>
                  )}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-stone-900">
                  {activeModalHackathon.name}
                </h3>
              </div>
            </div>

            {/* Overview */}
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 mb-6">
              <p className="text-sm text-stone-700 leading-relaxed">
                {activeModalHackathon.overview}
              </p>
            </div>

            {/* Key Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Expected Timeline
                </span>
                <span className="text-sm font-semibold text-stone-800">
                  {activeModalHackathon.expectedMonth}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Target Batches / Eligibility
                </span>
                <span className="text-sm font-semibold text-stone-800">
                  {activeModalHackathon.targetBatches}
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-[#fbfbfa] sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                  Rewards, PPI Offers & Cash Prizes
                </span>
                <span className="text-sm font-bold text-emerald-700">
                  {activeModalHackathon.rewards}
                </span>
              </div>
            </div>

            {/* Format & Rounds */}
            <div className="mb-6">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400 mb-2 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-500" /> Competition Rounds & Stages
              </h4>
              {activeModalHackathon.rounds && activeModalHackathon.rounds.length > 0 ? (
                <div className="space-y-2">
                  {activeModalHackathon.rounds.map((rnd, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-stone-200 bg-white flex items-start gap-2.5 text-xs text-stone-800"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 font-bold text-[10px] shrink-0">
                        Stage {idx + 1}
                      </span>
                      <span className="font-medium">{rnd}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-700 font-medium">
                  {activeModalHackathon.format}
                </div>
              )}
            </div>

            {/* Insider Strategy Tips */}
            {activeModalHackathon.tips && (
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 mb-8">
                <h4 className="text-xs font-bold text-amber-950 mb-1 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Winning Strategy & Recruiter Insider Tip
                </h4>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {activeModalHackathon.tips}
                </p>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-5 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              {/* Registration Tracking Action */}
              {registeredIds.includes(activeModalHackathon.id) ? (
                <button
                  onClick={() => toggleRegisterHackathon(activeModalHackathon.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-100 hover:bg-emerald-200 text-xs font-bold text-emerald-900 transition cursor-pointer"
                  title="Click to unmark registration"
                >
                  <Check className="h-4 w-4 text-emerald-700" />
                  <span>✓ Registered (Click to unmark)</span>
                </button>
              ) : (
                <button
                  onClick={() => toggleRegisterHackathon(activeModalHackathon.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-900 transition cursor-pointer shadow-2xs"
                  title="Mark that you registered on the official portal"
                >
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span>✓ I Registered for this Challenge</span>
                </button>
              )}

              {/* Direct Challenge Portal Registration Link */}
              <a
                href={activeModalHackathon.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-black text-white font-bold text-xs shadow-xs hover:shadow transition cursor-pointer"
              >
                <span>Official Challenge Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
