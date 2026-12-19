'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  FileText,
  Layers,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/components/providers';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, ApiError, post } from '@/lib/api';
import { cn } from '@/lib/cn';
import { exportBrandedPdf } from '@/lib/pdf-export';
import { isSilentRefresh, useLiveSync } from '@/lib/use-live-sync';

export interface TimeEntry {
  id: string;
  userId: string;
  userName: string;
  projectId: string | null;
  projectName: string;
  taskId: string | null;
  taskTitle: string;
  workCategory?: string;
  source: 'TIMER' | 'MANUAL';
  startedAt: string;
  endedAt: string | null;
  pausedAt?: string | null;
  pauseDurationSeconds?: number;
  durationMinutes: number;
  billable: boolean;
  note: string;
  latitude?: number | null;
  longitude?: number | null;
  locationLabel?: string | null;
  status?: 'RUNNING' | 'PAUSED' | 'SAVED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'REVISION_REQUIRED';
  approvedByName?: string | null;
}

interface TimeSummary {
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  approvedMinutes: number;
}

interface LiveMember {
  userId: string;
  userName: string;
  userRole: string;
  clockInAt: string | null;
  onBreak: boolean;
  projectName?: string | null;
  workMode: 'OFFICE' | 'REMOTE' | 'FIELD';
}

