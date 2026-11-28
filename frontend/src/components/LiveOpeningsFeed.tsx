import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { LiveListingItem } from '../types';
import {
  Search,
  Flame,
  ExternalLink,
  Send,
  RefreshCw,
  Check,
  Archive,
  RotateCcw,
  Sparkles,
  Share2,
  FileText,
  AlertCircle,
  CheckCheck,
} from 'lucide-react';

interface LiveOpeningsFeedProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
  candidateTargetBatch?: number;
  userId?: string;
  onStatsUpdate?: (stats: { openCount: number; freshCount: number }) => void;
  onApplicationLogged?: () => void;
  onNavigateToResume?: () => void;
}

type FeedView = 'active' | 'applied' | 'archived' | 'closed';

interface ToastNotice {
  message: string;
  undoAction?: () => void;
}

// Generate a clean 2-letter monogram for company logo
function getCompanyMonogram(name: string): string {
  if (!name) return 'CO';
  const clean = name.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || 'CO';
}

// Calculate closing urgency text, bar width percentage, and bar color
function getUrgencyMeta(item: LiveListingItem): {
  text: string;
  isUrgent: boolean;
  barPercent: number;
  barColor: string;
} {
  if (item.status === 'closed') {
    return {
      text: item.closedAgoLabel || 'Closed',
      isUrgent: false,
      barPercent: 100,
      barColor: '#9CA3AF',
    };
  }

  // If marked urgent or under 48 hours old
  if (item.isUrgentFresh || item.hoursOld <= 48) {
    const hoursLeft = Math.max(6, 48 - (item.hoursOld || 0));
    return {
      text: `${hoursLeft}h left`,
      isUrgent: true,
      barPercent: 92,
      barColor: '#B42318',
    };
  }

  // Between 2 and 7 days
  if (item.daysOld <= 7) {
    const daysLeft = Math.max(2, 7 - item.daysOld);
    return {
      text: `${daysLeft} days`,
      isUrgent: false,
      barPercent: 55,
      barColor: '#F5B400',
    };
  }

  // Between 8 and 14 days
  if (item.daysOld <= 14) {
    const daysLeft = Math.max(5, 14 - item.daysOld);
    return {
      text: `${daysLeft} days`,
      isUrgent: false,
      barPercent: 35,
      barColor: '#F5B400',
    };
  }

  // Older than 14 days
  return {
    text: '3 weeks',
    isUrgent: false,
    barPercent: 14,
    barColor: '#C9C2AE',
  };
}

