import { useState, useEffect, useCallback } from 'react';
import { Navbar, type TabType } from './components/Navbar';
import { HomeDashboard } from './components/HomeDashboard';
import { NewOutreach } from './components/NewOutreach';
import { ApplicationsTracker } from './components/ApplicationsTracker';
import { AboutPage } from './components/AboutPage';
import { ProfileManager } from './components/ProfileManager';
import { SettingsTab } from './components/SettingsTab';
import { LiveOpeningsFeed } from './components/LiveOpeningsFeed';
import { CompanyHiringCycles } from './components/CompanyHiringCycles';
import { HackathonsDirectory } from './components/HackathonsDirectory';
import { StudentPrograms } from './components/StudentPrograms';
import { WhatsAppUpdates } from './components/WhatsAppUpdates';
import { ReviewsPage } from './components/ReviewsPage';
import { NotificationDrawer } from './components/NotificationDrawer';
import { AuthModal } from './components/AuthModal';
import { AutoReachLogo } from './components/AutoReachLogo';
import {
  apiGetCurrentUser,
  apiLogout,
  setStoredToken,
  apiSyncUserState,
  apiBulkUserState,
  apiPruneArchivedUserState,
} from './api';
import type {
  CandidateProfile,
  Project,
  Application,
  EnvConfig,
  NotificationItem,
  AuthUser,
  LiveListingItem,
  QuotaInfo,
  UserSyncState,
} from './types';

