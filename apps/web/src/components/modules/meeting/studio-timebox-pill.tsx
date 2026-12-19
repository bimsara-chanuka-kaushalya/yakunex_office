'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { playAlertChime } from '@/lib/alerts';
import { cn } from '@/lib/cn';

const TIMEBOX_PRESETS = [
  { label: '5m', sec: 5 * 60 },
  { label: '10m', sec: 10 * 60 },
  { label: '15m', sec: 15 * 60 },
  { label: '30m', sec: 30 * 60 },
] as const;

export interface TimeboxSyncState {
  totalSec: number;
  endsAt: number | null;
  remainingSec: number;
  running: boolean;
}

/**
 * Floating Top HUD Timebox / Talk-Timer capsule for crisp standups & executive reviews.
 * Anchored to wall-clock `endsAt` so background tab throttling never drifts the timer.
 * Syncs across participants via LiveKit DataChannel with zero Supabase DB overhead.
 */
export function StudioTimeboxPill({
  externalState,
  onSync,
}: {
  externalState?: TimeboxSyncState | null;
  onSync?: (state: TimeboxSyncState) => void;
}) {
  const [open, setOpen] = useState(false);
  const [totalSec, setTotalSec] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [running, setRunning] = useState(false);
  const endsAtRef = useRef<number | null>(null);

  // Sync incoming remote timer state
  useEffect(() => {
    if (!externalState) return;
    setTotalSec(externalState.totalSec);
    setRunning(externalState.running);
    if (externalState.running && externalState.endsAt) {
      endsAtRef.current = externalState.endsAt;
      setRemaining(Math.max(0, Math.round((externalState.endsAt - Date.now()) / 1000)));
    } else {
      endsAtRef.current = null;
      setRemaining(Math.max(0, externalState.remainingSec));
    }
  }, [externalState]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const target = endsAtRef.current;
      if (target) {
        const next = Math.max(0, Math.ceil((target - Date.now()) / 1000));
        if (next <= 0) {
          endsAtRef.current = null;
          setRemaining(0);
          setRunning(false);
          playAlertChime();
        } else {
          setRemaining(next);
        }
      } else {
        setRemaining((prev) => {
          if (prev <= 1) {
            setRunning(false);
            playAlertChime();
            return 0;
          }
          return prev - 1;
        });
      }
    };
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [running]);

  const startPreset = (sec: number) => {
    const endsAt = Date.now() + sec * 1000;
    endsAtRef.current = endsAt;
    setTotalSec(sec);
    setRemaining(sec);
    setRunning(true);
    setOpen(false);
    onSync?.({
      totalSec: sec,
      remainingSec: sec,
      endsAt,
      running: true,
    });
  };

  const toggleRun = () => {
    const next = !running;
    const endsAt = next ? Date.now() + remaining * 1000 : null;
    endsAtRef.current = endsAt;
    setRunning(next);
    onSync?.({
      totalSec,
      remainingSec: remaining,
      endsAt,
      running: next,
    });
  };

  const clearTimer = () => {
    endsAtRef.current = null;
    setRunning(false);
    setTotalSec(0);
    setRemaining(0);
    onSync?.({ totalSec: 0, remainingSec: 0, endsAt: null, running: false });
  };

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  const urgent = running && remaining > 0 && remaining <= 60;
  const warning = running && remaining > 60 && remaining <= 120;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Synced Meeting Timebox Timer"
        className={cn(
          'inline-flex h-7.5 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition',
          urgent
            ? 'liquid-orb-ruby animate-pulse'
            : warning
              ? 'liquid-orb-gold'
              : totalSec > 0 && remaining > 0
                ? 'liquid-orb border border-[#F5D06F]/45 text-[#F5D06F]'
                : 'liquid-orb text-white/85',
        )}
      >
        <Timer className="h-3.5 w-3.5" />
        <span className="font-mono tabular-nums">
          {totalSec > 0 ? `${mins}:${secs}` : 'Timebox'}
        </span>
      </button>

      {open && (
        <div className="liquid-glass-popover absolute right-0 top-10 z-50 w-56 rounded-[22px] p-3 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5D06F]">
              Synced Timebox
            </span>
            {totalSec > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleRun}
                  className="liquid-orb rounded-full p-1 text-white/85 hover:text-white"
                  title={running ? 'Pause' : 'Resume'}
                >
                  {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={clearTimer}
                  className="liquid-orb rounded-full p-1 text-white/75 hover:text-white"
                  title="Clear timer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {TIMEBOX_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => startPreset(p.sec)}
                className="liquid-orb rounded-xl py-1.5 text-xs font-semibold text-white/90 hover:border-[#F5D06F]/50 hover:text-[#F5D06F]"
              >
                {p.label} Sprint
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