const ACTIVITIES: Array<{ name: string; color: string; dot: string; bar: string }> = [
  { name: 'Development', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30', dot: 'bg-emerald-500', bar: 'from-emerald-500 to-teal-400' },
  { name: 'Testing / QA', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30', dot: 'bg-sky-500', bar: 'from-sky-500 to-cyan-400' },
  { name: 'Design', color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30', dot: 'bg-violet-500', bar: 'from-violet-500 to-purple-400' },
  { name: 'Meeting', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30', dot: 'bg-amber-500', bar: 'from-amber-500 to-yellow-400' },
  { name: 'Research', color: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30', dot: 'bg-indigo-500', bar: 'from-indigo-500 to-blue-400' },
  { name: 'Documentation', color: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30', dot: 'bg-teal-500', bar: 'from-teal-500 to-emerald-400' },
  { name: 'Support', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30', dot: 'bg-rose-500', bar: 'from-rose-500 to-orange-400' },
  { name: 'Management', color: 'bg-gold/15 text-gold-strong dark:text-gold border-gold/30', dot: 'bg-gold', bar: 'from-[#E5A736] to-[#F6CB6E]' },
];

const ACTIVITY_META = new Map(ACTIVITIES.map((a) => [a.name, a]));
const FALLBACK_ACT = ACTIVITIES[0];
const QUICK_DURATIONS = [15, 30, 60, 120, 240, 480];
const TZ = 'Asia/Colombo';

function dayIsoColombo(date = new Date()): string {
  return new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

function clockColombo(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-LK', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: TZ,
  });
}

function formatElapsed(startedAtIso: string, pausedAt?: string | null, pauseDurationSeconds = 0): string {
  const endMs = pausedAt ? new Date(pausedAt).getTime() : Date.now();
  const rawSec = Math.floor((endMs - new Date(startedAtIso).getTime()) / 1000);
  const diffSec = Math.max(0, rawSec - (pauseDurationSeconds ?? 0));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function formatMins(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h}h ${String(r).padStart(2, '0')}m` : `${r}m`;
}

function formatDecHours(mins: number): string {
  return `${(Math.max(0, mins) / 60).toFixed(2)}h`;
}

function statusTone(status?: string): 'gold' | 'success' | 'danger' | 'neutral' {
  switch (status) {
    case 'APPROVED':
      return 'success';
    case 'REJECTED':
    case 'REVISION_REQUIRED':
      return 'danger';
    case 'RUNNING':
    case 'PAUSED':
    case 'SUBMITTED':
      return 'gold';
    default:
      return 'neutral';
  }
}

export async function captureBrowserGps(): Promise<{
  latitude: number;
  longitude: number;
  accuracyMeters: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 3500, maximumAge: 60_000 },
    );
  });
}

export function JibbleTimeTracker() {
  const { user } = useAuth();
  const toast = useToast();
  const [view, setView] = useState<'timeline' | 'weekly' | 'analytics' | 'log'>('timeline');
  const [activeTimer, setActiveTimer] = useState<TimeEntry | null>(null);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [summary, setSummary] = useState<TimeSummary>({
    todayMinutes: 0,
    weekMinutes: 0,
    monthMinutes: 0,
    approvedMinutes: 0,
  });
  const [liveTeam, setLiveTeam] = useState<LiveMember[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; title: string; projectId: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState('00:00:00');
  const [liveSecExtra, setLiveSecExtra] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [workCategory, setWorkCategory] = useState('Development');
  const [billable, setBillable] = useState(true);
  const [note, setNote] = useState('');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locking' | 'locked' | 'unavailable'>('idle');

  const [switchOpen, setSwitchOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualMinutes, setManualMinutes] = useState('60');
  const [manualNote, setManualNote] = useState('');
  const [submittingWeek, setSubmittingWeek] = useState(false);

  // Filters for Entry Log
  const [logSearch, setLogSearch] = useState('');
  const [logStatus, setLogStatus] = useState<'ALL' | 'SAVED' | 'SUBMITTED' | 'APPROVED' | 'RUNNING'>('ALL');
  const [selectedDay, setSelectedDay] = useState<string>(() => dayIsoColombo());

  const load = useCallback(async () => {
    if (!isSilentRefresh()) setLoading(true);
    try {
      const [res, prjs, tsks, att] = await Promise.all([
        api<{ activeTimer: TimeEntry | null; entries: TimeEntry[]; summary?: TimeSummary }>('/time-entries'),
        api<Array<{ id: string; name: string; code: string }>>('/projects').catch(() => []),
        api<Array<{ id: string; title: string; projectId: string | null }>>('/tasks').catch(() => []),
        api<{ liveBoard?: LiveMember[] }>('/attendance').catch(() => ({ liveBoard: [] })),
      ]);
      setActiveTimer(res.activeTimer);
      setEntries(res.entries ?? []);
      if (res.summary) setSummary(res.summary);
      setProjects(prjs);
      setTasks(tsks);
      setLiveTeam(att.liveBoard ?? []);
      if (prjs.length > 0) setProjectId((prev) => prev || prjs[0].id);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync(load);

  const isPaused = Boolean(activeTimer && (activeTimer.status === 'PAUSED' || activeTimer.pausedAt));

  useEffect(() => {
    if (!activeTimer) {
      setElapsed('00:00:00');
      setLiveSecExtra(0);
      return;
    }
    const tick = () => {
      setElapsed(
        formatElapsed(
          activeTimer.startedAt,
          activeTimer.pausedAt,
          activeTimer.pauseDurationSeconds ?? 0,
        ),
      );
      const endMs = activeTimer.pausedAt ? new Date(activeTimer.pausedAt).getTime() : Date.now();
      const rawSec = Math.floor((endMs - new Date(activeTimer.startedAt).getTime()) / 1000);
      setLiveSecExtra(Math.max(0, rawSec - (activeTimer.pauseDurationSeconds ?? 0)));
    };
    tick();
    if (isPaused) return;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeTimer, isPaused]);

  const filteredTasks = useMemo(
    () => (projectId ? tasks.filter((t) => !t.projectId || t.projectId === projectId) : tasks),
    [projectId, tasks],
  );

  // Jibble live totals (include live running timer minutes immediately!)
  const liveTodayMinutes = summary.todayMinutes + (activeTimer ? Math.floor(liveSecExtra / 60) : 0);
  const regularToday = Math.min(480, liveTodayMinutes);
  const overtimeToday = Math.max(0, liveTodayMinutes - 480);
  const targetPct = Math.min(100, Math.round((liveTodayMinutes / 480) * 100));
  const totalMinutes = entries.reduce((s, e) => s + e.durationMinutes, 0);
  const billableMinutes = entries.filter((e) => e.billable).reduce((s, e) => s + e.durationMinutes, 0);
  const billablePct = totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0;

  // Mon–Sun Week Days (strictly anchored to Asia/Colombo UTC+05:30)
  const weekDays = useMemo(() => {
    const shifted = new Date(Date.now() + 330 * 60_000);
    const diffToMon = (shifted.getUTCDay() + 6) % 7;
    const mondayUtcMs =
      Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - diffToMon) -
      330 * 60_000;
    const todayIso = dayIsoColombo();
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(mondayUtcMs + i * 86_400_000);
      const iso = dayIsoColombo(d);
      return {
        iso,
        short: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ }),
        day: d.toLocaleDateString('en-US', { day: 'numeric', timeZone: TZ }),
        isToday: iso === todayIso,
      };
    });
  }, []);

  // Selected Day Entries + Visual Timeline Segments (06:00 → 22:00)
  const dayEntries = useMemo(
    () =>
      entries
        .filter((e) => dayIsoColombo(new Date(e.startedAt)) === selectedDay)
        .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)),
    [entries, selectedDay],
  );
  const dayMinutesTotal = dayEntries.reduce(
    (s, e) => s + (e.endedAt ? e.durationMinutes : Math.floor(liveSecExtra / 60)),
    0,
  );

  const timelineSegments = useMemo(() => {
    const dayStartMin = 6 * 60;
    const spanMin = 16 * 60; // 06:00 to 22:00
    return dayEntries.map((e) => {
      const stDate = new Date(Date.parse(e.startedAt) + 330 * 60_000);
      const startMin = stDate.getUTCHours() * 60 + stDate.getUTCMinutes();
      const dur = Math.max(8, e.endedAt ? e.durationMinutes : Math.floor(liveSecExtra / 60) || 10);
      const leftPct = Math.max(0, Math.min(100, ((startMin - dayStartMin) / spanMin) * 100));
      const widthPct = Math.max(1.8, Math.min(100 - leftPct, (dur / spanMin) * 100));
      const meta = ACTIVITY_META.get(e.workCategory ?? 'Development') ?? FALLBACK_ACT;
      return { entry: e, leftPct, widthPct, meta, dur };
    });
  }, [dayEntries, liveSecExtra]);

  // Weekly Matrix Rows
  const weeklyRows = useMemo(() => {
    const map = new Map<string, { label: string; sub: string; category: string; days: Record<string, number>; total: number }>();
    for (const e of entries) {
      const dIso = dayIsoColombo(new Date(e.startedAt));
      if (!weekDays.some((w) => w.iso === dIso)) continue;
      const key = `${e.projectId ?? 'gen'}::${e.taskTitle || e.workCategory || 'General'}`;
      let row = map.get(key);
      if (!row) {
        row = {
          label: e.projectName || 'General Work',
          sub: e.taskTitle || e.workCategory || 'General',
          category: e.workCategory ?? 'Development',
          days: {},
          total: 0,
        };
        map.set(key, row);
      }
      row.days[dIso] = (row.days[dIso] ?? 0) + e.durationMinutes;
      row.total += e.durationMinutes;
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [entries, weekDays]);

  // Project & Activity Breakdown Analytics
  const projectBreakdown = useMemo(() => {
    const m = new Map<string, { name: string; mins: number; billable: number }>();
    for (const e of entries) {
      const k = e.projectName || 'General Work';
      const cur = m.get(k) ?? { name: k, mins: 0, billable: 0 };
      cur.mins += e.durationMinutes;
      if (e.billable) cur.billable += e.durationMinutes;
      m.set(k, cur);
    }
    return Array.from(m.values()).sort((a, b) => b.mins - a.mins);
  }, [entries]);

  const categoryBreakdown = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) {
      const k = e.workCategory ?? 'Development';
      m.set(k, (m.get(k) ?? 0) + e.durationMinutes);
    }
    return Array.from(m.entries())
      .map(([name, mins]) => ({ name, mins, meta: ACTIVITY_META.get(name) ?? FALLBACK_ACT }))
      .sort((a, b) => b.mins - a.mins);
  }, [entries]);

  const filteredLog = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return entries.filter((e) => {
      const st = e.status ?? (e.endedAt ? 'SAVED' : 'RUNNING');
      if (logStatus !== 'ALL' && st !== logStatus) return false;
      if (!q) return true;
      return `${e.userName} ${e.projectName} ${e.taskTitle} ${e.workCategory ?? ''} ${e.note}`
        .toLowerCase()
        .includes(q);
    });
  }, [entries, logSearch, logStatus]);

  const savedEntries = entries.filter(
    (e) => e.endedAt && (e.status === 'SAVED' || e.status === 'REJECTED' || e.status === 'REVISION_REQUIRED' || !e.status),
  );

  // Actions
  async function handleStart(overrideCategory?: string) {
    setError(null);
    setBusy(true);
    setGpsStatus('locking');
    try {
      const cat = overrideCategory ?? workCategory;
      const gps = await captureBrowserGps();
      setGpsStatus(gps ? 'locked' : 'unavailable');
      await post('/time-entries/start', {
        projectId,
        taskId: taskId || undefined,
        workCategory: cat,
        note: note.trim() || `${cat} session`,
        billable,
        ...(gps
          ? {
              latitude: gps.latitude,
              longitude: gps.longitude,
              locationLabel: `${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)}`,
            }
          : {}),
      });
      setNote('');
      toast.success(`Clocked in · ${cat}${gps ? ' (GPS Verified)' : ''}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePause() {
    setError(null);
    setBusy(true);
    try {
      await post('/time-entries/pause');
      toast.success('Break / Pause started');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not pause timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResume() {
    setError(null);
    setBusy(true);
    try {
      await post('/time-entries/resume');
      toast.success('Timer resumed');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not resume timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickSwitch(nextCategory: string) {
    if (!activeTimer) {
      setWorkCategory(nextCategory);
      return;
    }
    if (activeTimer.workCategory === nextCategory) return;
    setError(null);
    setBusy(true);
    try {
      await post('/time-entries/switch', {
        projectId: activeTimer.projectId ?? projectId,
        taskId: activeTimer.taskId ?? undefined,
        workCategory: nextCategory,
        note: `Switched to ${nextCategory}`,
        billable: activeTimer.billable,
      });
      setWorkCategory(nextCategory);
      toast.success(`Switched activity to ${nextCategory}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not switch activity.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await post('/time-entries/switch', {
        projectId,
        taskId: taskId || undefined,
        workCategory,
        note: note.trim() || `${workCategory} session`,
        billable,
      });
      setSwitchOpen(false);
      setNote('');
      toast.success(`Switched to ${workCategory}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not switch task.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStop() {
    setError(null);
    setBusy(true);
    try {
      await post('/time-entries/stop');
      toast.success('Time entry stopped & saved');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not stop timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitEntry(id: string) {
    setError(null);
    try {
      await post(`/time-entries/${id}/submit`);
      toast.success('Submitted for approval');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit entry.');
    }
  }

  async function handleSubmitAllSaved() {
    setError(null);
    setSubmittingWeek(true);
    try {
      const weekLabel = `${weekDays[0].iso} → ${weekDays[6].iso}`;
      const res = await post<{ submittedEntries: number; totalHours: number }>(
        '/workforce/timesheets/submit',
        { weekLabel },
      );
      toast.success(`Timesheet submitted (${res.submittedEntries} entries · ${res.totalHours}h)`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit weekly timesheet.');
    } finally {
      setSubmittingWeek(false);
    }
  }

  async function handleManual(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post('/time-entries/manual', {
        projectId,
        taskId: taskId || undefined,
        workCategory,
        durationMinutes: Number(manualMinutes),
        note: manualNote.trim(),
        billable,
      });
      setManualOpen(false);
      setManualNote('');
      toast.success(`Logged ${formatMins(Number(manualMinutes))} manually`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not log manual time.');
    }
  }

  function exportCsv() {
    const header = ['Date', 'Person', 'Project', 'Task', 'Activity', 'Source', 'Status', 'Billable', 'Minutes', 'Note'];
    const rows = entries.map((e) => [
      dayIsoColombo(new Date(e.startedAt)),
      e.userName,
      e.projectName,
      e.taskTitle,
      e.workCategory ?? 'Development',
      e.source,
      e.status ?? (e.endedAt ? 'SAVED' : 'RUNNING'),
      e.billable ? 'Yes' : 'No',
      String(e.durationMinutes),
      `"${(e.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yakunex-jibble-timesheet-${dayIsoColombo()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeMeta = ACTIVITY_META.get(activeTimer?.workCategory ?? workCategory) ?? FALLBACK_ACT;

  return (
    <div className="space-y-5">
      {/* ─── Jibble Header Bar ──────────────────────────────────────────── */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">
              <Zap className="h-3 w-3" /> Jibble-Grade Tracker
            </span>
            <Link
              href="/attendance"
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface/80 px-2.5 py-0.5 text-[11px] font-medium text-muted transition hover:border-gold/40 hover:text-ink"
            >
              <MapPin className="h-3 w-3 text-gold-strong dark:text-gold" /> GPS Map &amp; Kiosk
            </Link>
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Time Tracker &amp; Timesheets
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Time
          </Button>
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={entries.length === 0}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={entries.length === 0}
            onClick={() =>
              exportBrandedPdf({
                title: 'Yakunex Timesheet & Activity Report',
                subtitle: 'Jibble-style daily timeline, project hours, OT & approval status',
                generatedByEmail: user?.email,
                generatedByName: user?.fullName,
                kpis: [
                  { label: 'Today', value: formatMins(liveTodayMinutes) },
                  { label: 'This Week', value: formatMins(summary.weekMinutes) },
                  { label: 'Billable', value: `${billablePct}%` },
                  { label: 'Approved', value: formatMins(summary.approvedMinutes) },
                ],
                columns: ['Date', 'Person', 'Project', 'Task', 'Activity', 'Status', 'Billable', 'Duration'],
                rows: entries.map((e) => [
                  dayIsoColombo(new Date(e.startedAt)),
                  e.userName,
                  e.projectName,
                  e.taskTitle,
                  e.workCategory ?? 'Development',
                  e.status ?? (e.endedAt ? 'SAVED' : 'RUNNING'),
                  e.billable ? 'Yes' : 'No',
                  formatMins(e.durationMinutes),
                ]),
              })
            }
          >
            <FileText className="h-3.5 w-3.5" /> PDF
          </Button>
          <Button
            size="sm"
            disabled={submittingWeek || savedEntries.length === 0}
            onClick={() => void handleSubmitAllSaved()}
          >
            <Send className="h-3.5 w-3.5" />
            {submittingWeek ? 'Submitting…' : `Submit Week (${savedEntries.length})`}
          </Button>
        </div>
      </header>

      {/* ─── Jibble Hero Time Clock Deck ────────────────────────────────── */}
      <section className="studio-bento relative overflow-hidden rounded-[26px] p-5 sm:p-6">
        <div
          className={cn(
            'pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full blur-3xl transition-colors duration-500',
            !activeTimer
              ? 'bg-emerald-500/12'
              : isPaused
                ? 'bg-amber-500/18'
                : 'bg-emerald-500/20',
          )}
        />

        <div className="relative z-10 grid gap-6 lg:grid-cols-[1.25fr_auto] lg:items-center">
          {/* Left: Status, Project/Task/Note & Quick Activity Chips */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider',
                  !activeTimer
                    ? 'border-line bg-canvas/80 text-muted'
                    : isPaused
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    !activeTimer ? 'bg-muted' : isPaused ? 'bg-amber-500' : 'animate-pulse bg-emerald-500',
                  )}
                />
                {!activeTimer ? 'Ready to Clock In' : isPaused ? 'On Break / Paused' : 'Clocked In · Tracking'}
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-line/80 bg-surface/70 px-2.5 py-1 text-[11px] font-medium text-muted">
                <MapPin className="h-3 w-3 text-gold-strong dark:text-gold" />
                {gpsStatus === 'locked'
                  ? 'GPS Verified'
                  : gpsStatus === 'locking'
                    ? 'Checking GPS…'
                    : gpsStatus === 'unavailable'
                      ? 'Web / No GPS'
                      : 'Auto GPS Check'}
              </span>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line/80 bg-surface/70 px-2.5 py-1 text-[11px] font-medium text-ink">
                <input
                  type="checkbox"
                  checked={billable}
                  onChange={(e) => setBillable(e.target.checked)}
                  className="accent-[#E5A736]"
                />
                Billable
              </label>
            </div>

            {activeTimer ? (
              <div className="rounded-2xl border border-line/70 bg-canvas/60 p-3.5 dark:border-white/10 dark:bg-black/25">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn('h-2.5 w-2.5 rounded-full', activeMeta.dot)} />
                  <p className="font-display text-base font-bold text-ink">
                    {activeTimer.projectName}
                    {activeTimer.taskTitle ? ` · ${activeTimer.taskTitle}` : ''}
                  </p>
                  <Badge tone="gold">{activeTimer.workCategory ?? 'Development'}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Started {clockColombo(activeTimer.startedAt)} · {activeTimer.note || 'Active session'}
                </p>
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-3">
                <Select
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                    setTaskId('');
                  }}
                >
                  <option value="">General Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} · ` : ''}
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                  <option value="">General Task</option>
                  {filteredTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="Add note (optional)…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            )}

            {/* Jibble Quick Activity Switcher Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                Activity:
              </span>
              {ACTIVITIES.map((act) => {
                const selected = (activeTimer?.workCategory ?? workCategory) === act.name;
                return (
                  <button
                    key={act.name}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleQuickSwitch(act.name)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                      selected
                        ? act.color + ' shadow-2xs ring-1 ring-current/25'
                        : 'border-line/70 bg-surface/60 text-muted hover:border-gold/40 hover:text-ink dark:border-white/10 dark:bg-white/[0.04]',
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', act.dot)} />
                    <span>{act.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Jibble Signature Big Live Clock & Action Buttons */}
          <div className="flex flex-col items-center gap-3.5 rounded-3xl border border-line/70 bg-canvas/70 px-6 py-5 dark:border-white/10 dark:bg-black/30 lg:min-w-[300px]">
            <div className="text-center">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
                {new Date().toLocaleDateString('en-LK', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  timeZone: TZ,
                })}
              </p>
              <p className="mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums text-ink">
                {elapsed}
              </p>
            </div>

            {!activeTimer ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStart()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 px-8 text-sm font-bold text-white shadow-[0_10px_26px_-8px_rgba(16,185,129,0.7)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{busy ? 'Starting…' : 'Start Timer'}</span>
              </button>
            ) : (
              <div className="flex w-full items-center gap-2">
                {isPaused ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResume()}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(16,185,129,0.65)] transition hover:brightness-105 active:scale-95"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePause()}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-amber-400 to-amber-500 px-4 text-xs font-bold text-[#14110A] shadow-[0_8px_20px_-6px_rgba(245,158,11,0.6)] transition hover:brightness-105 active:scale-95"
                  >
                    <Coffee className="h-3.5 w-3.5" /> Break
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSwitchOpen(true)}
                  title="Switch Project or Task"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-gold/40 dark:border-white/10 dark:bg-white/[0.06]"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStop()}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-rose-500 to-rose-600 px-4 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(244,63,94,0.65)] transition hover:brightness-105 active:scale-95"
                >
                  <Square className="h-3.5 w-3.5 fill-current" /> Stop
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Daily Regular vs Overtime Progress Track */}
        <div className="mt-5 border-t border-line/70 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-ink">
                Today: <span className="font-mono text-gold-strong dark:text-gold">{formatMins(liveTodayMinutes)}</span>
              </span>
              <span className="text-muted">
                Regular: <span className="font-mono font-medium text-ink">{formatMins(regularToday)}</span> / 8h
              </span>
              {overtimeToday > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                  +{formatMins(overtimeToday)} OT
                </span>
              )}
            </div>
            <span className="font-mono font-bold text-ink">{targetPct}%</span>
          </div>
          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-ink/[0.07] dark:bg-white/[0.09]">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.round((regularToday / 480) * 100))}%` }}
            />
            {overtimeToday > 0 && (
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500"
                style={{ width: `${Math.min(100, Math.round((overtimeToday / 240) * 100))}%` }}
              />
            )}
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            {error}
          </p>
        )}
      </section>

      {/* ─── Jibble Live KPI Strip + Who's In ───────────────────────────── */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="studio-bento rounded-[20px] p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>Today Worked</span>
            <Timer className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{formatMins(liveTodayMinutes)}</p>
          <p className="mt-1 text-xs text-muted">{formatDecHours(liveTodayMinutes)} · Target 8.00h</p>
        </div>

        <div className="studio-bento rounded-[20px] p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>This Week</span>
            <CalendarDays className="h-4 w-4 text-gold-strong dark:text-gold" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{formatMins(summary.weekMinutes)}</p>
          <p className="mt-1 text-xs text-muted">{formatDecHours(summary.weekMinutes)} / 40.00h standard</p>
        </div>

        <div className="studio-bento rounded-[20px] p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>Billable Ratio</span>
            <Briefcase className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{billablePct}%</p>
          <p className="mt-1 text-xs text-muted">{formatMins(billableMinutes)} of {formatMins(totalMinutes)}</p>
        </div>

        <div className="studio-bento rounded-[20px] p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>Approved Hours</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{formatMins(summary.approvedMinutes)}</p>
          <p className="mt-1 text-xs text-muted">{savedEntries.length} pending submit</p>
        </div>
      </div>

      {/* Live Team Presence Pill Strip ("Who's Working" — Jibble signature) */}
      {liveTeam.length > 0 && (
        <div className="studio-bento flex flex-wrap items-center gap-2.5 rounded-[20px] px-4 py-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
            <Users className="h-3.5 w-3.5 text-emerald-500" />
            Who&apos;s In ({liveTeam.length})
          </span>
          <div className="flex flex-wrap gap-2">
            {liveTeam.slice(0, 12).map((m) => (
              <div
                key={m.userId}
                className="inline-flex items-center gap-2 rounded-full border border-line/70 bg-canvas/70 py-1 pl-1 pr-3 text-xs dark:border-white/10 dark:bg-white/[0.04]"
              >
                <div className="relative">
                  <Avatar name={m.userName} size="sm" />
                  <span
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface',
                      m.onBreak ? 'bg-amber-500' : 'bg-emerald-500',
                    )}
                  />
                </div>
                <span className="max-w-[120px] truncate font-semibold text-ink">{m.userName}</span>
                <span className="text-[10px] text-muted">{m.onBreak ? 'Break' : m.projectName || m.workMode}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── Jibble View Switcher Tabs ──────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented" role="tablist" aria-label="Timesheet view">
          {(
            [
              { id: 'timeline', label: 'Daily Timeline', icon: Activity },
              { id: 'weekly', label: 'Weekly Timesheet', icon: CalendarDays },
              { id: 'analytics', label: 'Projects & Activities', icon: BarChart3 },
              { id: 'log', label: `Entry Log (${entries.length})`, icon: Layers },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-checked={view === t.id}
                onClick={() => setView(t.id)}
                className="inline-flex items-center gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {view === 'timeline' && (
          <div className="flex flex-wrap items-center gap-1">
            {weekDays.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDay(d.iso)}
                className={cn(
                  'flex flex-col items-center rounded-xl border px-2.5 py-1 text-[10.5px] font-semibold transition',
                  selectedDay === d.iso
                    ? 'border-gold/50 bg-gold/15 text-gold-strong dark:text-gold'
                    : d.isToday
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-line/70 bg-surface/60 text-muted hover:text-ink',
                )}
              >
                <span>{d.short}</span>
                <span className="font-mono text-xs">{d.day}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── VIEW 1: JIBBLE DAILY TIMELINE & PUNCH STREAM ────────────────── */}
      {view === 'timeline' && (
        <Card>
          <CardHeader
            title={`Daily Timeline · ${selectedDay}`}
            description="Visual 06:00 – 22:00 work blocks, breaks & punch audit trail."
            badge={<Badge tone="gold">{formatMins(dayMinutesTotal)}</Badge>}
            action={
              <Button size="sm" variant="secondary" onClick={() => setManualOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Log Gap
              </Button>
            }
          />
          <div className="space-y-5 px-5 pb-6 sm:px-6">
            {/* Iconic Jibble Horizontal Timeline Bar */}
            <div className="space-y-2 rounded-2xl border border-line/70 bg-canvas/60 p-4 dark:border-white/10 dark:bg-black/25">
              <div className="flex justify-between font-mono text-[10px] text-muted">
                <span>06:00</span>
                <span>09:00</span>
                <span>12:00</span>
                <span>15:00</span>
                <span>18:00</span>
                <span>22:00</span>
              </div>
              <div className="relative h-8 w-full overflow-hidden rounded-xl bg-ink/[0.06] dark:bg-white/[0.06]">
                {timelineSegments.map(({ entry, leftPct, widthPct, meta, dur }) => (
                  <div
                    key={entry.id}
                    title={`${entry.projectName} · ${entry.workCategory ?? 'Development'} (${formatMins(dur)})`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={cn(
                      'absolute inset-y-1 rounded-lg bg-gradient-to-r shadow-sm transition-transform hover:scale-y-110',
                      meta.bar,
                      !entry.endedAt && 'animate-pulse',
                    )}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                {ACTIVITIES.slice(0, 6).map((act) => (
                  <span key={act.name} className="inline-flex items-center gap-1.5 text-[10.5px] text-muted">
                    <span className={cn('h-2 w-2 rounded-full', act.dot)} />
                    {act.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Chronological Punch List */}
            {loading ? (
              <Skeleton className="h-28 rounded-2xl" />
            ) : dayEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
                No time entries recorded for <strong className="text-ink">{selectedDay}</strong>. Start the timer above or add a manual entry.
              </div>
            ) : (
              <div className="space-y-2.5">
                {dayEntries.map((entry) => {
                  const meta = ACTIVITY_META.get(entry.workCategory ?? 'Development') ?? FALLBACK_ACT;
                  const st = entry.status ?? (entry.endedAt ? 'SAVED' : 'RUNNING');
                  const canSubmit =
                    Boolean(entry.endedAt) &&
                    (st === 'SAVED' || st === 'REJECTED' || st === 'REVISION_REQUIRED');
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-surface/80 p-3.5 transition hover:border-gold/35 dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', meta.color)}>
                          <Clock className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-semibold text-ink">
                              {entry.projectName}
                              {entry.taskTitle ? ` · ${entry.taskTitle}` : ''}
                            </p>
                            <Badge tone={statusTone(st)}>{st}</Badge>
                            {entry.billable && <Badge tone="success">Billable</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            <span className="font-mono">{clockColombo(entry.startedAt)}</span>
                            {' → '}
                            <span className="font-mono">
                              {entry.endedAt ? clockColombo(entry.endedAt) : 'Active now'}
                            </span>
                            {' · '}
                            {entry.note || entry.workCategory || 'Work session'}
                            {entry.locationLabel ? ` · 📍 ${entry.locationLabel}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-ink">
                          {entry.endedAt ? formatMins(entry.durationMinutes) : elapsed}
                        </span>
                        {canSubmit && (
                          <Button size="sm" variant="secondary" onClick={() => void handleSubmitEntry(entry.id)}>
                            <Send className="h-3 w-3" /> Submit
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ─── VIEW 2: WEEKLY TIMESHEET MATRIX (Mon – Sun) ─────────────────── */}
      {view === 'weekly' && (
        <Card>
          <CardHeader
            title="Weekly Timesheet Matrix (Mon – Sun)"
            description="Jibble-style daily breakdown by Project & Task with automatic Overtime (>8h/day)."
            action={
              savedEntries.length > 0 ? (
                <Button size="sm" disabled={submittingWeek} onClick={() => void handleSubmitAllSaved()}>
                  <Send className="h-3.5 w-3.5" /> Submit {savedEntries.length} Drafts
                </Button>
              ) : undefined
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-canvas/60 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3">Project / Task</th>
                  {weekDays.map((d) => (
                    <th key={d.iso} className={cn('px-3 py-3 text-center', d.isToday && 'text-gold-strong dark:text-gold')}>
                      {d.short} {d.day}
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {weeklyRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-xs text-muted">
                      No hours logged this week yet.
                    </td>
                  </tr>
                ) : (
                  weeklyRows.map((row) => (
                    <tr key={`${row.label}-${row.sub}`} className="hover:bg-canvas/40">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-ink">{row.label}</p>
                        <p className="text-xs text-muted">{row.sub}</p>
                      </td>
                      {weekDays.map((d) => {
                        const mins = row.days[d.iso] ?? 0;
                        return (
                          <td key={d.iso} className="px-3 py-3.5 text-center font-mono text-xs">
                            {mins > 0 ? (
                              <span className="rounded-lg bg-gold/15 px-2 py-0.5 font-semibold text-gold-strong dark:text-gold">
                                {formatMins(mins)}
                              </span>
                            ) : (
                              <span className="text-muted/40">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-bold text-ink">
                        {formatMins(row.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {weeklyRows.length > 0 && (
                <tfoot className="border-t-2 border-line bg-canvas/50 text-xs font-semibold">
                  <tr>
                    <td className="px-5 py-3 text-muted">Daily Total (OT &gt; 8h)</td>
                    {weekDays.map((d) => {
                      const daySum = weeklyRows.reduce((s, r) => s + (r.days[d.iso] ?? 0), 0);
                      const ot = Math.max(0, daySum - 480);
                      return (
                        <td key={d.iso} className="px-3 py-3 text-center font-mono">
                          <span className="text-ink">{daySum > 0 ? formatMins(daySum) : '—'}</span>
                          {ot > 0 && <span className="block text-[10px] text-warning">+{formatMins(ot)} OT</span>}
                        </td>
                      );
                    })}
                    <td className="px-5 py-3 text-right font-mono text-gold-strong dark:text-gold">
                      {formatMins(weeklyRows.reduce((s, r) => s + r.total, 0))}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}

      {/* ─── VIEW 3: PROJECT & ACTIVITY ANALYTICS ───────────────────────── */}
      {view === 'analytics' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Hours by Project" description="Billable vs internal distribution across projects." />
            <div className="space-y-3.5 px-5 pb-6 sm:px-6">
              {projectBreakdown.length === 0 ? (
                <p className="text-xs text-muted">No project time recorded yet.</p>
              ) : (
                projectBreakdown.map((p) => {
                  const pct = totalMinutes > 0 ? Math.round((p.mins / totalMinutes) * 100) : 0;
                  return (
                    <div key={p.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">{p.name}</span>
                        <span className="font-mono text-muted">
                          <strong className="text-ink">{formatMins(p.mins)}</strong> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink/[0.06] dark:bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#E5A736] to-[#F6CB6E]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Hours by Activity" description="Category breakdown (Development, QA, Design, Meetings…)." />
            <div className="space-y-3.5 px-5 pb-6 sm:px-6">
              {categoryBreakdown.length === 0 ? (
                <p className="text-xs text-muted">No activity data recorded yet.</p>
              ) : (
                categoryBreakdown.map((c) => {
                  const pct = totalMinutes > 0 ? Math.round((c.mins / totalMinutes) * 100) : 0;
                  return (
                    <div key={c.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          <span className={cn('h-2 w-2 rounded-full', c.meta.dot)} />
                          {c.name}
                        </span>
                        <span className="font-mono text-muted">
                          <strong className="text-ink">{formatMins(c.mins)}</strong> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink/[0.06] dark:bg-white/[0.08]">
                        <div
                          className={cn('h-full rounded-full bg-gradient-to-r', c.meta.bar)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ─── VIEW 4: FULL FILTERABLE ENTRY LOG ──────────────────────────── */}
      {view === 'log' && (
        <Card>
          <CardHeader
            title="Full Time Entry Audit Log"
            description="Search, filter & submit saved entries for manager approval."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search entries…"
                    className="h-8 rounded-full border border-line bg-surface pl-8 pr-3 text-xs text-ink outline-none focus:border-gold"
                  />
                </div>
                <select
                  value={logStatus}
                  onChange={(e) => setLogStatus(e.target.value as typeof logStatus)}
                  className="h-8 rounded-full border border-line bg-surface px-3 text-xs text-ink outline-none focus:border-gold"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="RUNNING">Running</option>
                  <option value="SAVED">Saved</option>
                  <option value="SUBMITTED">Submitted</option>
                  <option value="APPROVED">Approved</option>
                </select>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-canvas/60 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3">Date &amp; Person</th>
                  <th className="px-5 py-3">Project, Task &amp; Note</th>
                  <th className="px-5 py-3">Activity</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Billable</th>
                  <th className="px-5 py-3 text-right">Duration</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredLog.map((entry) => {
                  const st = entry.status ?? (entry.endedAt ? 'SAVED' : 'RUNNING');
                  const canSubmit = Boolean(entry.endedAt) && (st === 'SAVED' || st === 'REJECTED' || st === 'REVISION_REQUIRED');
                  return (
                    <tr key={entry.id} className="hover:bg-canvas/40">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-ink">{entry.userName}</p>
                        <p className="font-mono text-[11px] text-muted">{dayIsoColombo(new Date(entry.startedAt))}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-ink">
                          {entry.projectName}
                          {entry.taskTitle ? ` · ${entry.taskTitle}` : ''}
                        </p>
                        <p className="text-xs text-muted">{entry.note}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tone="neutral">{entry.workCategory ?? 'Development'}</Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tone={statusTone(st)}>{st}</Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tone={entry.billable ? 'success' : 'neutral'}>
                          {entry.billable ? 'Billable' : 'Internal'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">
                        {entry.endedAt ? formatMins(entry.durationMinutes) : st === 'PAUSED' ? 'Paused' : elapsed}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canSubmit ? (
                          <Button size="sm" variant="secondary" onClick={() => void handleSubmitEntry(entry.id)}>
                            <Send className="h-3.5 w-3.5" /> Submit
                          </Button>
                        ) : st === 'APPROVED' ? (
                          <span className="text-xs font-semibold text-success">Locked</span>
                        ) : (
                          <span className="text-xs text-muted">{entry.source}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ─── Switch Project / Activity Modal ────────────────────────────── */}
      <Modal open={switchOpen} title="Switch Active Project / Activity" onClose={() => setSwitchOpen(false)}>
        <form onSubmit={handleSwitchSubmit} className="space-y-4">
          <Field label="Next Project" htmlFor="jb-sw-prj">
            <Select
              id="jb-sw-prj"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setTaskId('');
              }}
            >
              <option value="">General Project Work</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} · ` : ''}
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Next Task" htmlFor="jb-sw-tsk">
            <Select id="jb-sw-tsk" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">General Task</option>
              {filteredTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Activity" htmlFor="jb-sw-cat">
            <Select id="jb-sw-cat" value={workCategory} onChange={(e) => setWorkCategory(e.target.value)}>
              {ACTIVITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note" htmlFor="jb-sw-note">
            <Input
              id="jb-sw-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What are you switching to?"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setSwitchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Stop Current &amp; Start Next</Button>
          </div>
        </form>
      </Modal>

      {/* ─── Manual Time Entry Modal (with Jibble quick duration chips) ─── */}
      <Modal open={manualOpen} title="Add Manual Time Entry" onClose={() => setManualOpen(false)}>
        <form onSubmit={handleManual} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DURATIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setManualMinutes(String(m))}
                className={cn(
                  'rounded-full border px-3 py-1 font-mono text-xs font-semibold transition',
                  Number(manualMinutes) === m
                    ? 'border-gold bg-gold/20 text-gold-strong dark:text-gold'
                    : 'border-line bg-surface text-muted hover:text-ink',
                )}
              >
                {formatMins(m)}
              </button>
            ))}
          </div>
          <Field label="Project" htmlFor="jb-mn-prj">
            <Select
              id="jb-mn-prj"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setTaskId('');
              }}
            >
              <option value="">General Project Work</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} · ` : ''}
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Task" htmlFor="jb-mn-tsk">
            <Select id="jb-mn-tsk" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">General Task</option>
              {filteredTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Activity" htmlFor="jb-mn-cat">
            <Select id="jb-mn-cat" value={workCategory} onChange={(e) => setWorkCategory(e.target.value)}>
              {ACTIVITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Duration (minutes)" htmlFor="jb-mn-min">
            <Input
              id="jb-mn-min"
              type="number"
              min={1}
              max={720}
              required
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
            />
          </Field>
          <Field label="Work description / reason" htmlFor="jb-mn-note">
            <Input
              id="jb-mn-note"
              required
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="What was completed during this block?"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={billable}
              onChange={(e) => setBillable(e.target.checked)}
              className="accent-[#E5A736]"
            />
            Billable hours
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
