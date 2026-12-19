'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Clock,
  Command,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  Minimize2,
  Sparkles,
  Video,
} from 'lucide-react';
import { useAuth } from '@/components/providers';
import { cn } from '@/lib/cn';

/**
 * Executive Neo-Luxury Floating Quick-Action Pill Bar (desktop)
 * + Mobile-First Frosted Glass Bottom Navigation Dock (mobile).
 */
export function StudioQuickDock({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const [minimized, setMinimized] = useState(false);

  // Hide floating dock inside full-screen meeting room and avoid covering chat composer on desktop
  const isMeetRoute = Boolean(pathname?.startsWith('/meet'));
  const isChatRoute = Boolean(pathname?.startsWith('/chat'));
  if (isMeetRoute) return null;

  const isIntern = user?.role === 'INTERN';
  const meetHref = isIntern ? '/meetings' : '/meet?instant=1';

  const desktopItems = [
    { key: 'dashboard', label: 'Studio', href: '/dashboard', icon: LayoutDashboard },
    { key: 'tasks', label: 'Tasks', href: '/tasks', icon: ListChecks },
    { key: 'chat', label: 'Chat', href: '/chat', icon: MessageSquare },
    { key: 'attendance', label: 'Time', href: '/attendance', icon: Clock },
  ];

  const mobileItems = [
    { key: 'dashboard', label: 'Studio', href: '/dashboard', icon: LayoutDashboard },
    { key: 'tasks', label: 'Tasks', href: '/tasks', icon: ListChecks },
    { key: 'meetings', label: 'Meet', href: '/meetings', icon: Video },
    { key: 'chat', label: 'Chat', href: '/chat', icon: MessageSquare },
  ];

  return (
    <>
      {/* Desktop Floating Quick-Action Pill Bar (hidden on /chat so composer is never covered) */}
      {!isChatRoute && (
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 hidden justify-center px-4 md:flex">
        {minimized ? (
          <button
            type="button"
            onClick={() => setMinimized(false)}
            title="Expand Studio Quick Dock"
            className="studio-dock pointer-events-auto flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold text-ink transition-transform duration-200 hover:-translate-y-0.5 active:scale-95"
          >
            <Sparkles className="h-4 w-4 text-gold-strong dark:text-gold" />
            <span>Studio Dock</span>
          </button>
        ) : (
          <nav
            aria-label="Quick Action Dock"
            className="studio-dock pointer-events-auto flex items-center gap-1 rounded-full px-2 py-1.5"
          >
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('yakunex:command-palette'))}
              className="flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/14 px-3 py-1.5 text-xs font-semibold text-gold-strong transition hover:bg-gold/22 dark:text-gold"
              title="Open Command Center (Ctrl+K)"
            >
              <Command className="h-3.5 w-3.5" />
              <span>Command</span>
              <kbd className="rounded bg-surface/80 px-1 py-0.5 font-mono text-[9px] text-muted dark:bg-black/40">
                ⌘K
              </kbd>
            </button>

            <div className="mx-1 h-5 w-px bg-line/80 dark:bg-white/10" />

            {desktopItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200',
                    active
                      ? 'bg-ink text-surface shadow-xs dark:bg-white dark:text-[#0B0D12]'
                      : 'text-ink/75 hover:bg-ink/[0.06] hover:text-ink dark:text-white/75 dark:hover:bg-white/[0.09] dark:hover:text-white',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <div className="mx-1 h-5 w-px bg-line/80 dark:bg-white/10" />

            <button
              type="button"
              onClick={() => router.push(meetHref)}
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#F5C663] via-[#E5A736] to-[#C8881A] px-3.5 py-1.5 text-xs font-bold text-[#14110A] shadow-[0_6px_16px_-4px_rgba(229,167,54,0.6)] transition hover:brightness-105 active:scale-95"
            >
              <Video className="h-3.5 w-3.5" />
              <span>{isIntern ? 'Meetings' : 'Instant Meet'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Minimize Dock"
              className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-ink/[0.06] hover:text-ink dark:hover:bg-white/[0.09]"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          </nav>
        )}
      </div>
      )}

      {/* Mobile-First Frosted Glass Bottom Navigation Dock */}
      <nav
        aria-label="Mobile navigation"
        className="studio-dock fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-[24px] px-2 py-1.5 md:hidden"
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[10.5px] font-semibold transition',
                active
                  ? 'bg-gold/18 text-gold-strong dark:text-gold'
                  : 'text-muted hover:text-ink',
              )}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[10.5px] font-semibold text-muted transition hover:text-ink"
        >
          <Menu className="h-4.5 w-4.5" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
