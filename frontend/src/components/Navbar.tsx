import React from 'react';
import { AutoReachLogo } from './AutoReachLogo';
import {
  Home as HomeIcon,
  Send,
  Zap,
  Calendar,
  Trophy,
  GraduationCap,
  BarChart3,
  User as UserIcon,
  Settings,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { AuthUser } from '../types';

export type TabType =
  | 'home'
  | 'outreach'
  | 'live'
  | 'cycles'
  | 'hackathons'
  | 'programs'
  | 'tracker'
  | 'profile'
  | 'settings';

interface NavbarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  sentCount: number;
  hasResume: boolean;
  user: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  sentCount,
  hasResume,
  user,
  onOpenAuth,
  onLogout,
}) => {
  const navItems: Array<{
    id: TabType;
    label: string;
    icon: React.ReactNode;
    badge?: React.ReactNode;
  }> = [
    {
      id: 'home',
      label: 'Home',
      icon: <HomeIcon className="h-4 w-4" />,
    },
    {
      id: 'outreach',
      label: 'Outreach',
      icon: <Send className="h-4 w-4" />,
    },
    {
      id: 'live',
      label: 'Openings',
      icon: <Zap className="h-4 w-4" />,
      badge: <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />,
    },
    {
      id: 'cycles',
      label: 'Hiring cycles',
      icon: <Calendar className="h-4 w-4" />,
    },
    {
      id: 'hackathons',
      label: 'Hackathons',
      icon: <Trophy className="h-4 w-4" />,
    },
    {
      id: 'programs',
      label: 'Programs',
      icon: <GraduationCap className="h-4 w-4" />,
    },
    {
      id: 'tracker',
      label: 'Applications',
      icon: <BarChart3 className="h-4 w-4" />,
      badge: sentCount > 0 ? (
        <span
          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
            activeTab === 'tracker'
              ? 'bg-[#18181B] text-white'
              : 'bg-[#E4E4E7] text-[#52525B]'
          }`}
        >
          {sentCount}
        </span>
      ) : null,
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: <UserIcon className="h-4 w-4" />,
      badge: !hasResume ? (
        <span className="h-2 w-2 rounded-full bg-[#F5B400]" title="Resume required" />
      ) : null,
    },
  ];

  return (
    <header className="border-b border-[#E4E4E7] bg-white sticky top-0 z-40 select-none">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-[60px] gap-6">
          {/* Logo & Product Identity */}
          <AutoReachLogo
            size="sm"
            showBadge={false}
            theme="light"
            onClick={() => setActiveTab('home')}
          />

          {/* Navigation Items (Clean Tab Bar with #F5B400 active underline) */}
          <nav className="flex items-center gap-1 sm:gap-2 flex-1 overflow-x-auto h-[59px] scrollbar-none">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`h-[59px] px-2.5 sm:px-3 flex items-center gap-1.5 text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer shrink-0 border-b-2 ${
                    isActive
                      ? 'text-[#18181B] font-semibold border-[#F5B400]'
                      : 'text-[#52525B] hover:text-[#18181B] border-transparent'
                  }`}
                >
                  <span className={isActive ? 'text-[#18181B]' : 'text-[#71717A]'}>{item.icon}</span>
                  <span>{item.label}</span>
                  {item.badge}
                </button>
              );
            })}
          </nav>

          {/* Right Area: Settings & User Identity Badge */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Settings Icon */}
            <button
              onClick={() => setActiveTab('settings')}
              className={`p-2 rounded-[7px] text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer ${
                activeTab === 'settings' ? 'text-[#18181B] bg-[#F4F4F5]' : ''
              }`}
              title="Settings & Credentials"
            >
              <Settings className="h-4 w-4" />
            </button>

            <div className="h-4 w-px bg-[#E4E4E7]" />

            {user ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('profile')}
                  className="flex items-center gap-2 px-2.5 py-1 rounded-[7px] bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] text-[13px] font-semibold text-[#18181B] transition-colors cursor-pointer"
                  title={`Logged in as ${user.name} (${user.email})`}
                >
                  <span className="w-5 h-5 rounded-full bg-[#18181B] text-[#F5B400] flex items-center justify-center text-[10px] font-bold uppercase">
                    {user.name.charAt(0) || 'U'}
                  </span>
                  <span>{user.name.trim().split(' ')[0]}</span>
                </button>

                <button
                  onClick={onLogout}
                  className="p-1.5 rounded-[7px] text-[#71717A] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Sign out of AutoReach"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-semibold text-[#52525B] hidden sm:inline">Zero</span>
                <button
                  onClick={onOpenAuth}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F5B400] hover:bg-[#E5A700] text-[#18181B] font-bold text-xs rounded-[7px] transition-colors cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
