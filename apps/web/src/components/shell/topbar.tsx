'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, Eye, LogOut, Menu, Monitor, Moon, Search, Sparkles, Sun } from 'lucide-react';
import {
  ROLE_PREVIEW_OPTIONS,
  useAuth,
  useLang,
  useTheme,
  type RolePreviewPreset,
  type ThemeChoice,
} from '@/components/providers';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, type Role } from '@/lib/permissions';
import { APP_VERSION } from '@/lib/version';
import { findNavItem } from '@/lib/nav';

const THEME_OPTIONS: { value: ThemeChoice; icon: typeof Sun; labelKey: string }[] = [
  { value: 'light', icon: Sun, labelKey: 'lightTheme' },
  { value: 'dark', icon: Moon, labelKey: 'darkTheme' },
  { value: 'system', icon: Monitor, labelKey: 'systemTheme' },
];

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, isSuperAdminReal, previewRole, setPreviewRole } = useAuth();
  const { theme, setTheme } = useTheme();
  const { lang, setLang, t } = useLang();

  const segment = pathname.split('/')[1] ?? 'dashboard';
  const current = findNavItem(segment);
  const title = t(current?.key ?? 'dashboard');

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  return (
    <header className="material sticky top-0 z-30 flex h-[62px] items-center gap-2.5 border-b border-line/70 px-3.5 sm:gap-3 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onMenu}
        className="rounded-xl border border-line/70 bg-surface/70 p-2 text-muted transition-colors hover:border-gold/40 hover:text-ink md:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-4.5 w-4.5" />
      </button>

      {/* Architectural Studio Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide text-gold-strong dark:text-gold sm:inline-flex">
          <Sparkles className="h-3 w-3" />
          <span>{APP_VERSION}</span>
        </span>
        <ChevronRight className="hidden h-3.5 w-3.5 text-muted/50 sm:inline" />
        <h1 className="truncate font-display text-[17px] font-bold tracking-tight text-ink capitalize sm:text-[19px]">
          {title}
        </h1>
      </div>

      {/* Center Smart Command Center Trigger */}
      <div className="mx-auto hidden max-w-sm flex-1 lg:block">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('yakunex:command-palette'))}
          className="flex w-full items-center gap-2.5 rounded-full border border-line/80 bg-surface/75 px-4 py-1.5 text-left text-xs text-muted shadow-2xs transition-all hover:border-gold/45 hover:text-ink dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-gold-strong dark:text-gold" />
          <span className="flex-1 truncate">Search, create task, start meeting…</span>
          <kbd className="rounded-md border border-line/80 bg-canvas/80 px-1.5 py-0.5 font-mono text-[10px] text-muted dark:border-white/10 dark:bg-black/40">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right Studio Controls */}
      <div className="ml-auto flex items-center gap-2">
        {isSuperAdminReal && (
          <label
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/12 px-2.5 py-1 text-xs font-medium text-gold-strong dark:text-gold"
            title="Super Admin Role Preview (Testing Only)"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xl:inline">View as:</span>
            <select
              aria-label="Preview system as role"
              value={previewRole ?? ''}
              onChange={(e) => {
                const next = (e.target.value || null) as RolePreviewPreset | null;
                setPreviewRole(next);
                router.push('/dashboard');
              }}
              className="max-w-[135px] cursor-pointer bg-transparent text-xs font-semibold text-ink focus:outline-none dark:text-gold"
            >
              <option value="" className="bg-surface text-ink">Super Admin (Actual)</option>
              {ROLE_PREVIEW_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key} className="bg-surface text-ink">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Segmented Theme Switcher */}
        <div role="radiogroup" aria-label={t('theme')} className="segmented hidden sm:inline-flex">
          {THEME_OPTIONS.map(({ value, icon: Icon, labelKey }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={theme === value}
              aria-label={t(labelKey)}
              title={t(labelKey)}
              onClick={() => setTheme(value)}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>

        {/* Language Switcher */}
        <div role="radiogroup" aria-label={t('language')} className="segmented">
          {(['en', 'si'] as const).map((code) => (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={lang === code}
              onClick={() => setLang(code)}
            >
              {code === 'en' ? 'EN' : 'සිං'}
            </button>
          ))}
        </div>

        {/* Profile Capsule */}
        {user && (
          <button
            type="button"
            onClick={() => router.push('/profile')}
            title="View Profile"
            className="ml-0.5 hidden items-center gap-2 rounded-full border border-line/80 bg-surface/75 py-1 pl-1.5 pr-3 transition hover:border-gold/45 dark:border-white/10 dark:bg-white/[0.06] md:flex"
          >
            <Avatar
              src={user.avatarUrl}
              name={user.fullName}
              fallbackText={user.fullName.slice(0, 1).toUpperCase()}
              size="sm"
            />
            <div className="text-left leading-none">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-ink">{user.fullName}</p>
                {user.companyId && (
                  <span className="rounded-full bg-gold/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-gold-strong dark:text-gold">
                    {user.companyId}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[10px] text-muted">
                {ROLE_LABELS[user.role as Role]?.[lang] ?? user.role}
              </p>
            </div>
          </button>
        )}

        <Button variant="ghost" size="sm" onClick={handleLogout} aria-label={t('signOut')}>
          <LogOut className="h-4 w-4" />
          <span className="hidden xl:inline">{t('signOut')}</span>
        </Button>
      </div>
    </header>
  );
}