const EMPTY_SYNC_STATE: UserSyncState = {
  openingArchived: [],
  openingApplied: [],
  openingAppliedMeta: {},
  hackathonRegistered: [],
  programRegistered: [],
};
import {
  ArrowRight,
  Loader2,
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [quotaInfo, setQuotaInfo] = useState<QuotaInfo | null>(null);
  const [envConfig, setEnvConfig] = useState<EnvConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [liveListings, setLiveListings] = useState<LiveListingItem[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [liveStats, setLiveStats] = useState<{ openCount: number; freshCount: number }>({ openCount: 0, freshCount: 0 });
  const [userSyncState, setUserSyncState] = useState<UserSyncState>(EMPTY_SYNC_STATE);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);

  // Notifications State
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);

  // Search query propagated from Home to Openings
  const [homeSearchQuery, setHomeSearchQuery] = useState<string>('');

  // Prefill state from Guides/Cycles/Live -> Outreach
  const [prefilledCompany, setPrefilledCompany] = useState<string | null>(null);
  const [prefilledRole, setPrefilledRole] = useState<string | null>(null);

  const handleSelectCompanyForPitch = (companyName: string, role: string) => {
    setPrefilledCompany(companyName);
    setPrefilledRole(role);
    setActiveTab('outreach');
  };

  const handleHomeNavigate = (
    tab: TabType,
    extraState?: { searchQuery?: string; company?: string; role?: string }
  ) => {
    setHomeSearchQuery(extraState?.searchQuery || '');
    if (extraState?.company) {
      setPrefilledCompany(extraState.company);
      setPrefilledRole(extraState.role || null);
    }
    setActiveTab(tab);
  };

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (_) {}
  };

  const handleMarkAsRead = async (id: number) => {
    try {
      const res = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (_) {}
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await fetch('/api/notifications/mark-all-read', { method: 'POST' });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (_) {}
  };

  const handleDeleteNotification = async (id: number) => {
    try {
      const res = await fetch(`/api/notifications/${id}`, { method: 'DELETE' });
      if (res.ok) {
        const item = notifications.find((n) => n.id === id);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        if (item && !item.isRead) {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      }
    } catch (_) {}
  };

  const handleSendTestEmail = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch('/api/notifications/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: profile?.email || user?.email }),
      });
      const data = await res.json();
      if (res.ok) {
        fetchNotifications();
        return { success: true, message: data.message || 'Test alert delivered to your email!' };
      }
      return { success: false, message: data.error || 'Failed to send test alert email.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error delivering test alert.' };
    }
  };

  const handleSendDailyDigest = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch('/api/notifications/daily-digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: profile?.email || user?.email }),
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: data.message || 'Morning placement digest delivered!' };
      }
      return { success: false, message: data.error || 'Failed to dispatch daily digest.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error delivering digest.' };
    }
  };

  const handleCheckPortalsNow = async () => {
    try {
      const res = await fetch('/api/notifications/check-now', { method: 'POST' });
      if (res.ok) {
        await Promise.all([fetchNotifications(), loadInitialData()]);
      }
    } catch (_) {}
  };

  const applyLiveResponse = (liveData: any) => {
    if (Array.isArray(liveData?.listings)) {
      setLiveListings(liveData.listings);
    }
    if (liveData?.lastFetchedAt) {
      setLastFetchedAt(liveData.lastFetchedAt);
    }
    if (typeof liveData?.openCount === 'number') {
      setLiveStats({ openCount: liveData.openCount, freshCount: liveData.freshCount ?? 0 });
    }
  };

  const handleRefreshLiveListings = async () => {
    try {
      const res = await fetch('/api/live-listings/refresh', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        applyLiveResponse(data);
      }
    } catch (_) {}
  };

  const handleSyncItemState = (
    category: 'opening_archived' | 'opening_applied' | 'hackathon_registered' | 'program_registered',
    itemKey: string,
    active: boolean,
    metadata?: Record<string, any>
  ) => {
    setUserSyncState((prev) => {
      const next = { ...prev };
      if (category === 'opening_archived') {
        next.openingArchived = active
          ? Array.from(new Set([...prev.openingArchived, itemKey]))
          : prev.openingArchived.filter((id) => id !== itemKey);
      } else if (category === 'opening_applied') {
        next.openingApplied = active
          ? Array.from(new Set([...prev.openingApplied, itemKey]))
          : prev.openingApplied.filter((id) => id !== itemKey);
        if (active && metadata) {
          next.openingAppliedMeta = { ...prev.openingAppliedMeta, [itemKey]: metadata as any };
        }
      } else if (category === 'hackathon_registered') {
        next.hackathonRegistered = active
          ? Array.from(new Set([...prev.hackathonRegistered, itemKey]))
          : prev.hackathonRegistered.filter((id) => id !== itemKey);
      } else if (category === 'program_registered') {
        next.programRegistered = active
          ? Array.from(new Set([...prev.programRegistered, itemKey]))
          : prev.programRegistered.filter((id) => id !== itemKey);
      }
      return next;
    });

    if (user) {
      apiSyncUserState(category, itemKey, active, metadata);
    }
  };

  const handlePruneArchivedState = (keepKeys: string[]) => {
    const keepSet = new Set(keepKeys);
    setUserSyncState((prev) => ({
      ...prev,
      openingArchived: prev.openingArchived.filter((id) => keepSet.has(id)),
    }));
    if (user) {
      apiPruneArchivedUserState(keepKeys);
    }
  };

  // Initial user session & data loading
  async function loadInitialData(activeUserId?: string) {
    try {
      const [profileRes, appsRes, liveRes, notifRes, stateRes] = await Promise.all([
        fetch('/api/profile'),
        fetch('/api/applications'),
        fetch('/api/live-listings'),
        fetch('/api/notifications'),
        fetch('/api/user-state'),
      ]);

      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setProfile(profileData.profile);
        setProjects(profileData.projects || []);
        setEnvConfig(profileData.envConfig || null);
      }

      if (appsRes.ok) {
        const appsData = await appsRes.json();
        setApplications(appsData.applications || []);
        if (appsData.quotaInfo) {
          setQuotaInfo(appsData.quotaInfo);
        }
      }

      if (liveRes.ok) {
        const liveData = await liveRes.json();
        applyLiveResponse(liveData);
      }

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setNotifications(notifData.notifications || []);
        setUnreadCount(notifData.unreadCount || 0);
      }

      if (stateRes.ok) {
        const dbState: UserSyncState = await stateRes.json();
        const uid = activeUserId || profile?.id;
        // One-time seamless migration of any legacy localStorage markers into Postgres
        if (activeUserId) {
          const readArr = (k: string): string[] => {
            try {
              const raw = localStorage.getItem(k);
              return raw ? JSON.parse(raw) : [];
            } catch {
              return [];
            }
          };
          const localArchived = readArr(`autoreach_${activeUserId}_archived_jobs`);
          const localApplied = readArr(`autoreach_${activeUserId}_applied_jobs`);
          const localHacks = readArr(`autoreach_${activeUserId}_registered_hackathons`);
          const localProgs = readArr(`autoreach_${activeUserId}_registered_programs`);

          const toMerge: Array<{ category: any; itemKey: string }> = [];
          const dbArch = new Set(dbState.openingArchived || []);
          const dbApp = new Set(dbState.openingApplied || []);
          const dbHack = new Set(dbState.hackathonRegistered || []);
          const dbProg = new Set(dbState.programRegistered || []);

          for (const k of localArchived) if (!dbArch.has(k)) toMerge.push({ category: 'opening_archived', itemKey: k });
          for (const k of localApplied) if (!dbApp.has(k)) toMerge.push({ category: 'opening_applied', itemKey: k });
          for (const k of localHacks) if (!dbHack.has(k)) toMerge.push({ category: 'hackathon_registered', itemKey: k });
          for (const k of localProgs) if (!dbProg.has(k)) toMerge.push({ category: 'program_registered', itemKey: k });

          if (toMerge.length > 0) {
            const merged = await apiBulkUserState(toMerge);
            if (merged) {
              setUserSyncState(merged);
            } else {
              setUserSyncState(dbState);
            }
          } else {
            setUserSyncState(dbState);
          }
        } else {
          setUserSyncState(dbState);
        }
        void uid;
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
    } finally {
      setIsLoading(false);
    }
  }

  // App initialization on mount
  useEffect(() => {
    async function init() {
      try {
        // Consume OAuth hash fragment cleanly if returning from Google OAuth redirect
        if (window.location.hash && window.location.hash.length > 1) {
          const hashParams = new URLSearchParams(window.location.hash.slice(1));
          const authToken = hashParams.get('auth_token');
          const gmailConnected = hashParams.get('gmail_connected');
          const oauthErr = hashParams.get('oauth_error');

          if (authToken) {
            setStoredToken(authToken);
          }
          if (gmailConnected === '1') {
            setActiveTab('settings');
            setOauthNotice('Personal Gmail connected via Google OAuth2!');
          }
          if (oauthErr) {
            setOauthNotice(oauthErr);
          }
          if (authToken || gmailConnected || oauthErr) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }

        const currentUser = await apiGetCurrentUser();
        if (currentUser) {
          setUser(currentUser);
          await loadInitialData(currentUser.id);
        } else {
          // Load public live listings feed even for guests
          const liveRes = await fetch('/api/live-listings');
          if (liveRes.ok) {
            const liveData = await liveRes.json();
            applyLiveResponse(liveData);
          }
          setIsLoading(false);
        }
      } catch (_) {
        setIsLoading(false);
      }
    }

    init();

    const handleUnauthorized = () => {
      setUser(null);
      setProfile(null);
      setProjects([]);
      setApplications([]);
      setNotifications([]);
      setUnreadCount(0);
      setUserSyncState(EMPTY_SYNC_STATE);
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
    };

    window.addEventListener('autoreach:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('autoreach:unauthorized', handleUnauthorized);
  }, []);

  // Poll notifications when logged in
  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30 * 1000);
    return () => clearInterval(interval);
  }, [user]);

  // Silently check for new replies whenever switching to combined Outreach & Applications tab
  useEffect(() => {
    if (activeTab === 'outreach' && user) {
      fetch('/api/applications/check-replies', { method: 'POST' })
        .then((res) => res.json())
        .then((data) => {
          if (data.applications) {
            setApplications(data.applications);
          }
        })
        .catch(() => {});
    }
  }, [activeTab, user]);

  const handleAuthSuccess = async (authUser: AuthUser) => {
    setUser(authUser);
    setIsAuthModalOpen(false);
    setIsLoading(true);
    await loadInitialData(authUser.id);
  };

  const handleLogout = () => {
    apiLogout();
    setUser(null);
    setProfile(null);
    setProjects([]);
    setApplications([]);
    setQuotaInfo(null);
    setNotifications([]);
    setUnreadCount(0);
    setUserSyncState(EMPTY_SYNC_STATE);
    setAuthModalMode('login');
    setIsAuthModalOpen(true);
  };

  const handleApplicationSent = (newApp: Application) => {
    setApplications((prev) => [newApp, ...prev]);
    setQuotaInfo((prev) => {
      const limit = prev?.dailySafeLimit ?? 50;
      const nextSent = (prev?.sentToday ?? 0) + 1;
      const remaining = Math.max(0, limit - nextSent);
      return {
        sentToday: nextSent,
        dailySafeLimit: limit,
        remainingSafe: remaining,
        status: nextSent >= limit ? 'LIMIT_REACHED' : nextSent >= Math.floor(limit * 0.8) ? 'NEAR_LIMIT' : 'SAFE',
      };
    });
  };

  const handleStatusChange = async (id: number, newStatus: Application['status']) => {
    try {
      const res = await fetch(`/api/applications/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setApplications((prev) =>
          prev.map((app) => (app.id === id ? { ...app, status: newStatus } : app))
        );
      }
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleDeleteApplication = async (id: number) => {
    try {
      const res = await fetch(`/api/applications/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setApplications((prev) => prev.filter((app) => app.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete application:', err);
    }
  };

  const handleProjectAdded = (newProject: Project) => {
    setProjects((prev) => [newProject, ...prev]);
  };

  const handleProjectDeleted = async (id: number) => {
    try {
      const res = await fetch(`/api/profile/projects/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete project:', err);
    }
  };

  const handleStatsUpdate = useCallback((stats: { openCount: number; freshCount: number }) => {
    setLiveStats((prev) => {
      if (prev.openCount === stats.openCount && prev.freshCount === stats.freshCount) {
        return prev;
      }
      return stats;
    });
  }, []);

  const handleListingsSync = useCallback((listings: LiveListingItem[], fetchedAt?: string) => {
    setLiveListings(listings);
    if (fetchedAt) {
      setLastFetchedAt(fetchedAt);
    }
  }, []);

  const handleTabChange = (tab: TabType) => {
    setHomeSearchQuery('');
    setActiveTab(tab);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center font-sans select-none">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-pulse flex items-center justify-center">
            <AutoReachLogo size="md" variant="full" theme="light" />
          </div>
          <div className="flex items-center gap-2.5 text-xs font-semibold text-stone-500 mt-1">
            <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
            <span>Loading AutoReach Workspace...</span>
          </div>
        </div>
      </div>
    );
  }

  const isSplitScrollView = activeTab === 'live';
  const isBlurredForGuest = !user && activeTab !== 'about';

  const TAB_TITLES: Record<TabType, string> = {
    home: 'Home Dashboard',
    outreach: 'Outreach & Applications',
    live: 'Live Openings',
    cycles: 'Hiring Cycles',
    hackathons: 'Hackathons',
    programs: 'Student Programs',
    whatsapp: 'WhatsApp Updates',
    about: 'About AutoReach',
    reviews: 'Student Reviews',
    profile: 'Candidate Profile & Resume',
    settings: 'Settings & Gmail Setup',
  };

  return (
    <div
      className={`min-h-screen bg-white text-[#18181B] flex flex-col md:flex-row font-sans ${
        isSplitScrollView || isBlurredForGuest ? 'h-screen overflow-hidden' : ''
      }`}
    >
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        sentCount={applications.length}
        hasResume={!!profile?.hasResume}
        user={user}
        onOpenAuth={() => {
          setAuthModalMode('login');
          setIsAuthModalOpen(true);
        }}
        onLogout={handleLogout}
        unreadCount={unreadCount}
        onOpenNotifications={() => {
          if (!user) {
            setAuthModalMode('login');
            setIsAuthModalOpen(true);
          } else {
            setIsNotificationOpen(true);
          }
        }}
      />

      <div className={`flex-1 min-w-0 flex flex-col bg-white ${isSplitScrollView ? 'lg:h-screen lg:overflow-hidden' : ''}`}>
        <main
          className={`flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-8 pt-6 relative ${
            isSplitScrollView
              ? 'pb-4 flex flex-col lg:min-h-0 lg:overflow-hidden'
              : 'pb-16'
          }`}
        >
          {/* Guest Welcome Banner on About page only (keeps width identical across all tabs via scrollbar-gutter) */}
          {!user && activeTab === 'about' && (
            <div className="mb-5 px-4 py-3 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#18181B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="text-xs sm:text-[13px] text-[#3F3F46]">
                <b className="text-[#18181B] font-semibold mr-1.5">Save your setup &amp; match your batch:</b>
                Create a free account to upload your resume and track cold emails in one place.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    setAuthModalMode('login');
                    setIsAuthModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-[7px] bg-white hover:bg-[#F4F4F5] border border-[#D4D4D8] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  onClick={() => {
                    setAuthModalMode('register');
                    setIsAuthModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-[7px] bg-[#18181B] hover:bg-[#27272A] text-xs font-semibold text-white transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <span>Create account</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Sign-In Gate Overlay for all pages except About when user is signed out */}
          {isBlurredForGuest && (
            <div className="fixed inset-x-0 top-14 bottom-0 md:left-[220px] md:top-0 z-30 flex items-center justify-center p-4 bg-white/45 backdrop-blur-[2px]">
              <div className="bg-white border border-zinc-200 rounded-2xl shadow-xl max-w-md w-full p-6 sm:p-7 text-center space-y-4">
                <div className="flex justify-center">
                  <AutoReachLogo size="sm" showBadge={false} theme="light" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950">
                    Sign in to access {TAB_TITLES[activeTab]}
                  </h2>
                  <p className="text-[13.5px] text-zinc-600 leading-relaxed">
                    Create a free account or sign in to view live ATS openings, hiring timelines, personalized outreach, and email alerts.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    onClick={() => {
                      setAuthModalMode('login');
                      setIsAuthModalOpen(true);
                    }}
                    className="flex-1 h-10 px-4 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-900 transition cursor-pointer"
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => {
                      setAuthModalMode('register');
                      setIsAuthModalOpen(true);
                    }}
                    className="flex-1 h-10 px-4 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-sm font-semibold text-zinc-950 transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Create account</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="pt-2 border-t border-zinc-100">
                  <button
                    onClick={() => setActiveTab('about')}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline underline-offset-2 cursor-pointer bg-transparent border-0"
                  >
                    Learn how AutoReach works on the About page
                  </button>
                </div>
              </div>
            </div>
          )}

          <div
            className={`${isSplitScrollView ? 'flex-1 min-h-0 flex flex-col' : ''} ${
              isBlurredForGuest ? 'blur-[6px] select-none pointer-events-none opacity-65' : ''
            }`}
            aria-hidden={isBlurredForGuest}
          >

        {oauthNotice && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
            <span>{oauthNotice}</span>
            <button
              type="button"
              onClick={() => setOauthNotice(null)}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 0. Dedicated Home Career Dashboard */}
        {activeTab === 'home' && (
          <HomeDashboard
            user={user}
            profile={profile}
            onNavigate={handleHomeNavigate}
            onOpenAuth={() => {
              setAuthModalMode('login');
              setIsAuthModalOpen(true);
            }}
            applicationsCount={applications.length}
            quotaInfo={quotaInfo}
            hasGmailConfig={!!envConfig?.hasGmailConfig}
            liveStats={liveStats}
            liveListings={liveListings}
            lastFetchedAt={lastFetchedAt}
            onRefreshListings={handleRefreshLiveListings}
            syncedArchivedIds={user ? userSyncState.openingArchived : undefined}
            syncedAppliedIds={user ? userSyncState.openingApplied : undefined}
          />
        )}

        {/* 1. Unified Cold Outreach & Applications Pipeline */}
        {activeTab === 'outreach' && (
          <div className="space-y-6">
            <NewOutreach
              profile={profile}
              projects={projects}
              onApplicationSent={handleApplicationSent}
              onNavigateToSettings={() => setActiveTab('profile')}
              hasGeminiKey={!!envConfig?.hasGeminiKey}
              hasGmailConfig={!!envConfig?.hasGmailConfig}
              prefilledCompany={prefilledCompany}
              prefilledRole={prefilledRole}
            />

            <div className="border-t border-zinc-200 pt-6">
              <ApplicationsTracker
                applications={applications}
                onStatusChange={handleStatusChange}
                onDeleteApplication={handleDeleteApplication}
                onApplicationsUpdated={(apps) => setApplications(apps)}
              />
            </div>
          </div>
        )}

        {/* 2. Real-Time ATS Scraped Live Openings Tab */}
        {activeTab === 'live' && (
          <LiveOpeningsFeed
            onSelectCompanyForPitch={handleSelectCompanyForPitch}
            candidateTargetBatch={profile?.targetBatch || 2028}
            userId={user?.id}
            onStatsUpdate={handleStatsUpdate}
            onListingsSynced={handleListingsSync}
            initialListings={liveListings}
            quotaInfo={quotaInfo}
            onApplicationLogged={loadInitialData}
            onNavigateToResume={() => setActiveTab('profile')}
            initialSearchQuery={homeSearchQuery}
            syncedArchivedIds={user ? userSyncState.openingArchived : undefined}
            syncedAppliedIds={user ? userSyncState.openingApplied : undefined}
            syncedAppliedMeta={user ? userSyncState.openingAppliedMeta : undefined}
            onSyncItemState={handleSyncItemState}
            onPruneArchivedState={handlePruneArchivedState}
          />
        )}

        {/* 3. Company Hiring Cycles Calendar Tab */}
        {activeTab === 'cycles' && (
          <CompanyHiringCycles
            onSelectCompanyForPitch={handleSelectCompanyForPitch}
          />
        )}

        {/* 4. Flagship Hackathons & Competitions Tab */}
        {activeTab === 'hackathons' && (
          <HackathonsDirectory
            onSelectCompanyForPitch={handleSelectCompanyForPitch}
            userId={user?.id}
            syncedRegisteredIds={user ? userSyncState.hackathonRegistered : undefined}
            onSyncRegister={(id, active) => handleSyncItemState('hackathon_registered', id, active)}
          />
        )}

        {/* 5. Student Programs & Fellowships Tab */}
        {activeTab === 'programs' && (
          <StudentPrograms
            onSelectCompanyForPitch={handleSelectCompanyForPitch}
            userId={user?.id}
            syncedRegisteredIds={user ? userSyncState.programRegistered : undefined}
            onSyncRegister={(id, active) => handleSyncItemState('program_registered', id, active)}
          />
        )}

        {/* 6. WhatsApp Channels Updates Tab */}
        {activeTab === 'whatsapp' && (
          <WhatsAppUpdates
            onSelectCompanyForPitch={handleSelectCompanyForPitch}
            userId={user?.id}
            syncedAppliedIds={user ? userSyncState.openingApplied : undefined}
            onSyncApplied={(itemKey, active, metadata) =>
              handleSyncItemState('opening_applied', itemKey, active, metadata)
            }
            onApplicationLogged={loadInitialData}
          />
        )}

        {/* 6. About AutoReach */}
        {activeTab === 'about' && (
          <AboutPage
            onNavigate={handleTabChange}
            onOpenNotifications={() => {
              if (!user) {
                setAuthModalMode('login');
                setIsAuthModalOpen(true);
              } else {
                setIsNotificationOpen(true);
              }
            }}
          />
        )}

        {/* 7. Separate Student Reviews & Ratings Page */}
        {activeTab === 'reviews' && (
          <ReviewsPage
            user={user}
            onOpenAuth={() => {
              setAuthModalMode('login');
              setIsAuthModalOpen(true);
            }}
          />
        )}

        {/* 7. Profile & Projects Manager */}
        {activeTab === 'profile' && (
          <ProfileManager
            profile={profile}
            projects={projects}
            onProfileUpdated={(updated) => setProfile(updated)}
            onProjectAdded={handleProjectAdded}
            onProjectDeleted={handleProjectDeleted}
          />
        )}

        {/* 8. Settings & Credentials */}
        {activeTab === 'settings' && (
          <SettingsTab
            envConfig={envConfig}
            onConfigUpdated={(newCfg) => setEnvConfig(newCfg)}
          />
        )}
          </div>

        {/* Global Notification Drawer */}
        <NotificationDrawer
          isOpen={isNotificationOpen}
          onClose={() => setIsNotificationOpen(false)}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAsRead={handleMarkAsRead}
          onMarkAllAsRead={handleMarkAllAsRead}
          onDeleteNotification={handleDeleteNotification}
          onSelectCompanyForPitch={handleSelectCompanyForPitch}
          onSendTestEmail={handleSendTestEmail}
          onSendDailyDigest={handleSendDailyDigest}
          onCheckPortalsNow={handleCheckPortalsNow}
        />

        {/* Auth Modal (Sign In / Register) */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
          initialMode={authModalMode}
        />
        </main>

        {!isSplitScrollView && (
          <footer className="border-t border-[#E4E4E7] bg-white py-6 text-center text-xs text-[#71717A]">
            AutoReach • Autonomous Cold Outreach, Live ATS Monitoring &amp; Placement Radar
          </footer>
        )}
      </div>
    </div>
  );
}
