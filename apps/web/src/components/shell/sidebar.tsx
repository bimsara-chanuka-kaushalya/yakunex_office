'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth, useLang } from '@/components/providers';
import { YakunexMark } from '@/components/brand/logo';
import { Avatar } from '@/components/ui/avatar';
import { playAlertChime, showDesktopNotification } from '@/lib/alerts';
import { liveGet } from '@/lib/api';
import { useLiveSync } from '@/lib/use-live-sync';
import { NAV_SECTIONS, getModuleAccessState, isNavItemVisibleForRole } from '@/lib/nav';
import { ROLE_LABELS, type Role } from '@/lib/permissions';
import { APP_EDITION, APP_VERSION } from '@/lib/version';
import { cn } from '@/lib/cn';

export function Sidebar({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const pathname = usePathname();
  const { user, can } = useAuth();
  const { t, lang } = useLang();
  const [badges, setBadges] = useState<{ notifications: number; approvals: number }>({
    notifications: 0,
    approvals: 0,
  });
  const prevBadgesRef = useRef<{ notifications: number; approvals: number } | null>(null);

  const pollBadges = useCallback(async () => {
    if (!user) return;
    const isIntern = user.role === 'INTERN';
    try {
      const [notifs, apps] = await Promise.all([
        liveGet<Array<{ read?: boolean }>>('/notifications').catch(() => []),
        isIntern ? Promise.resolve([]) : liveGet<Array<{ status?: string }>>('/approvals').catch(() => []),
      ]);
      const nextNotifs = Array.isArray(notifs) ? notifs.filter((n) => !n.read).length : 0;
      const nextApprovals = Array.isArray(apps) ? apps.filter((a) => a.status === 'PENDING').length : 0;
      const prev = prevBadgesRef.current;
      if (prev && nextApprovals > prev.approvals) {
        playAlertChime();
        showDesktopNotification(
          'Yakunex Hub Approval',
          `You have ${nextApprovals} pending approval(s).`,
        );
      }
      prevBadgesRef.current = { notifications: nextNotifs, approvals: nextApprovals };
      setBadges({ notifications: nextNotifs, approvals: nextApprovals });
    } catch {
      // ignore transient errors
    }
  }, [user]);

  useEffect(() => {
    void pollBadges();
    const onRefresh = () => void pollBadges();
    if (typeof window !== 'undefined') {
      window.addEventListener('yakunex:notifications-updated', onRefresh);
      window.addEventListener('yakunex:meeting-started', onRefresh);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('yakunex:notifications-updated', onRefresh);
        window.removeEventListener('yakunex:meeting-started', onRefresh);
      }
    };
  }, [pollBadges]);

  useLiveSync(pollBadges);

  return (
    <nav
      aria-label="Main"
      className="studio-sidebar flex h-full flex-col text-ink transition-all duration-300 ease-spring"
    >
      {/* Executive Studio Brand Header */}
      <div
        className={cn(
          'flex items-center border-b border-sidebar-line/70 py-4',
          collapsed ? 'flex-col gap-2.5 px-2' : 'justify-between px-4',
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className={cn('flex items-center', collapsed ? 'justify-center' : 'gap-3 min-w-0')}
          title="Yakunex Hub"
        >
          <div className="relative shrink-0">
            <YakunexMark className="h-9 w-9 drop-shadow-[0_4px_12px_rgba(232,173,64,0.35)]" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-success" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <p className="truncate font-display text-[15px] font-bold tracking-tight text-ink">
                  Yakunex
                </p>
                <span className="rounded-full border border-gold/35 bg-gold/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-gold-strong dark:text-gold">
                  {APP_VERSION}
                </span>
              </div>
              <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-gold-strong/90 dark:text-gold/85">
                {APP_EDITION}
              </p>
            </div>
          )}
        </Link>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line/70 bg-surface/60 text-muted transition hover:border-gold/40 hover:text-ink dark:border-white/10 dark:bg-white/[0.04] md:flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Role-Specific Studio Navigation */}
      <div className={cn('flex-1 space-y-5 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-3')}>
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((item) =>
            isNavItemVisibleForRole(item, user?.role, can),
          );
          if (items.length === 0) return null;
          return (
            <div key={section.title.en}>
              {!collapsed ? (
                <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted/75">
                  {section.title[lang]}
                </p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-line/70 dark:bg-white/10" />
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  const notifCount = item.key === 'notifications' ? badges.notifications : 0;
                  const appCount = item.key === 'approvals' ? badges.approvals : 0;
                  const hasDot = notifCount > 0 || appCount > 0;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={collapsed ? t(item.key) : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center rounded-xl text-[13px] font-medium transition-all duration-200 ease-spring',
                          collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2',
                          active
                            ? 'border border-gold/30 bg-gradient-to-r from-gold/18 via-gold/10 to-transparent font-semibold text-gold-strong shadow-[0_6px_18px_-10px_rgba(232,173,64,0.65)] dark:text-gold'
                            : 'border border-transparent text-ink/75 hover:bg-ink/[0.045] hover:text-ink dark:text-white/70 dark:hover:bg-white/[0.06] dark:hover:text-white',
                        )}
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gold shadow-[0_0_10px_rgba(232,173,64,0.85)]" />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-105',
                            active
                              ? 'text-gold-strong dark:text-gold'
                              : 'text-muted group-hover:text-ink dark:group-hover:text-white',
                          )}
                        />
                        {!collapsed && <span className="flex-1 truncate">{t(item.key)}</span>}
                        {!collapsed && getModuleAccessState(item.key, user?.role) === 'LOCKED' && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="Locked" />
                        )}
                        {!collapsed && notifCount > 0 && (
                          <span className="rounded-full bg-danger px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {notifCount}
                          </span>
                        )}
                        {!collapsed && appCount > 0 && (
                          <span className="rounded-full bg-gold px-1.5 py-0.5 font-mono text-[10px] font-bold text-gold-ink">
                            {appCount}
                          </span>
                        )}
                        {collapsed && hasDot && (
                          <span
                            className={cn(
                              'absolute right-2.5 top-2 h-2 w-2 rounded-full ring-2 ring-sidebar',
                              notifCount > 0 ? 'bg-danger' : 'bg-gold',
                            )}
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Studio User Footer Card */}
      {user && (
        <div className={cn('border-t border-sidebar-line/70', collapsed ? 'p-2' : 'p-3')}>
          <Link
            href="/profile"
            onClick={onNavigate}
            title={collapsed ? `${user.fullName} · Profile` : undefined}
            className={cn(
              'studio-bento flex items-center rounded-2xl transition-all hover:border-gold/40',
              collapsed ? 'justify-center p-1.5' : 'gap-2.5 p-2.5',
            )}
          >
            <Avatar
              src={user.avatarUrl}
              name={user.fullName}
              fallbackText={user.companyId ? user.companyId.slice(-4) : user.fullName.slice(0, 2).toUpperCase()}
              size="md"
              className="shrink-0 font-mono ring-2 ring-gold/25"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-semibold text-ink">{user.fullName}</p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  {user.companyId && (
                    <span className="rounded-md bg-gold/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-gold-strong dark:text-gold">
                      {user.companyId}
                    </span>
                  )}
                  <span className="truncate text-[10px] text-muted">
                    {ROLE_LABELS[user.role as Role]?.[lang] ?? user.role}
                  </span>
                </div>
              </div>
            )}
          </Link>
        </div>
      )}
    </nav>
  );
}
