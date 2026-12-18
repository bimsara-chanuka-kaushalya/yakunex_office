'use client';

import { useEffect, useState } from 'react';
import { Flame, Pause, Play, RotateCcw } from 'lucide-react';
import { playAlertChime } from '@/lib/alerts';
import { cn } from '@/lib/cn';

const PRESETS = [
  { id: 'focus', label: '25m Focus', seconds: 25 * 60 },
  { id: 'deep', label: '50m Deep', seconds: 50 * 60 },
  { id: 'break', label: '5m Break', seconds: 5 * 60 },
] as const;

export function FocusStudioWidget() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [remaining, setRemaining] = useState<number>(PRESETS[0].seconds);
  const [running, setRunning] = useState(false);

  const total = PRESETS[presetIdx].seconds;
  const pct = Math.max(0, Math.min(100, Math.round(((total - remaining) / total) * 100)));

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playAlertChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');

  return (
    <div className="studio-bento flex h-full flex-col justify-between rounded-[22px] p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-gold/30 bg-gold/15 text-gold-strong dark:text-gold">
            <Flame className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="font-display text-sm font-bold text-ink">Focus Studio</p>
            <p className="text-[10.5px] text-muted">Pomodoro Sprint Timer</p>
          </div>
        </div>
        <span className="rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 font-mono text-[10px] font-bold text-gold-strong dark:text-gold">
          {pct}%
        </span>
      </div>

      {/* Mode Pills */}
      <div className="mt-3 flex gap-1 rounded-full bg-ink/[0.05] p-1 dark:bg-white/[0.06]">
        {PRESETS.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setPresetIdx(idx);
              setRemaining(p.seconds);
              setRunning(false);
            }}
            className={cn(
              'flex-1 rounded-full py-1 text-[10.5px] font-semibold transition',
              presetIdx === idx
                ? 'bg-surface text-ink shadow-2xs dark:bg-raised dark:text-gold'
                : 'text-muted hover:text-ink',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Countdown & Controls */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="font-mono text-3xl font-bold tracking-tight tabular-nums text-ink">
          {mins}:{secs}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (remaining === 0) setRemaining(total);
              setRunning((r) => !r);
            }}
            className="flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#F5C663] to-[#C8881A] px-4 text-xs font-bold text-[#14110A] shadow-[0_6px_16px_-4px_rgba(229,167,54,0.55)] transition hover:brightness-105 active:scale-95"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemaining(total);
            }}
            title="Reset timer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface/80 text-muted transition hover:border-gold/40 hover:text-ink dark:border-white/10 dark:bg-white/[0.06]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07] dark:bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#E5A736] to-[#F6CB6E] transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
