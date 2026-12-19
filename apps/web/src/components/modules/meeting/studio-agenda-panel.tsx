'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  ClipboardCopy,
  Download,
  FileDown,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { liveGet, post } from '@/lib/api';
import { cn } from '@/lib/cn';

export interface AgendaItem {
  id: string;
  text: string;
  done: boolean;
  pushedToTask?: boolean;
}

interface SimpleProject {
  id: string;
  code: string;
  name: string;
}

function readLocalAgenda(storageKey: string): AgendaItem[] | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AgendaItem[]) : null;
  } catch {
    return null;
  }
}

function writeLocalAgenda(storageKey: string, items: AgendaItem[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    /* ignore storage quota */
  }
}

/**
 * Executive Studio Brief, Interactive Agenda & Action-Item Checklist
 * with localStorage persistence, live DataChannel sync (zero DB overhead),
 * Project selector + 1-click "Create Task", and Markdown Brief export.
 */
export function StudioAgendaPanel({
  roomTitle,
  roomCode,
  participantNames,
  initialAgenda,
  externalItems,
  onSyncItems,
  notesDraft,
  setNotesDraft,
  savingNotes,
  isGuest,
  canHostControl,
  onSaveNotes,
  onExportPdf,
  onToast,
}: {
  roomTitle: string;
  roomCode: string;
  participantNames: string[];
  initialAgenda?: string;
  externalItems?: AgendaItem[] | null;
  onSyncItems?: (items: AgendaItem[]) => void;
  notesDraft: string;
  setNotesDraft: (val: string) => void;
  savingNotes: boolean;
  isGuest: boolean;
  canHostControl: boolean;
  onSaveNotes: () => Promise<void>;
  onExportPdf: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const storageKey = `yh-studio-agenda-${roomCode}`;
  const [items, setItems] = useState<AgendaItem[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = readLocalAgenda(storageKey);
      if (saved && saved.length > 0) return saved;
    }
    const seed = (initialAgenda ?? '')
      .split(/\r?\n|•|;/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2)
      .slice(0, 6);
    return seed.map((text, idx) => ({ id: `ag_${idx}`, text, done: false }));
  });
  const [draftItem, setDraftItem] = useState('');
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [projects, setProjects] = useState<SimpleProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  // Receive live agenda updates from peers over LiveKit DataChannel
  useEffect(() => {
    if (externalItems && Array.isArray(externalItems)) {
      setItems(externalItems);
      writeLocalAgenda(storageKey, externalItems);
    }
  }, [externalItems, storageKey]);

  // Lazily load project list once for optional "+ Task" project tagging
  useEffect(() => {
    if (isGuest) return;
    let active = true;
    liveGet<SimpleProject[]>('/projects')
      .then((list) => {
        if (active && Array.isArray(list)) {
          setProjects(list.map((p) => ({ id: p.id, code: p.code, name: p.name })));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isGuest]);

  const commitItems = (updater: (prev: AgendaItem[]) => AgendaItem[]) => {
    setItems((prev) => {
      const next = updater(prev);
      writeLocalAgenda(storageKey, next);
      onSyncItems?.(next);
      return next;
    });
  };

  const addItem = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draftItem.trim();
    if (!cleaned) return;
    commitItems((prev) => [...prev, { id: `ag_${Date.now()}`, text: cleaned, done: false }]);
    setDraftItem('');
  };

  const toggleItem = (id: string) => {
    commitItems((prev) => prev.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  };

  const removeItem = (id: string) => {
    commitItems((prev) => prev.filter((it) => it.id !== id));
  };

  const pushAsTask = async (item: AgendaItem) => {
    if (isGuest || pushingId) return;
    setPushingId(item.id);
    try {
      await post('/tasks', {
        title: `[${roomCode}] ${item.text}`,
        description: `Created live from Yakunex Spatial Studio meeting: ${roomTitle}`,
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        priority: 'MEDIUM',
        status: 'TODO',
      });
      commitItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, pushedToTask: true } : it)),
      );
      const projLabel = projects.find((p) => p.id === selectedProjectId)?.code;
      onToast(
        projLabel
          ? `Action item added to ${projLabel}: "${item.text}"`
          : `Action item added to Tasks: "${item.text}"`,
      );
    } catch {
      onToast('Could not create task — check task permissions.');
    } finally {
      setPushingId(null);
    }
  };

  const buildMarkdownBrief = () => {
    const lines = [
      `# ${roomTitle}`,
      `**Studio Code:** \`${roomCode}\`  |  **Date:** ${new Date().toLocaleString()}`,
      `**Attendees (${participantNames.length}):** ${participantNames.join(', ') || '—'}`,
      '',
      '## Agenda & Action Items',
      ...(items.length > 0
        ? items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}${i.pushedToTask ? ' *(Added to Tasks)*' : ''}`)
        : ['- No checklist items recorded.']),
      '',
      '## Executive Minutes',
      notesDraft.trim() || '_No written minutes._',
    ];
    return lines.join('\n');
  };

  const copyBrief = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownBrief());
      setCopiedBrief(true);
      onToast('Executive meeting brief copied to clipboard.');
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      onToast('Could not access clipboard.');
    }
  };

  const downloadBrief = () => {
    const blob = new Blob([buildMarkdownBrief()], { type: 'text/markdown' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = `${roomCode}-executive-brief.md`;
    a.click();
    URL.revokeObjectURL(u);
  };

  const doneCount = items.filter((i) => i.done).length;

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
      {/* Live Synced Agenda & Action Items */}
      <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#F5D06F]">
            <ListChecks className="h-3.5 w-3.5" /> Agenda &amp; Actions
          </span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/65">
            {doneCount}/{items.length} · Synced
          </span>
        </div>

        <form onSubmit={addItem} className="mb-2 flex gap-1.5">
          <input
            value={draftItem}
            onChange={(e) => setDraftItem(e.target.value)}
            placeholder="Add agenda or action item…"
            className="h-8 flex-1 rounded-full border border-white/15 bg-black/30 px-3 text-xs text-white placeholder:text-white/40 focus:border-[#F5D06F] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draftItem.trim()}
            className="liquid-orb-gold flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
            title="Add item"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>

        {!isGuest && projects.length > 0 && (
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            aria-label="Target project for + Task"
            className="mb-2 h-7 w-full rounded-full border border-white/12 bg-black/35 px-3 text-[10.5px] text-white/80 focus:border-[#F5D06F] focus:outline-none"
          >
            <option value="" className="bg-[#0B101B]">Target Project: General Work (GEN)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#0B101B]">
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        )}

        {items.length === 0 ? (
          <p className="py-2 text-center text-[11px] text-white/45">
            Capture live decisions or action items — synced live &amp; pushable to Tasks.
          </p>
        ) : (
          <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
            {items.map((item) => (
              <li
                key={item.id}
                className="group flex items-center gap-2 rounded-xl border border-white/8 bg-black/25 px-2.5 py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="shrink-0 text-[#F5D06F]"
                  aria-label="Toggle done"
                >
                  {item.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-white/45 hover:text-[#F5D06F]" />
                  )}
                </button>
                <span className={cn('flex-1 truncate', item.done ? 'text-white/45 line-through' : 'text-white/90')}>
                  {item.text}
                </span>
                {!isGuest && (
                  <button
                    type="button"
                    disabled={item.pushedToTask || pushingId === item.id}
                    onClick={() => void pushAsTask(item)}
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold transition',
                      item.pushedToTask
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-[#F5D06F]/15 text-[#F5D06F] hover:bg-[#F5D06F]/30',
                    )}
                    title="Create Yakunex Task"
                  >
                    {item.pushedToTask ? '✓ Task' : pushingId === item.id ? '…' : '+ Task'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="shrink-0 text-white/30 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Shared Executive Minutes */}
      <div className="flex flex-1 flex-col gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/60">
          <Sparkles className="h-3 w-3 text-[#F5D06F]" /> Shared Studio Minutes
        </span>
        <textarea
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder="Write executive decisions, owners, and follow-ups…"
          className="min-h-[120px] flex-1 resize-none rounded-2xl border border-white/15 bg-black/25 p-3 text-xs leading-relaxed text-white placeholder:text-white/35 focus:border-[#F5D06F] focus:outline-none"
        />
      </div>

      {/* Export & Save Bar */}
      <div className="flex flex-wrap gap-1.5">
        {!isGuest && (
          <Button
            size="sm"
            variant="primary"
            className="flex-1"
            disabled={savingNotes}
            onClick={() => void onSaveNotes()}
          >
            {savingNotes ? 'Saving…' : 'Save Minutes'}
          </Button>
        )}
        <button
          type="button"
          onClick={() => void copyBrief()}
          title="Copy Executive Brief (Markdown)"
          className="liquid-orb inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-white/90 hover:text-white"
        >
          {copiedBrief ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
          <span>{copiedBrief ? 'Copied' : 'Brief'}</span>
        </button>
        <button
          type="button"
          onClick={downloadBrief}
          title="Download Executive Brief (.md)"
          className="liquid-orb flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
        {canHostControl && (
          <button
            type="button"
            onClick={() => void onExportPdf()}
            title="Export Attendance & Notes PDF"
            className="liquid-orb flex h-8 w-8 items-center justify-center rounded-full text-emerald-300 hover:bg-emerald-500/20"
          >
            <FileDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
