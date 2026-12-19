'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, X } from 'lucide-react';
import { ROLE_PREVIEW_OPTIONS, useAuth, useLang } from '@/components/providers';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { ForcePasswordChange } from './force-password-change';
import { MeetingAlertListener } from './meeting-alert-listener';
import { CommandPalette } from './command-palette';
import { AttendanceAssistant } from './attendance-assistant';
import { StudioQuickDock } from './studio-quick-dock';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

const SIDEBAR_STORAGE_KEY = 'yh-studio-sidebar-collapsed';

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, user, isSuperAdminReal, previewRole, setPreviewRole } = useAuth();
  const activePreviewLabel = ROLE_PREVIEW_OPTIONS.find((o) => o.key === previewRole)?.label;
  const { t } = useLang();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1') {
        setSidebarCollapsed(true);
      }
    } catch {
      /* ignore */
    }
    const onToggle = () => {
      setSidebarCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
        } catch {
          /* ignore */
        }
        return next;
      });
    };
    window.addEventListener('yakunex:toggle-sidebar', onToggle);
    return () => window.removeEventListener('yakunex:toggle-sidebar', onToggle);
  }, []);

  const toggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, pathname, router]);

  if (status !== 'authenticated' || !user) {
    return (
      <div className="studio-canvas flex min-h-dvh" aria-busy="true" aria-label={t('loading')}>
        <div className="hidden w-[260px] border-r border-sidebar-line/70 bg-sidebar/80 md:block" />
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-9 w-56 rounded-2xl" />
          <Skeleton className="h-4 w-80 rounded-xl" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-32 rounded-[22px]" />
            <Skeleton className="h-32 rounded-[22px]" />
            <Skeleton className="h-32 rounded-[22px]" />
          </div>
        </div>
      </div>
    );
  }

  const isFullWorkspace =
    pathname === '/chat' ||
    pathname === '/meetings' ||
    Boolean(pathname?.startsWith('/chat/')) ||
    Boolean(pathname?.startsWith('/meetings/'));

  return (
    <div className="studio-canvas min-h-dvh md:flex">
      {/* Collapsible Frosted Glass Sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-300 ease-spring md:block',
          sidebarCollapsed ? 'w-[78px]' : 'w-[260px]',
        )}
      >
        <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={toggleCollapse} />
      </aside>

      {/* Mobile Frosted Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[6px] animate-fade-in"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-pop animate-slide-in-left">
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawerOpen(true)} />
        {isSuperAdminReal && previewRole && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-xs font-medium text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Super Admin Testing Preview:</strong> Viewing system as{' '}
                <strong className="underline">{activePreviewLabel}</strong> (UI/Sidebar/Permissions preview only — no employee account is modified)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewRole(null);
                router.push('/dashboard');
              }}
              className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700"
            >
              <X className="h-3 w-3" /> Exit Preview
            </button>
          </div>
        )}
        <main
          id="main"
          className={cn(
            'flex-1',
            isFullWorkspace
              ? 'px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-3.5 md:pb-4 lg:px-5'
              : 'px-3.5 pb-24 pt-4 sm:px-6 sm:pt-6 md:pb-24 lg:px-8 lg:pt-7',
          )}
        >
          <div className={cn('mx-auto w-full animate-fade-in', isFullWorkspace ? 'max-w-[1600px]' : 'max-w-7xl')}>
            {children}
          </div>
        </main>
      </div>

      <StudioQuickDock onOpenMobileMenu={() => setDrawerOpen(true)} />
      <MeetingAlertListener />
      <CommandPalette />
      <AttendanceAssistant />
      {user.mustChangePassword && <ForcePasswordChange />}
    </div>
  );
}
