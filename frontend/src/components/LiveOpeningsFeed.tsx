import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { LiveListingItem, QuotaInfo } from '../types';
import { apiTrackApplyClick } from '../api';
import {
  ExternalLink,
  Send,
  RefreshCw,
  CheckCheck,
  EyeOff,
  RotateCcw,
} from 'lucide-react';

interface LiveOpeningsFeedProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
  candidateTargetBatch?: number;
  userId?: string;
  onStatsUpdate?: (stats: { openCount: number; freshCount: number }) => void;
  onListingsSynced?: (listings: LiveListingItem[], fetchedAt?: string) => void;
  initialListings?: LiveListingItem[];
  quotaInfo?: QuotaInfo | null;
  onApplicationLogged?: () => void;
  onNavigateToResume?: () => void;
  initialSearchQuery?: string;
  syncedArchivedIds?: string[];
  syncedAppliedIds?: string[];
  syncedAppliedMeta?: Record<string, { appliedAt: string; title?: string; company?: string }>;
  onSyncItemState?: (
    category: 'opening_archived' | 'opening_applied',
    itemKey: string,
    active: boolean,
    metadata?: Record<string, any>
  ) => void;
  onPruneArchivedState?: (keepKeys: string[]) => void;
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

// Formats honest freshness label for linear table column
function getFreshnessLabel(item: LiveListingItem): { text: string; isUrgent: boolean } {
  if (item.status === 'closed') {
    return { text: item.closedAgoLabel || 'Closed', isUrgent: false };
  }
  const isUrgent = Boolean(item.isUrgentFresh || item.hoursOld <= 48);
  return {
    text: item.postedAgoLabel || (item.daysOld === 0 ? 'Today' : `${item.daysOld}d ago`),
    isUrgent,
  };
}

function formatSourceLabel(item: LiveListingItem): string {
  const providerMap: Record<string, string> = {
    greenhouse: 'Greenhouse ATS',
    ashby: 'Ashby ATS',
    lever: 'Lever ATS',
    workday: 'Workday ATS',
    workable: 'Workable ATS',
    recruitee: 'Recruitee ATS',
    pinpoint: 'Pinpoint ATS',
    gem: 'Gem ATS',
    teamtailor: 'Teamtailor ATS',
    rippling: 'Rippling ATS',
    remoteok: 'RemoteOK',
    weworkremotely: 'We Work Remotely',
    simplify: 'Simplify Feed',
    tracker: 'India Tracker',
    whatsapp: 'WhatsApp Channel',
  };
  if (item.provider && providerMap[item.provider]) {
    return providerMap[item.provider];
  }
  if (item.source === 'whatsapp') return 'WhatsApp Channel';
  return item.source === 'direct_ats' ? 'Direct ATS' : 'Official Portal';
}

// Prefers real extracted job-description summary & requirements over generic fallbacks
function getRoleDescriptionAndReqs(item: LiveListingItem): {
  about: string;
  requirements: string[];
  contact: string;
} {
  const realAbout = item.descriptionSummary?.trim();
  const realReqs = Array.isArray(item.requirements) && item.requirements.length > 0 ? item.requirements : null;

  const fallbackReqs = [
    `${item.degreeRequired || "B.Tech / B.E. / M.Tech or equivalent"} — eligible batches: ${item.eligibleBatches.join(', ')}.`,
    item.batchEvidence ? `Eligibility basis: ${item.batchEvidence}.` : 'See full technical qualifications on the official careers portal.',
  ];

  return {
    about:
      realAbout ||
      `${item.company} is hiring for ${item.title} (${item.roleType}). Click "Apply on ${item.company}'s site" to read the full official requisition and submit directly.`,
    requirements: realReqs || fallbackReqs,
    contact: `Early Careers & Engineering Recruiting, ${item.company}`,
  };
}

