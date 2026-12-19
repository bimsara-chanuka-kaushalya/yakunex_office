'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Coffee,
  Database,
  LogIn,
  LogOut,
  Moon,
  PanelLeft,
  PlusCircle,
  Search,
  Sparkles,
  Square,
  Sun,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { useAuth, useLang, useTheme } from '@/components/providers';
import { useToast } from '@/components/ui/toast';
import { ApiError, liveGet, post } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ALL_NAV_ITEMS, isNavItemVisibleForRole } from '@/lib/nav';
import { PERMISSIONS } from '@/lib/permissions';

interface Command {
  id: string;
  label: string;
  hint: string;
  group: 'Quick Create' | 'Daily Actions' | 'Studio Controls' | 'Modules';
  icon: LucideIcon;
  keywords: string;
  run: () => Promise<void> | void;
}

/** Ctrl/⌘+K Smart Global Command Center: instant search, inline quick-create task, daily actions & studio controls. */
export function CommandPalette() {
  const router = useRouter();
  const toast = useToast();
  const { user, can } = useAuth();
  const { t } = useLang();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [quickTaskMode, setQuickTaskMode] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskProjectId, setQuickTaskProjectId] = useState('');
  const [quickProjects, setQuickProjects] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [creatingTask, setCreatingTask] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('yakunex:command-palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('yakunex:command-palette', onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      setQuickTaskMode(false);
      setQuickTaskTitle('');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const apiAction = (path: string, ok: string) => async () => {
      try {
        await post(path, path === '/attendance/clock-in' ? { workMode: 'OFFICE', deviceType: 'Desktop Web' } : undefined);
        toast.success(ok);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'That did not work.');
      }
    };

    const list: Command[] = [];

    // Quick Create
    if (can(PERMISSIONS.TASKS_WRITE)) {
      list.push({
        id: 'quick-task',
        label: 'Quick Create Task',
        hint: 'Instant',
        group: 'Quick Create',
        icon: PlusCircle,
        keywords: 'new create add task todo issue',
        run: () => {
          setQuickTaskMode(true);
          setTimeout(() => inputRef.current?.focus(), 0);
        },
      });
    }
    if (user?.role !== 'INTERN' && can(PERMISSIONS.CHAT_USE)) {
      list.push({
        id: 'meet',
        label: 'Start Instant Spatial Meeting',
        hint: 'Studio',
        group: 'Quick Create',
        icon: Video,
        keywords: 'meet call video huddle studio instant',
        run: () => router.push('/meet?instant=1'),
      });
    }
    if (can(PERMISSIONS.TIME_OWN)) {
      list.push({
        id: 'leave',
        label: 'Request Leave',
        hint: 'HR / Leave',
        group: 'Quick Create',
        icon: ArrowRight,
        keywords: 'leave holiday sick vacation request',
        run: () => router.push('/leave'),
      });
    }

    // Daily Actions
    list.push({
      id: 'my-day',
      label: 'Open Executive Studio Dashboard',
      hint: 'Home',
      group: 'Daily Actions',
      icon: Sparkles,
      keywords: 'today home dashboard my day studio',
      run: () => router.push('/dashboard'),
    });
    if (can(PERMISSIONS.TIME_OWN)) {
      list.push(
        { id: 'clock-in', label: 'Clock In (Office)', hint: 'Attendance', group: 'Daily Actions', icon: LogIn, keywords: 'clock in start day attendance', run: apiAction('/attendance/clock-in', 'Clocked in') },
        { id: 'break', label: 'Toggle Break', hint: 'Attendance', group: 'Daily Actions', icon: Coffee, keywords: 'break lunch tea pause', run: apiAction('/attendance/break', 'Break updated') },
        { id: 'stop-timer', label: 'Stop Active Timer', hint: 'Time Tracker', group: 'Daily Actions', icon: Square, keywords: 'stop timer pause time', run: apiAction('/time-entries/stop', 'Timer stopped') },
        { id: 'clock-out', label: 'Clock Out', hint: 'Attendance', group: 'Daily Actions', icon: LogOut, keywords: 'clock out end day leave office', run: apiAction('/attendance/clock-out', 'Clocked out') },
      );
    }

    // Studio Controls
    list.push(
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Warm Alabaster Light Theme' : 'Switch to Deep Graphite Dark Theme',
        hint: 'Appearance',
        group: 'Studio Controls',
        icon: theme === 'dark' ? Sun : Moon,
        keywords: 'theme dark light mode appearance',
        run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'toggle-sidebar',
        label: 'Toggle Collapsible Glass Sidebar',
        hint: 'Layout',
        group: 'Studio Controls',
        icon: PanelLeft,
        keywords: 'sidebar collapse expand rail layout',
        run: () => {
          window.dispatchEvent(new Event('yakunex:toggle-sidebar'));
        },
      },
    );

    if (user?.role === 'SUPER_ADMIN') {
      list.push({
        id: 'supabase-guard',
        label: 'Open Supabase Live Usage Guard & Cleanup',
        hint: 'Super Admin',
        group: 'Studio Controls',
        icon: Database,
        keywords: 'supabase database usage cleanup health storage egress',
        run: () => router.push('/settings'),
      });
    }

    // Modules
    const modules: Command[] = ALL_NAV_ITEMS.filter((item) => isNavItemVisibleForRole(item, user?.role, can)).map((item) => ({
      id: `nav-${item.key}`,
      label: t(item.key as Parameters<typeof t>[0]) || item.key,
      hint: 'Module',
      group: 'Modules',
      icon: item.icon,
      keywords: `${item.key} ${item.description}`.toLowerCase(),
      run: () => router.push(item.href),
    }));

    return [...list, ...modules];
  }, [can, router, setTheme, t, theme, toast, user?.role]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    const score = (c: Command) => {
      const label = c.label.toLowerCase();
      if (label.startsWith(q)) return 0;
      const words = c.keywords.split(/\s+/);
      if (label.includes(q) || words[0]?.startsWith(q)) return 1;
      if (words.some((w) => w.startsWith(q))) return 2;
      return c.keywords.includes(q) ? 3 : -1;
    };
    return commands
      .map((c) => ({ c, s: score(c) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s)
      .map((x) => x.c);
  }, [commands, query]);

  if (!open || !user) return null;

  async function choose(c: Command | undefined) {
    if (!c) return;
    if (c.id === 'quick-task') {
      await c.run();
      return;
    }
    setOpen(false);
    await c.run();
  }

  useEffect(() => {
    if (!quickTaskMode || quickProjects.length > 0) return;
    let active = true;
    liveGet<Array<{ id: string; code: string; name: string }>>('/projects')
      .then((list) => {
        if (active && Array.isArray(list)) {
          setQuickProjects(list.map((p) => ({ id: p.id, code: p.code, name: p.name })));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [quickTaskMode, quickProjects.length]);

  async function submitQuickTask(e: React.FormEvent) {
    e.preventDefault();
    const title = quickTaskTitle.trim();
    if (!title || creatingTask) return;
    setCreatingTask(true);
    try {
      await post('/tasks', {
        title,
        ...(quickTaskProjectId ? { projectId: quickTaskProjectId } : {}),
        priority: 'MEDIUM',
        status: 'TODO',
      });
      toast.success(`Task created: ${title}`);
      setQuickTaskProjectId('');
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not create task.');
    } finally {
      setCreatingTask(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 px-4 pt-[11vh] backdrop-blur-[8px] animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Yakunex Smart Command Center"
        onClick={(e) => e.stopPropagation()}
        className="studio-dock w-full max-w-xl overflow-hidden rounded-[24px]"
      >
        {quickTaskMode ? (
          <form onSubmit={submitQuickTask} className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/12 px-2.5 py-0.5 text-[11px] font-bold text-gold-strong dark:text-gold">
                <PlusCircle className="h-3.5 w-3.5" /> Quick Create Task
              </span>
              <button
                type="button"
                onClick={() => setQuickTaskMode(false)}
                className="text-xs font-medium text-muted hover:text-ink"
              >
                ← Back
              </button>
            </div>
            <input
              ref={inputRef}
              value={quickTaskTitle}
              onChange={(e) => setQuickTaskTitle(e.target.value)}
              placeholder="What needs to get done? Press Enter to create…"
              className="h-12 w-full rounded-xl border border-line bg-surface/80 px-4 text-sm text-ink outline-none focus:border-gold dark:border-white/10 dark:bg-black/30"
              required
            />
            {quickProjects.length > 0 && (
              <select
                value={quickTaskProjectId}
                onChange={(e) => setQuickTaskProjectId(e.target.value)}
                aria-label="Project for quick task"
                className="mt-2.5 h-9 w-full rounded-xl border border-line bg-surface/80 px-3 text-xs text-ink outline-none focus:border-gold dark:border-white/10 dark:bg-black/30"
              >
                <option value="">Project: General Work (GEN)</option>
                {quickProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            )}
            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-muted">Creates a TODO task instantly in your workspace.</span>
              <button
                type="submit"
                disabled={creatingTask || !quickTaskTitle.trim()}
                className="rounded-full bg-gradient-to-b from-[#F5C663] to-[#C8881A] px-4 py-1.5 text-xs font-bold text-[#14110A] disabled:opacity-40"
              >
                {creatingTask ? 'Creating…' : 'Create Task'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex items-center gap-2.5 border-b border-line/80 px-4 dark:border-white/10">
              <Search className="h-4 w-4 text-gold-strong dark:text-gold" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCursor((c) => Math.min(c + 1, Math.max(0, results.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCursor((c) => Math.max(c - 1, 0));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    void choose(results[cursor]);
                  }
                }}
                placeholder="Type a command, create a task, or jump to any module…"
                className="h-13 flex-1 bg-transparent py-3.5 text-[14.5px] text-ink outline-none placeholder:text-muted"
              />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted dark:border-white/10">
                ESC
              </kbd>
            </div>
            <ul className="max-h-[54vh] overflow-y-auto p-2">
              {results.length === 0 && (
                <li className="px-3 py-8 text-center text-[13px] text-muted">No matching commands.</li>
              )}
              {results.map((c, i) => {
                const Icon = c.icon;
                const prevGroup = i > 0 ? results[i - 1]?.group : null;
                const showHeader = !query.trim() && c.group !== prevGroup;
                return (
                  <li key={c.id}>
                    {showHeader && (
                      <p className="px-3 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted/75">
                        {c.group}
                      </p>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => void choose(c)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] transition',
                        i === cursor
                          ? 'border border-gold/30 bg-gold/15 font-semibold text-ink'
                          : 'border border-transparent text-ink/85 hover:bg-ink/[0.04] dark:hover:bg-white/[0.05]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                          i === cursor
                            ? 'bg-gold/25 text-gold-strong dark:text-gold'
                            : 'bg-ink/[0.05] text-muted dark:bg-white/[0.06]',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="flex-1 truncate">{c.label}</span>
                      <span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-medium text-muted dark:bg-white/[0.06]">
                        {c.hint}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