export const LiveOpeningsFeed: React.FC<LiveOpeningsFeedProps> = ({
  onSelectCompanyForPitch,
  candidateTargetBatch = 2027,
  userId,
  onStatsUpdate,
  onApplicationLogged,
  onNavigateToResume,
}) => {
  const [liveListings, setLiveListings] = useState<LiveListingItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastFetched, setLastFetched] = useState<string>('');

  // Feed View Filter: Active vs Applied vs Archived vs Closed
  const [feedView, setFeedView] = useState<FeedView>('active');

  // Persistence keys
  const userPrefix = userId ? `autoreach_${userId}` : 'autoreach_guest';
  const ARCHIVE_KEY = `${userPrefix}_archived_jobs`;
  const APPLIED_KEY = `${userPrefix}_applied_jobs`;
  const APPLIED_META_KEY = `${userPrefix}_applied_meta`;

  const [archivedIds, setArchivedIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(ARCHIVE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [appliedIds, setAppliedIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(APPLIED_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [appliedMetadata, setAppliedMetadata] = useState<
    Record<string, { appliedAt: string; title?: string; company?: string }>
  >(() => {
    try {
      const stored = localStorage.getItem(APPLIED_META_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters: Search, Category, Batch
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBatch, setSelectedBatch] = useState<string>('ALL');

  // Sync state when userId changes
  useEffect(() => {
    try {
      const storedArchived = localStorage.getItem(ARCHIVE_KEY);
      setArchivedIds(storedArchived ? JSON.parse(storedArchived) : []);

      const storedApplied = localStorage.getItem(APPLIED_KEY);
      setAppliedIds(storedApplied ? JSON.parse(storedApplied) : []);

      const storedMeta = localStorage.getItem(APPLIED_META_KEY);
      setAppliedMetadata(storedMeta ? JSON.parse(storedMeta) : {});
    } catch {
      // fallback
    }
  }, [ARCHIVE_KEY, APPLIED_KEY, APPLIED_META_KEY]);

  useEffect(() => {
    try {
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archivedIds));
    } catch {}
  }, [archivedIds, ARCHIVE_KEY]);

  useEffect(() => {
    try {
      localStorage.setItem(APPLIED_KEY, JSON.stringify(appliedIds));
      localStorage.setItem(APPLIED_META_KEY, JSON.stringify(appliedMetadata));
    } catch {}
  }, [appliedIds, appliedMetadata, APPLIED_KEY, APPLIED_META_KEY]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchLiveListings = async (forceRefresh = false) => {
    try {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const endpoint = forceRefresh ? '/api/live-listings/refresh' : '/api/live-listings';
      const method = forceRefresh ? 'POST' : 'GET';

      const res = await fetch(endpoint, { method });
      if (res.ok) {
        const data = await res.json();
        setLiveListings(data.listings || []);
        setLastFetched(data.lastFetchedAt || new Date().toISOString());
      }
    } catch (err) {
      console.error('Failed to fetch live listings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLiveListings();
  }, []);

  const archivedIdSet = useMemo(() => new Set(archivedIds), [archivedIds]);
  const appliedIdSet = useMemo(() => new Set(appliedIds), [appliedIds]);

  // Partition Listings
  const activeListings = useMemo(() => {
    return liveListings.filter(
      (item) => item.status === 'open' && !archivedIdSet.has(item.id) && !appliedIdSet.has(item.id)
    );
  }, [liveListings, archivedIdSet, appliedIdSet]);

  const appliedListings = useMemo(() => {
    return liveListings.filter((item) => appliedIdSet.has(item.id));
  }, [liveListings, appliedIdSet]);

  const archivedListings = useMemo(() => {
    return liveListings.filter((item) => archivedIdSet.has(item.id));
  }, [liveListings, archivedIdSet]);

  const closedListings = useMemo(() => {
    return liveListings.filter(
      (item) => item.status === 'closed' && !archivedIdSet.has(item.id) && !appliedIdSet.has(item.id)
    );
  }, [liveListings, archivedIdSet, appliedIdSet]);

  // Counts
  const activeOpenCount = activeListings.length;
  const activeUrgentRoles = useMemo(() => {
    return activeListings.filter((i) => i.isUrgentFresh || i.hoursOld <= 48);
  }, [activeListings]);
  const urgentCount = activeUrgentRoles.length;

  // Sync parent stats
  const lastEmittedStatsRef = useRef<{ openCount: number; freshCount: number } | null>(null);
  useEffect(() => {
    if (onStatsUpdate && activeOpenCount > 0) {
      if (
        !lastEmittedStatsRef.current ||
        lastEmittedStatsRef.current.openCount !== activeOpenCount ||
        lastEmittedStatsRef.current.freshCount !== urgentCount
      ) {
        lastEmittedStatsRef.current = { openCount: activeOpenCount, freshCount: urgentCount };
        onStatsUpdate({ openCount: activeOpenCount, freshCount: urgentCount });
      }
    }
  }, [activeOpenCount, urgentCount, onStatsUpdate]);

  // Archive action
  const handleArchive = (listing: LiveListingItem) => {
    const prevArchived = [...archivedIds];
    const prevApplied = [...appliedIds];

    setArchivedIds((prev) => Array.from(new Set([...prev, listing.id])));
    setAppliedIds((prev) => prev.filter((id) => id !== listing.id));

    setToast({
      message: `Archived ${listing.company} (${listing.title}).`,
      undoAction: () => {
        setArchivedIds(prevArchived);
        setAppliedIds(prevApplied);
      },
    });
  };

  // Mark applied
  const handleMarkApplied = async (listing: LiveListingItem) => {
    const prevApplied = [...appliedIds];
    const prevArchived = [...archivedIds];

    setAppliedIds((prev) => Array.from(new Set([...prev, listing.id])));
    setArchivedIds((prev) => prev.filter((id) => id !== listing.id));
    setAppliedMetadata((prev) => ({
      ...prev,
      [listing.id]: {
        appliedAt: new Date().toISOString(),
        title: listing.title,
        company: listing.company,
      },
    }));

    if (userId) {
      try {
        await fetch('/api/applications/log-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            companyName: listing.company,
            role: listing.title,
            recipientEmail: `careers@${listing.companySlug || 'ats-portal'}.com`,
            emailSubject: `Application: ${listing.title} at ${listing.company}`,
            emailBody: `Applied via official ATS careers portal: ${listing.url}`,
            jobType: listing.roleType,
            sourceType: 'PORTAL',
          }),
        });
        onApplicationLogged?.();
      } catch {}
    }

    setToast({
      message: `Marked ${listing.company} as Applied! Moved to Applied tab.`,
      undoAction: () => {
        setAppliedIds(prevApplied);
        setArchivedIds(prevArchived);
      },
    });
  };

  const handleUnmarkApplied = (listingId: string) => {
    const unappliedItem = liveListings.find((l) => l.id === listingId);
    setAppliedIds((prev) => prev.filter((id) => id !== listingId));
    setToast({
      message: `Moved ${unappliedItem?.company || 'listing'} back to Active Openings.`,
    });
  };

  const handleRestoreArchived = (listingId: string) => {
    const restoredItem = liveListings.find((l) => l.id === listingId);
    setArchivedIds((prev) => prev.filter((id) => id !== listingId));
    setToast({
      message: `Restored ${restoredItem?.company || 'listing'} back to Active Openings.`,
    });
  };

  // Share opening via WhatsApp
  const handleShareWhatsApp = (listing: LiveListingItem) => {
    const msg = `⚡ *${listing.company}* is hiring *${listing.title}*!\n📍 Location: ${listing.locations.join(', ') || 'India / Remote'}\n🎓 Eligible: ${listing.eligibleBatchesLabel || 'College Students'}\n🔗 Apply link: ${listing.url}\n\n_Found via AutoReach_`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
    setCopiedId(listing.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Filter categories
  const categories = [
    { id: 'ALL', label: 'All' },
    { id: 'swe', label: 'Software' },
    { id: 'data_ml', label: 'AI / Data' },
    { id: 'quant', label: 'Quant' },
    { id: 'product', label: 'Product' },
  ];

  // Batch choices
  const batchOptions = useMemo(() => {
    const list = ['ALL', String(candidateTargetBatch), '2027', '2026', '2025'];
    return Array.from(new Set(list));
  }, [candidateTargetBatch]);

  // Current display list
  const currentFeedListings = useMemo(() => {
    let sourceList: LiveListingItem[] = [];

    if (feedView === 'active') {
      sourceList = activeListings;
    } else if (feedView === 'applied') {
      sourceList = appliedListings;
    } else if (feedView === 'archived') {
      sourceList = archivedListings;
    } else if (feedView === 'closed') {
      sourceList = closedListings;
    }

    return sourceList
      .filter((item) => {
        // Category
        if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
          return false;
        }

        // Batch
        if (selectedBatch !== 'ALL') {
          const batchNum = parseInt(selectedBatch, 10);
          if (!item.eligibleBatches.includes(batchNum)) return false;
        }

        // Search Query
        const q = searchQuery.toLowerCase().trim();
        if (q) {
          const matchesName = item.company.toLowerCase().includes(q);
          const matchesTitle = item.title.toLowerCase().includes(q);
          const matchesLoc = item.locations.some((l) => l.toLowerCase().includes(q));
          if (!matchesName && !matchesTitle && !matchesLoc) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (feedView === 'closed') {
          return a.daysOld - b.daysOld;
        }
        if (feedView === 'applied') {
          const timeA = appliedMetadata[a.id]?.appliedAt || a.datePosted;
          const timeB = appliedMetadata[b.id]?.appliedAt || b.datePosted;
          return new Date(timeB).getTime() - new Date(timeA).getTime();
        }
        if (feedView === 'archived') {
          return a.company.localeCompare(b.company);
        }
        // Urgent fresh (<48h) first for active openings
        const aUrgent = a.isUrgentFresh || a.hoursOld <= 48;
        const bUrgent = b.isUrgentFresh || b.hoursOld <= 48;
        if (aUrgent && !bUrgent) return -1;
        if (!aUrgent && bUrgent) return 1;
        return a.hoursOld - b.hoursOld;
      });
  }, [
    feedView,
    activeListings,
    appliedListings,
    archivedListings,
    closedListings,
    selectedCategory,
    selectedBatch,
    searchQuery,
    appliedMetadata,
  ]);

  const formattedLastChecked = useMemo(() => {
    if (!lastFetched) return 'Today';
    try {
      const d = new Date(lastFetched);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return 'Today';
    }
  }, [lastFetched]);

  return (
    <div className="space-y-6 pb-16 font-sans">
      {/* Toast Notice Bar */}
      {toast && (
        <div className="bg-[#141210] text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between text-xs animate-in slide-in-from-top duration-200 border border-stone-800">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#F5B400] shrink-0" />
            <span className="font-medium">{toast.message}</span>
          </div>
          {toast.undoAction && (
            <button
              onClick={() => {
                toast.undoAction?.();
                setToast(null);
              }}
              className="ml-4 px-2.5 py-1 rounded bg-[#F5B400] text-stone-950 font-bold hover:bg-[#E5A700] transition text-[11px] cursor-pointer"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* 1. Page Header (Openings, Quick counts, Synced status) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight mb-1">
            Openings
          </h1>
          <div className="text-xs sm:text-sm text-[#6A665C]">
            <b className="text-stone-900 font-semibold">{activeOpenCount}</b> open &nbsp;·&nbsp;{' '}
            <b className="text-[#B42318] font-bold">{urgentCount}</b> closing within 48h &nbsp;·&nbsp;{' '}
            <span>{appliedIds.length} applied</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#6A665C] self-start sm:self-auto">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
            <span>Synced today, {formattedLastChecked}</span>
          </div>
          <button
            onClick={() => fetchLiveListings(true)}
            disabled={refreshing}
            className="p-1.5 rounded-lg border border-[#DDD8CA] bg-white hover:bg-[#F6F3EA] text-stone-700 font-medium transition cursor-pointer disabled:opacity-50"
            title="Recheck ATS Portals Now"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-amber-600' : 'text-stone-500'}`} />
          </button>
        </div>
      </div>

      {/* 2. Urgent Closing Soon Hero Banner (Roles closing < 48 hours) */}
      {feedView === 'active' && activeUrgentRoles.length > 0 && (
        <section className="bg-[#141210] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-stone-900" aria-label="Closing soon">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#F5B400] fill-[#F5B400] shrink-0" />
              <div className="text-base sm:text-lg font-bold tracking-tight text-white">
                {activeUrgentRoles.length} {activeUrgentRoles.length === 1 ? 'role closes' : 'roles close'} within 48 hours
              </div>
            </div>
            <span className="text-[#F5B400] font-bold text-xs sm:text-sm tracking-wide">
              Apply first
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
            {activeUrgentRoles.slice(0, 2).map((role) => {
              const meta = getUrgencyMeta(role);
              return (
                <div
                  key={role.id}
                  className="bg-[#1F1C18] border border-[#33302A] rounded-xl p-4 flex items-center justify-between gap-4 hover:border-stone-600 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm sm:text-base text-white truncate mb-0.5">
                      {role.company}
                    </div>
                    <div className="text-xs text-[#B8B2A3] truncate">
                      {role.title} · {role.locations[0] || 'India'}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-xl sm:text-2xl font-black text-[#F5B400] leading-none">
                        {meta.text.replace(' left', '')}
                      </div>
                      <small className="text-[10px] text-stone-400 font-semibold block uppercase">
                        left
                      </small>
                    </div>

                    <a
                      href={role.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleMarkApplied(role)}
                      className="px-4 py-2 rounded-lg bg-[#F5B400] text-stone-950 font-bold hover:bg-[#E5A700] transition text-xs flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      <span>Apply</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Resume Match Utility Banner */}
      <div className="bg-[#FFF8E1] border border-[#F3E2A6] rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-stone-900">
          <b className="font-bold text-stone-950">Add your resume</b>
          <span className="text-[#6A665C]"> to see only the roles that match your batch and skills.</span>
        </div>
        <button
          onClick={() => {
            if (onNavigateToResume) {
              onNavigateToResume();
            } else {
              setToast({ message: 'Navigate to Profile tab to upload and parse your resume.' });
            }
          }}
          className="px-4 py-2 rounded-lg bg-[#141210] hover:bg-[#2A2621] text-white font-semibold text-xs transition cursor-pointer self-start sm:self-auto shrink-0 flex items-center gap-1.5"
        >
          <FileText className="h-3.5 w-3.5 text-[#F5B400]" />
          <span>Upload resume</span>
        </button>
      </div>

      {/* 4. Unified Filter Toolbar (Search + Categories + Batches + View Tabs) */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search + Category Chips */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A665C]" />
              <input
                type="text"
                placeholder="Search company, role or city"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#DDD8CA] bg-white text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 focus:outline-2 focus:outline-[#141210] focus:outline-offset-1 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`h-8 px-3 rounded-full text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                    selectedCategory === cat.id
                      ? 'bg-[#141210] text-white border-[#141210]'
                      : 'bg-white text-[#5A564D] border-[#E5E0D2] hover:bg-[#F6F3EA]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Batch Pills + View Mode */}
          <div className="flex items-center gap-3 justify-between sm:justify-start flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#6A665C] font-semibold">Batch</span>
              <div className="flex items-center gap-1">
                {batchOptions.map((b) => (
                  <button
                    key={b}
                    onClick={() => setSelectedBatch(b)}
                    className={`h-8 px-2.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      selectedBatch === b
                        ? 'bg-[#141210] text-white border-[#141210]'
                        : 'bg-white text-[#5A564D] border-[#E5E0D2] hover:bg-[#F6F3EA]'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            {/* Feed Status View Switcher */}
            <div className="flex items-center bg-[#F6F3EA] p-1 rounded-xl border border-[#ECE8DE]">
              <button
                onClick={() => setFeedView('active')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  feedView === 'active'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-[#6A665C] hover:text-stone-900'
                }`}
              >
                Open ({activeOpenCount})
              </button>
              <button
                onClick={() => setFeedView('applied')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  feedView === 'applied'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-[#6A665C] hover:text-stone-900'
                }`}
              >
                Applied ({appliedIds.length})
              </button>
              <button
                onClick={() => setFeedView('archived')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  feedView === 'archived'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-[#6A665C] hover:text-stone-900'
                }`}
              >
                Archived ({archivedIds.length})
              </button>
              <button
                onClick={() => setFeedView('closed')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  feedView === 'closed'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-[#6A665C] hover:text-stone-900'
                }`}
              >
                Closed ({closedListings.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Main Linear Departures-Board Table */}
      {loading ? (
        <div className="bg-white border border-[#ECE8DE] rounded-xl p-12 text-center text-xs text-stone-500 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-[#F5B400]" />
          <span className="font-semibold">Loading verified student openings...</span>
        </div>
      ) : currentFeedListings.length === 0 ? (
        <div className="bg-white border border-[#ECE8DE] rounded-xl p-12 text-center text-stone-500">
          <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-3 text-stone-400">
            <Check className="h-5 w-5" />
          </div>
          <div className="font-bold text-stone-900 text-sm mb-1">No openings match your filters</div>
          <p className="text-xs text-[#6A665C]">
            Try resetting your search query or selecting "All" categories and batches.
          </p>
          {(searchQuery || selectedCategory !== 'ALL' || selectedBatch !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('ALL');
                setSelectedBatch('ALL');
              }}
              className="mt-4 px-3.5 py-1.5 rounded-lg border border-[#DDD8CA] bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#ECE8DE] rounded-xl overflow-hidden shadow-2xs">
          {/* Table Header (Desktop only) */}
          <div className="hidden md:grid grid-cols-[2.1fr_2.4fr_1.2fr_1fr_1.3fr_110px] gap-4 items-center px-4 py-2.5 text-xs font-semibold text-[#6A665C] bg-[#FBFAF7] border-b border-[#F1EEE5]">
            <div>Company</div>
            <div>Role</div>
            <div>Location</div>
            <div>Batch</div>
            <div>Closes</div>
            <div className="text-right">Action</div>
          </div>

          {/* Desktop Rows */}
          <div className="hidden md:block divide-y divide-[#F1EEE5]">
            {currentFeedListings.map((item) => {
              const meta = getUrgencyMeta(item);
              const monogram = getCompanyMonogram(item.company);

              return (
                <div
                  key={item.id}
                  className="grid grid-cols-[2.1fr_2.4fr_1.2fr_1fr_1.3fr_110px] gap-4 items-center px-4 py-3 hover:bg-[#FFFBEB] transition-colors group"
                >
                  {/* Company */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#F6F3EA] border border-[#ECE8DE] text-[#5A564D] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {monogram}
                    </span>
                    <span className="font-bold text-stone-900 text-xs sm:text-sm truncate">
                      {item.company}
                    </span>
                  </div>

                  {/* Role */}
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-stone-800 truncate" title={item.title}>
                      {item.title}
                    </div>
                  </div>

                  {/* Location */}
                  <div className="text-xs text-[#6A665C] truncate">
                    {item.locations.join(', ') || 'India'}
                  </div>

                  {/* Batch */}
                  <div className="text-xs text-[#6A665C] truncate">
                    {item.eligibleBatches.length > 0 ? item.eligibleBatches.join(', ') : 'All Batches'}
                  </div>

                  {/* Closes / Urgency countdown + bar */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs ${meta.isUrgent ? 'text-[#B42318] font-bold' : 'text-stone-700 font-medium'}`}>
                        {meta.text}
                      </span>
                    </div>
                    <div className="h-1 w-16 sm:w-20 rounded-full bg-[#EFEBDF] mt-1 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${meta.barPercent}%`, backgroundColor: meta.barColor }}
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-1.5">
                    {feedView === 'active' && (
                      <>
                        <button
                          onClick={() => handleShareWhatsApp(item)}
                          className="p-1.5 rounded-md hover:bg-stone-100 text-stone-400 hover:text-emerald-600 transition"
                          title="Share to WhatsApp"
                        >
                          {copiedId === item.id ? (
                            <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" />
                          )}
                        </button>

                        <button
                          onClick={() => handleArchive(item)}
                          className="p-1.5 rounded-md hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition"
                          title="Archive / Hide listing"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>

                        <button
                          onClick={() => onSelectCompanyForPitch(item.company, item.title)}
                          className="p-1.5 rounded-md hover:bg-stone-100 text-stone-400 hover:text-amber-600 transition"
                          title="Draft 1-Click Cold Email Pitch"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>

                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleMarkApplied(item)}
                          className="h-8 px-3 rounded-lg border border-[#DDD8CA] bg-white hover:bg-[#F6F3EA] text-xs font-bold text-stone-900 transition flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                        >
                          <span>Apply</span>
                          <ExternalLink className="h-3 w-3 text-stone-500" />
                        </a>
                      </>
                    )}

                    {feedView === 'applied' && (
                      <button
                        onClick={() => handleUnmarkApplied(item.id)}
                        className="h-7 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold transition"
                      >
                        Unmark
                      </button>
                    )}

                    {feedView === 'archived' && (
                      <button
                        onClick={() => handleRestoreArchived(item.id)}
                        className="h-7 px-2.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-[11px] font-semibold transition flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restore</span>
                      </button>
                    )}

                    {feedView === 'closed' && (
                      <span className="text-[11px] font-semibold text-stone-400 bg-stone-100 px-2 py-0.5 rounded">
                        Closed
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile 2-Line Condensed Cards (< 768px) */}
          <div className="block md:hidden divide-y divide-[#F1EEE5]">
            {currentFeedListings.map((item) => {
              const meta = getUrgencyMeta(item);
              const monogram = getCompanyMonogram(item.company);

              return (
                <div key={item.id} className="p-3.5 hover:bg-[#FFFBEB] transition flex flex-col gap-2">
                  {/* Line 1: Logo · Company · Location · Batch */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-[#F6F3EA] border border-[#ECE8DE] text-[#5A564D] text-[10px] font-bold flex items-center justify-center shrink-0">
                        {monogram}
                      </span>
                      <span className="font-bold text-stone-900 text-xs truncate">
                        {item.company}
                      </span>
                      <span className="text-stone-300">·</span>
                      <span className="text-stone-500 text-[11px] truncate">
                        {item.locations[0] || 'India'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-600">
                        {item.eligibleBatches[0] ? `Batch ${item.eligibleBatches[0]}` : 'All Batches'}
                      </span>
                      {meta.isUrgent && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-[#B42318] border border-red-200">
                          {meta.text}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Line 2: Role · Closes Bar · Apply CTA */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-stone-800 truncate" title={item.title}>
                        {item.title}
                      </div>
                      {!meta.isUrgent && (
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          Closes in {meta.text}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleArchive(item)}
                        className="p-1 rounded-md text-stone-400 hover:text-stone-700"
                        title="Archive / Hide listing"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => handleShareWhatsApp(item)}
                        className="p-1 rounded-md text-stone-400 hover:text-emerald-600"
                        title="Share on WhatsApp"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>

                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleMarkApplied(item)}
                        className="h-7 px-3 rounded-lg bg-[#141210] text-white hover:bg-[#2A2621] text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                      >
                        <span>Apply</span>
                        <ExternalLink className="h-3 w-3 text-stone-400" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Summary Footer */}
      <div className="text-xs text-[#6A665C] flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
        <div>
          Showing {currentFeedListings.length} of {activeOpenCount} open student openings
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#B42318]" /> Closes &lt;48h
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#F5B400]" /> Closes &lt;14d
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#C9C2AE]" /> Standard Window
          </span>
        </div>
      </div>
    </div>
  );
};