export const LiveOpeningsFeed: React.FC<LiveOpeningsFeedProps> = ({
  onSelectCompanyForPitch,
  candidateTargetBatch = 2027,
  userId,
  onStatsUpdate,
  onListingsSynced,
  initialListings = [],
  quotaInfo = null,
  onApplicationLogged,
  initialSearchQuery = '',
  syncedArchivedIds,
  syncedAppliedIds,
  syncedAppliedMeta,
  onSyncItemState,
  onPruneArchivedState,
}) => {
  const [liveListings, setLiveListings] = useState<LiveListingItem[]>(initialListings);
  const [loading, setLoading] = useState<boolean>(initialListings.length === 0);
  const [refreshing, setRefreshing] = useState<boolean>(false);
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

  // Filters
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBatch, setSelectedBatch] = useState<string>('ALL');

  // Selected Listing in master-detail view
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  useEffect(() => {
    setSearchQuery(initialSearchQuery || '');
  }, [initialSearchQuery]);

  // Sync state from DB when synced props change, or localStorage when guest
  useEffect(() => {
    if (syncedArchivedIds !== undefined) {
      setArchivedIds(syncedArchivedIds);
    }
    if (syncedAppliedIds !== undefined) {
      setAppliedIds(syncedAppliedIds);
    }
    if (syncedAppliedMeta !== undefined) {
      setAppliedMetadata(syncedAppliedMeta);
    }
  }, [syncedArchivedIds, syncedAppliedIds, syncedAppliedMeta]);

  useEffect(() => {
    if (syncedArchivedIds !== undefined) return;
    try {
      const storedArchived = localStorage.getItem(ARCHIVE_KEY);
      setArchivedIds(storedArchived ? JSON.parse(storedArchived) : []);

      const storedApplied = localStorage.getItem(APPLIED_KEY);
      setAppliedIds(storedApplied ? JSON.parse(storedApplied) : []);

      const storedMeta = localStorage.getItem(APPLIED_META_KEY);
      setAppliedMetadata(storedMeta ? JSON.parse(storedMeta) : {});
    } catch {}
  }, [ARCHIVE_KEY, APPLIED_KEY, APPLIED_META_KEY, syncedArchivedIds]);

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

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchLiveListings = async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      else if (liveListings.length === 0) setLoading(true);

      const endpoint = forceRefresh ? '/api/live-listings/refresh' : '/api/live-listings';
      const method = forceRefresh ? 'POST' : 'GET';

      const res = await fetch(endpoint, { method });
      if (res.ok) {
        const data = await res.json();
        const synced = data.listings || [];
        setLiveListings(synced);
        onListingsSynced?.(synced, data.lastFetchedAt);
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

  // Automatically remove closed/expired listings from Hidden (archivedIds) once liveListings sync
  useEffect(() => {
    if (liveListings.length === 0) return;
    const openIdSet = new Set(
      liveListings.filter((item) => item.status === 'open').map((item) => item.id)
    );
    setArchivedIds((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((id) => openIdSet.has(id));
      if (next.length !== prev.length) {
        onPruneArchivedState?.(next);
        return next;
      }
      return prev;
    });
  }, [liveListings]);

  // Partition Listings
  const activeListings = useMemo(() => {
    return liveListings.filter(
      (item) => item.status === 'open' && !archivedIdSet.has(item.id) && !appliedIdSet.has(item.id)
    );
  }, [liveListings, archivedIdSet, appliedIdSet]);

  const appliedListings = useMemo(() => {
    const matched = liveListings.filter((item) => appliedIdSet.has(item.id));
    const matchedIds = new Set(matched.map((item) => item.id));

    const extraApplied: LiveListingItem[] = [];
    for (const id of appliedIds) {
      if (matchedIds.has(id)) continue;
      const meta: any = appliedMetadata?.[id];
      if (!meta || (!meta.company && !meta.title)) continue;

      const postedIso = meta.postedAt || meta.appliedAt || new Date().toISOString();
      const cat: LiveListingItem['category'] =
        meta.category === 'data_ml' ||
        meta.category === 'quant' ||
        meta.category === 'hardware' ||
        meta.category === 'product'
          ? meta.category
          : 'swe';
      const roleType: LiveListingItem['roleType'] =
        meta.roleType === 'Summer Intern' ||
        meta.roleType === '6-Month Intern' ||
        meta.roleType === 'PPO / Full-Time'
          ? meta.roleType
          : 'Internship';

      extraApplied.push({
        id,
        company: meta.company || 'Company',
        companySlug: String(meta.company || 'company')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, ''),
        provider: meta.source === 'whatsapp' ? 'whatsapp' : undefined,
        title: meta.title || 'Applied Role',
        category: cat,
        categoryLabel: meta.source === 'whatsapp' ? 'WhatsApp Drop' : 'Software Engineering',
        roleType,
        locations: Array.isArray(meta.locations) && meta.locations.length > 0 ? meta.locations : ['India / Remote'],
        datePosted: postedIso.split('T')[0],
        postedAgoLabel: meta.channelName ? `Via ${meta.channelName}` : 'Saved',
        hoursOld: 0,
        daysOld: 0,
        isUrgentFresh: false,
        deadline: 'Applied',
        eligibleBatches:
          Array.isArray(meta.eligibleBatches) && meta.eligibleBatches.length > 0
            ? meta.eligibleBatches
            : [2027, 2028],
        eligibleBatchesLabel: (
          Array.isArray(meta.eligibleBatches) && meta.eligibleBatches.length > 0
            ? meta.eligibleBatches
            : [2027, 2028]
        )
          .map((b: number) => `Batch ${b}`)
          .join(', '),
        batchConfidence: 'jd_explicit',
        batchEvidence: meta.channelName ? `Marked applied from WhatsApp channel (${meta.channelName})` : undefined,
        degreeRequired: 'See original posting',
        durationMonths: null,
        stipend: meta.stipend || 'Not disclosed',
        descriptionSummary: meta.descriptionSummary || undefined,
        url: meta.url || '#',
        source: meta.source === 'whatsapp' ? 'whatsapp' : 'official_feed',
        status: 'open',
      });
    }

    return [...extraApplied, ...matched];
  }, [liveListings, appliedIdSet, appliedIds, appliedMetadata]);

  const archivedListings = useMemo(() => {
    return liveListings.filter((item) => item.status === 'open' && archivedIdSet.has(item.id));
  }, [liveListings, archivedIdSet]);

  // Counts
  const activeOpenCount = activeListings.length;
  const urgentRoles = useMemo(() => {
    return activeListings.filter((i) => i.isUrgentFresh || (i.hoursOld && i.hoursOld <= 48));
  }, [activeListings]);
  const urgentCount = urgentRoles.length;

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

  // Archive / Hide action
  const handleArchive = (listing: LiveListingItem) => {
    const prevArchived = [...archivedIds];
    const prevApplied = [...appliedIds];
    const wasApplied = appliedIdSet.has(listing.id);

    setArchivedIds((prev) => Array.from(new Set([...prev, listing.id])));
    setAppliedIds((prev) => prev.filter((id) => id !== listing.id));
    onSyncItemState?.('opening_archived', listing.id, true);
    if (wasApplied) onSyncItemState?.('opening_applied', listing.id, false);

    setToast({
      message: `Hidden ${listing.company} (${listing.title}).`,
      undoAction: () => {
        setArchivedIds(prevArchived);
        setAppliedIds(prevApplied);
        onSyncItemState?.('opening_archived', listing.id, false);
        if (wasApplied) onSyncItemState?.('opening_applied', listing.id, true);
      },
    });
  };

  const handleRestoreArchived = (listingId: string) => {
    const restoredItem = liveListings.find((l) => l.id === listingId);
    setArchivedIds((prev) => prev.filter((id) => id !== listingId));
    onSyncItemState?.('opening_archived', listingId, false);
    setToast({
      message: `Restored ${restoredItem?.company || 'listing'} back to Active.`,
    });
  };

  // Mark applied
  const handleMarkApplied = async (listing: LiveListingItem) => {
    const isCurrentlyApplied = appliedIdSet.has(listing.id);

    if (isCurrentlyApplied) {
      // Toggle off
      setAppliedIds((prev) => prev.filter((id) => id !== listing.id));
      onSyncItemState?.('opening_applied', listing.id, false);
      setToast({
        message: `Removed ${listing.company} from Applied list.`,
      });
      return;
    }

    const prevApplied = [...appliedIds];
    const prevArchived = [...archivedIds];
    const wasArchived = archivedIdSet.has(listing.id);
    const meta = {
      appliedAt: new Date().toISOString(),
      title: listing.title,
      company: listing.company,
    };

    setAppliedIds((prev) => Array.from(new Set([...prev, listing.id])));
    setArchivedIds((prev) => prev.filter((id) => id !== listing.id));
    setAppliedMetadata((prev) => ({
      ...prev,
      [listing.id]: meta,
    }));

    onSyncItemState?.('opening_applied', listing.id, true, meta);
    if (wasArchived) onSyncItemState?.('opening_archived', listing.id, false);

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
      message: `Marked ${listing.company} as Applied!`,
      undoAction: () => {
        setAppliedIds(prevApplied);
        setArchivedIds(prevArchived);
        onSyncItemState?.('opening_applied', listing.id, false);
        if (wasArchived) onSyncItemState?.('opening_archived', listing.id, true);
      },
    });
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
  const batchOptions = ['ALL', String(candidateTargetBatch), '2027', '2026', '2028'].filter((v, i, a) => a.indexOf(v) === i);

  // Current filtered display list
  const currentFeedListings = useMemo(() => {
    let sourceList: LiveListingItem[] = [];

    if (feedView === 'active') {
      sourceList = activeListings;
    } else if (feedView === 'applied') {
      sourceList = appliedListings;
    } else if (feedView === 'archived') {
      sourceList = archivedListings;
    }

    return sourceList
      .filter((item) => {
        if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
          return false;
        }

        if (selectedBatch !== 'ALL') {
          const batchNum = parseInt(selectedBatch, 10);
          if (!item.eligibleBatches.includes(batchNum)) return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchCompany = item.company.toLowerCase().includes(q);
          const matchTitle = item.title.toLowerCase().includes(q);
          const matchLocation = item.locations.some((loc) => loc.toLowerCase().includes(q));
          if (!matchCompany && !matchTitle && !matchLocation) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Priority: urgent roles first (< 48h), then by days old
        const aUrgent = a.isUrgentFresh || (a.hoursOld && a.hoursOld <= 48) ? 1 : 0;
        const bUrgent = b.isUrgentFresh || (b.hoursOld && b.hoursOld <= 48) ? 1 : 0;
        if (bUrgent !== aUrgent) return bUrgent - aUrgent;
        return (a.daysOld || 0) - (b.daysOld || 0);
      });
  }, [
    feedView,
    activeListings,
    appliedListings,
    archivedListings,
    selectedCategory,
    selectedBatch,
    searchQuery,
  ]);

  // Keep selectedJobId in sync with current listings
  useEffect(() => {
    if (currentFeedListings.length > 0) {
      if (!selectedJobId || !currentFeedListings.some((item) => item.id === selectedJobId)) {
        setSelectedJobId(currentFeedListings[0].id);
      }
    } else {
      setSelectedJobId(null);
    }
  }, [currentFeedListings, selectedJobId]);

  const selectedJob = useMemo(() => {
    return currentFeedListings.find((item) => item.id === selectedJobId) || currentFeedListings[0] || null;
  }, [currentFeedListings, selectedJobId]);

  const roleDetails = useMemo(() => {
    if (!selectedJob) return null;
    return getRoleDescriptionAndReqs(selectedJob);
  }, [selectedJob]);

  const selectedIsApplied = selectedJob ? appliedIdSet.has(selectedJob.id) : false;

  return (
    <div className="w-full text-[#18181B] font-sans antialiased flex flex-col lg:flex-1 lg:min-h-0">
      {/* Toast Notice */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#18181B] text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 border border-[#27272A] text-sm animate-in fade-in slide-in-from-bottom-2">
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              onClick={() => {
                toast.undoAction?.();
                setToast(null);
              }}
              className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-[#F5B400] font-bold text-xs uppercase tracking-wider cursor-pointer"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* 1. Compact Header: Title, Stats & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-3 shrink-0">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#18181B] mb-1">
            Openings
          </h1>
          <div className="text-sm text-[#71717A] flex items-center gap-2 flex-wrap">
            <span>
              <b className="text-[#18181B] font-semibold">{activeOpenCount}</b> open
            </span>
            <span>·</span>
            <span>
              <b className="text-[#DC2626] font-semibold">{urgentCount}</b> posted in &lt;48h
            </span>
            <span>·</span>
            <span>{appliedListings.length} applied</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-[270px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, role or city"
              aria-label="Search openings"
              className="h-[36px] w-full bg-white border border-[#D4D4D8] rounded-[7px] px-3.5 text-sm text-[#18181B] placeholder-[#A1A1AA] outline-none focus:border-[#18181B] focus:ring-1 focus:ring-[#18181B] transition-all"
            />
          </div>

          <button
            onClick={() => fetchLiveListings(true)}
            disabled={refreshing}
            className="h-[36px] px-3 rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title="Refresh ATS Scraper"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>
        </div>
      </div>

      {/* 2. Filter Bar: Views (Left) & Category / Batch Chips (Right) */}
      <div className="border-b border-[#E4E4E7] mb-3.5 flex flex-col md:flex-row md:items-end justify-between gap-2.5 shrink-0">
        {/* View Tabs */}
        <div className="flex items-center gap-6 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setFeedView('active')}
            className={`pb-2 font-medium text-[14.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              feedView === 'active'
                ? 'border-[#18181B] text-[#18181B] font-semibold'
                : 'border-transparent text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            Active ({activeOpenCount})
          </button>

          <button
            onClick={() => setFeedView('applied')}
            className={`pb-2 font-medium text-[14.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              feedView === 'applied'
                ? 'border-[#18181B] text-[#18181B] font-semibold'
                : 'border-transparent text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            Applied ({appliedListings.length})
          </button>

          <button
            onClick={() => setFeedView('archived')}
            className={`pb-2 font-medium text-[14.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              feedView === 'archived'
                ? 'border-[#18181B] text-[#18181B] font-semibold'
                : 'border-transparent text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            Hidden ({archivedListings.length})
          </button>
        </div>

        {/* Chips */}
        <div className="flex items-center gap-1.5 pb-2 overflow-x-auto scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`h-[32px] px-3 rounded-[7px] text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-[#18181B] text-white border border-[#18181B]'
                  : 'bg-white text-[#3F3F46] border border-[#D4D4D8] hover:bg-[#F4F4F5]'
              }`}
            >
              {cat.label}
            </button>
          ))}

          <span className="w-2 shrink-0" />

          {batchOptions.map((b) => (
            <button
              key={b}
              onClick={() => setSelectedBatch(b)}
              className={`h-[32px] px-3 rounded-[7px] text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedBatch === b
                  ? 'bg-[#18181B] text-white border border-[#18181B]'
                  : 'bg-white text-[#3F3F46] border border-[#D4D4D8] hover:bg-[#F4F4F5]'
              }`}
            >
              {b === 'ALL' ? 'All batches' : b}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Dual In-Place Scrollable Split View: Left Companies List + Right Company Details */}
      <div className="lg:flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_450px] gap-4 items-stretch">
        {/* Left Card: Static Header + Independent Scrollable Companies List */}
        <div className="bg-white border border-[#E4E4E7] rounded-[10px] overflow-hidden flex flex-col lg:h-full lg:min-h-0">
          {/* Header Row (stays fixed while list scrolls) */}
          <div className="grid grid-cols-[1fr_140px_80px] gap-4 items-center min-h-[38px] px-4 py-2 bg-white border-b border-[#E4E4E7] text-[#71717A] text-[12.5px] font-semibold select-none shrink-0">
            <div>Company and role</div>
            <div>Location</div>
            <div className="text-right">Posted</div>
          </div>

          {/* Scrollable Companies List */}
          {loading ? (
            <div className="py-16 text-center text-sm text-[#71717A]">
              Loading official ATS opportunities...
            </div>
          ) : currentFeedListings.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#71717A]">
              No openings match the current filters.
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7] lg:flex-1 lg:overflow-y-auto">
              {currentFeedListings.map((item) => {
                const isSelected = selectedJob?.id === item.id;
                const freshness = getFreshnessLabel(item);
                const isApplied = appliedIdSet.has(item.id);

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedJobId(item.id)}
                    className={`grid grid-cols-[1fr_140px_80px] gap-4 items-center min-h-[62px] px-4 py-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFFBEB] border-l-4 border-l-[#F5B400]'
                        : 'bg-white hover:bg-[#F4F4F5]/60'
                    }`}
                  >
                    {/* Col 1: Monogram + Company & Role */}
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <span className="w-7 h-7 rounded-[6px] bg-white border border-[#E4E4E7] text-[#3F3F46] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                        {getCompanyMonogram(item.company)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#18181B] text-[14.5px] flex items-center gap-2 truncate">
                          <span className="truncate">{item.company}</span>
                          {isApplied && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E4E4E7] text-[#15803D] shrink-0">
                              Applied
                            </span>
                          )}
                        </div>
                        <div className="text-[#52525B] text-[13px] mt-0.5 truncate">
                          {item.title}
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Location */}
                    <div className="text-[#52525B] text-[13px] truncate">
                      {item.locations.join(', ') || 'India / Remote'}
                    </div>

                    {/* Col 3: Posted Age */}
                    <div className="text-right whitespace-nowrap">
                      <div
                        className={`text-[13px] font-mono ${
                          freshness.isUrgent
                            ? 'text-[#DC2626] font-bold'
                            : 'text-[#71717A] font-medium'
                        }`}
                      >
                        {freshness.text}
                      </div>
                      {freshness.isUrgent && (
                        <div className="h-[2px] w-10 bg-[#DC2626] ml-auto mt-1 rounded-full" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail Panel (Independent Vertical Scrollbar) */}
        {selectedJob && roleDetails ? (
          <aside
            aria-label="Role details"
            className="bg-white border border-[#E4E4E7] rounded-[10px] p-5 lg:h-full lg:overflow-y-auto"
          >
            {/* Top Row: Company Monogram + Name + Hide Role link */}
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 font-semibold text-base text-[#18181B]">
                <span className="w-[30px] h-[30px] rounded-[7px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46] text-[11px] font-bold flex items-center justify-center shrink-0">
                  {getCompanyMonogram(selectedJob.company)}
                </span>
                <span>{selectedJob.company}</span>
              </div>

              {feedView === 'archived' ? (
                <button
                  onClick={() => handleRestoreArchived(selectedJob.id)}
                  className="text-xs text-[#71717A] hover:text-[#18181B] font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Restore
                </button>
              ) : (
                <button
                  onClick={() => handleArchive(selectedJob)}
                  className="text-xs text-[#71717A] hover:text-[#18181B] font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <EyeOff className="w-3 h-3" /> Hide this role
                </button>
              )}
            </div>

            {/* Role Title */}
            <h2 className="text-[21px] font-bold text-[#18181B] tracking-tight leading-snug mb-1.5">
              {selectedJob.title}
            </h2>

            {/* Status / Urgency Line */}
            <div className="text-sm text-[#71717A] mb-4.5">
              {selectedJob.roleType} · {selectedJob.stipend || 'Competitive pay'} ·{' '}
              <span className={getFreshnessLabel(selectedJob).isUrgent ? 'text-[#DC2626] font-semibold' : 'text-[#52525B]'}>
                {selectedJob.status === 'closed'
                  ? getFreshnessLabel(selectedJob).text
                  : `Posted ${getFreshnessLabel(selectedJob).text}`}
              </span>
            </div>

            {/* Dual Action CTAs: Apply on site + Email recruiter */}
            <div className="flex items-center gap-2.5 mb-5">
              <button
                onClick={() => {
                  apiTrackApplyClick();
                  window.open(selectedJob.url, '_blank', 'noopener,noreferrer');
                }}
                className="flex-1 h-[46px] rounded-[7px] bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Apply on {selectedJob.company}’s site</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => onSelectCompanyForPitch(selectedJob.company, selectedJob.title)}
                className="flex-1 h-[46px] rounded-[7px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-[#18181B] font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Email recruiter</span>
                <Send className="w-3.5 h-3.5 text-[#71717A]" />
              </button>
            </div>

            {/* 2x2 Specs Grid */}
            <div className="grid grid-cols-2 gap-2.5 mb-5">
              <div className="border border-[#E4E4E7] rounded-[8px] p-3">
                <small className="block text-[#71717A] text-[12px] mb-0.5">Location</small>
                <b className="font-semibold text-[13.5px] text-[#18181B]">
                  {selectedJob.locations.join(', ') || 'India / Remote'}
                </b>
              </div>

              <div className="border border-[#E4E4E7] rounded-[8px] p-3">
                <div className="flex items-center justify-between gap-1.5 mb-0.5">
                  <small className="block text-[#71717A] text-[12px]">Who can apply</small>
                  {(selectedJob.batchConfidence === 'ai_verified' || selectedJob.batchConfidence === 'jd_explicit') && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                      JD verified
                    </span>
                  )}
                </div>
                <b className="font-semibold text-[13.5px] text-[#18181B] block">
                  {selectedJob.eligibleBatches.map((b) => `${b}`).join(', ')} batches
                </b>
                {selectedJob.batchEvidence && (
                  <span className="block text-[11px] text-[#71717A] mt-0.5 leading-snug">
                    {selectedJob.batchEvidence}
                  </span>
                )}
              </div>

              <div className="border border-[#E4E4E7] rounded-[8px] p-3">
                <small className="block text-[#71717A] text-[12px] mb-0.5">Field</small>
                <b className="font-semibold text-[13.5px] text-[#18181B]">
                  {selectedJob.categoryLabel || 'Software Engineering'}
                </b>
              </div>

              <div className="border border-[#E4E4E7] rounded-[8px] p-3">
                <small className="block text-[#71717A] text-[12px] mb-0.5">Source</small>
                <b className="font-semibold text-[13.5px] text-[#18181B]">
                  {formatSourceLabel(selectedJob)}
                </b>
              </div>
            </div>

            {/* About the role */}
            <div className="mb-4">
              <h3 className="text-[15px] font-semibold text-[#18181B] mb-1.5">About the role</h3>
              <p className="text-[13.5px] text-[#3F3F46] leading-relaxed">
                {roleDetails.about}
              </p>
            </div>

            {/* What they ask for */}
            <div className="mb-4">
              <h3 className="text-[15px] font-semibold text-[#18181B] mb-1.5">What they ask for</h3>
              <ul className="list-disc pl-4.5 space-y-1 text-[13.5px] text-[#3F3F46] leading-relaxed">
                {roleDetails.requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>

            {/* Send your email to */}
            <div className="mb-5">
              <h3 className="text-[15px] font-semibold text-[#18181B] mb-1">Send your email to</h3>
              <div className="text-[13.5px] text-[#3F3F46] font-medium">
                {roleDetails.contact}
              </div>
            </div>

            {/* Detail Panel Footer */}
            <div className="pt-3.5 border-t border-[#E4E4E7] flex items-center justify-between text-sm">
              <button
                onClick={() => handleMarkApplied(selectedJob)}
                className={`font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  selectedIsApplied
                    ? 'text-[#15803D] hover:underline'
                    : 'text-[#18181B] hover:text-[#F5B400]'
                }`}
              >
                {selectedIsApplied ? (
                  <>
                    <CheckCheck className="w-4 h-4 text-[#15803D]" />
                    <span>Applied · Unmark</span>
                  </>
                ) : (
                  <span>Mark as applied</span>
                )}
              </button>

              <span className="text-xs text-[#71717A]">
                Emails today: <b className="text-[#18181B]">{quotaInfo?.sentToday ?? 0}</b> of {quotaInfo?.dailySafeLimit ?? 50}
              </span>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Footer Info */}
      <div className="pt-2.5 text-xs text-[#71717A] shrink-0">
        Showing {currentFeedListings.length} of {activeOpenCount} · Click any row to see its details.
      </div>
    </div>
  );
};
