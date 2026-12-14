import React, { useState } from 'react';
import { AutoReachLogo } from './AutoReachLogo';
import {
  Settings,
  LogIn,
  LogOut,
  Menu,
  X,
  Bell,
} from 'lucide-react';
import type { AuthUser } from '../types';

export type TabType =
  | 'home'
  | 'outreach'
  | 'live'
  | 'cycles'
  | 'hackathons'
  | 'programs'
  | 'whatsapp'
  | 'about'
  | 'reviews'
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
  unreadCount?: number;
  onOpenNotifications?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  sentCount,
  hasResume,
  user,
  onOpenAuth,
  onLogout,
  unreadCount = 0,
  onOpenNotifications,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: TabType;
    label: string;
    badge?: React.ReactNode;
  }> = [
    { id: 'home', label: 'Home' },
    {
      id: 'outreach',
      label: 'Outreach & Apps',
      badge:
        sentCount > 0 ? (
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
              activeTab === 'outreach'
                ? 'bg-[#18181B] text-white'
                : 'bg-[#F4F4F5] text-[#52525B]'
            }`}
          >
            {sentCount}
          </span>
        ) : null,
    },
    {
      id: 'live',
      label: 'Openings',
      badge: <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />,
    },
    { id: 'cycles', label: 'Hiring cycles' },
    { id: 'hackathons', label: 'Hackathons' },
    { id: 'programs', label: 'Programs' },
    {
      id: 'whatsapp',
      label: 'WhatsApp updates',
      badge: <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />,
    },
    {
      id: 'profile',
      label: 'Profile',
      badge: !hasResume ? (
        <span className="h-2 w-2 rounded-full bg-[#F5B400]" title="Resume required" />
      ) : null,
    },
    { id: 'about', label: 'About' },
    { id: 'reviews', label: 'Reviews' },
  ];

  const handleSelect = (tab: TabType) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white select-none">
      {/* Brand Header */}
      <div className="px-3 pt-1 pb-3.5 mb-2.5 border-b border-[#E4E4E7] flex items-center justify-between">
        <AutoReachLogo
          size="sm"
          showBadge={false}
          theme="light"
          onClick={() => handleSelect('home')}
        />
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-[#52525B] hover:bg-[#F4F4F5]"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Vertical Nav Links matching clean warm pill design */}
      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto px-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-[8px] flex items-center justify-between text-[14px] transition-colors cursor-pointer text-left ${
                isActive
                  ? 'bg-[#FEF3C7] text-[#18181B] font-semibold'
                  : 'text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] font-medium'
              }`}
            >
              <span>{item.label}</span>
              {item.badge}
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls: Alerts, Settings, User */}
      <div className="mt-auto pt-3 border-t border-[#E4E4E7] space-y-1 px-1">
        {onOpenNotifications && (
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenNotifications();
            }}
            className="w-full px-3.5 py-2 rounded-[8px] flex items-center justify-between text-[13.5px] font-medium text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#71717A]" />
              <span>Alerts</span>
            </span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#F5B400] text-[#18181B] text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </button>
        )}

        <button
          onClick={() => handleSelect('settings')}
          className={`w-full px-3.5 py-2 rounded-[8px] flex items-center gap-2 text-[13.5px] transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[#FEF3C7] text-[#18181B] font-semibold'
              : 'text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] font-medium'
          }`}
        >
          <Settings className="h-4 w-4 text-[#71717A]" />
          <span>Settings</span>
        </button>

        <div className="pt-2">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] border border-[#E4E4E7] bg-white">
              <button
                onClick={() => handleSelect('profile')}
                className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
                title={`Logged in as ${user.name} (${user.email})`}
              >
                <span className="w-6 h-6 rounded-full bg-[#18181B] text-[#F5B400] flex items-center justify-center text-[11px] font-bold uppercase shrink-0">
                  {user.name.charAt(0) || 'U'}
                </span>
                <span className="font-semibold text-[13px] text-[#18181B] truncate">
                  {user.name.trim().split(' ')[0]}
                </span>
              </button>

              <button
                onClick={onLogout}
                className="p-1.5 rounded text-[#71717A] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <span className="text-[13.5px] font-semibold text-[#52525B] pl-1">Zero</span>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs rounded-[7px] transition-colors cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Vertical Sidebar */}
      <aside className="hidden md:flex flex-col w-[220px] shrink-0 border-r border-[#E4E4E7] bg-white h-screen sticky top-0 py-4 px-3 z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Header Bar */}
      <header className="md:hidden border-b border-[#E4E4E7] bg-white sticky top-0 z-40 px-4 h-14 flex items-center justify-between shrink-0">
        <AutoReachLogo
          size="sm"
          showBadge={false}
          theme="light"
          onClick={() => handleSelect('home')}
        />
        <div className="flex items-center gap-2">
          {!user && (
            <button
              onClick={onOpenAuth}
              className="px-3 py-1.5 bg-[#18181B] text-white font-semibold text-xs rounded-[7px] cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-[7px] border border-[#E4E4E7] text-[#18181B] bg-white"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[250px] max-w-[80vw] h-full bg-white border-r border-[#E4E4E7] py-4 px-3 z-10 shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
