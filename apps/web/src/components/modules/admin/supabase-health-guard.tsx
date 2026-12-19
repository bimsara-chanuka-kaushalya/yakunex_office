'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Database, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { liveGet, post } from '@/lib/api';

interface SupabaseHealthData {
  status: 'HEALTHY' | 'WATCH' | 'ACTION_NEEDED';
  snapshotKb: number;
  breakdownKb: Record<string, number>;
  staleSignalRows: number;
  blobRows: number;
  auditLogRows: number;
  totalMeetings: number;
  totalMessages: number;
  totalNotifications: number;
  recommendations: string[];
  checkedAt: string;
}

interface CleanupResult {
  ok: boolean;
  deletedSignals: number;
  deletedOldAuditLogs: number;
  beforeKb: number;
  afterKb: number;
  savedKb: number;
}

export function SupabaseHealthGuard() {
  const toast = useToast();
  const [health, setHealth] = useState<SupabaseHealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setHealth(await liveGet<SupabaseHealthData>('/admin/supabase-health'));
    } catch {
      /* ignore if non-admin or offline */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runCleanup() {
    setCleaning(true);
    try {
      const res = await post<CleanupResult>('/admin/supabase-cleanup', {});
      toast.success(
        `Supabase optimized: freed ${res.savedKb} KB snapshot, removed ${res.deletedSignals} stale signals & ${res.deletedOldAuditLogs} old audit rows.`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cleanup failed.');
    } finally {
      setCleaning(false);
    }
  }

  const tone =
    health?.status === 'HEALTHY'
      ? 'success'
      : health?.status === 'WATCH'
        ? 'warning'
        : 'danger';

  const snapshotPct = health ? Math.min(100, Math.round((health.snapshotKb / 2048) * 100)) : 0;

  return (
    <Card>
      <CardHeader
        title="System Health & Supabase Live Usage Guard"
        description="Real-time PostgreSQL snapshot footprint, stale meeting signal detector, and 1-click Free-Tier optimizer."
        badge={
          health ? (
            <Badge tone={tone} dot>
              {health.status === 'HEALTHY'
                ? 'Free-Tier Optimal'
                : health.status === 'WATCH'
                  ? 'Monitor Usage'
                  : 'Cleanup Recommended'}
            </Badge>
          ) : (
            <Badge tone="gold">Super Admin</Badge>
          )
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Scan</span>
            </Button>
            <Button size="sm" onClick={() => void runCleanup()} disabled={cleaning || loading}>
              <Trash2 className="h-3.5 w-3.5" />
              <span>{cleaning ? 'Optimizing…' : '1-Click Optimize'}</span>
            </Button>
          </div>
        }
      />

      <div className="space-y-4 px-5 pb-6 sm:px-6">
        {!health ? (
          <p className="text-xs text-muted">Scanning Supabase workspace telemetry…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-line/70 bg-canvas/60 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                  <Database className="h-3.5 w-3.5 text-gold-strong dark:text-gold" />
                  <span>Snapshot</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">
                  {health.snapshotKb} <span className="text-xs font-medium text-muted">KB</span>
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07] dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#E5A736] to-[#F6CB6E]"
                    style={{ width: `${snapshotPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-line/70 bg-canvas/60 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                  <Activity className="h-3.5 w-3.5 text-amber-500" />
                  <span>Stale Signals</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">
                  {health.staleSignalRows}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  Expired <code className="rounded bg-ink/[0.06] px-1 font-mono text-[10px] dark:bg-white/10">msig:*</code> rows
                </p>
              </div>

              <div className="rounded-2xl border border-line/70 bg-canvas/60 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                  <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                  <span>Stored Blobs</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">
                  {health.blobRows}
                </p>
                <p className="mt-1 text-[11px] text-muted">Offloaded file rows</p>
              </div>

              <div className="rounded-2xl border border-line/70 bg-canvas/60 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Audit Logs</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">
                  {health.auditLogRows}
                </p>
                <p className="mt-1 text-[11px] text-muted">Tamper-evident chain</p>
              </div>
            </div>

            {/* Per-module snapshot footprint chips */}
            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(health.breakdownKb)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8)
                .map(([key, kb]) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/80 px-3 py-1 text-[11px] font-medium text-ink dark:border-white/10 dark:bg-white/[0.04]"
                  >
                    <span className="capitalize text-muted">{key}</span>
                    <span className="font-mono font-bold text-gold-strong dark:text-gold">{kb} KB</span>
                  </span>
                ))}
            </div>

            {/* Smart Recommendations */}
            <div className="space-y-1.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3.5">
              {health.recommendations.map((rec) => (
                <p key={rec} className="flex items-center gap-2 text-xs text-ink">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{rec}</span>
                </p>
              ))}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
