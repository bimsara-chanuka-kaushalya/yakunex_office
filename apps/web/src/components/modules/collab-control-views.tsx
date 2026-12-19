'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, useMemo } from 'react';
import {
  Calendar,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  FileDown,
  FolderKanban,
  Globe,
  KeyRound,
  Lock,
  Plus,
  Repeat,
  Search,
  Shield,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import {
  MeetingStudio,
  PreJoinGreenRoom,
  type MeetingRow,
} from '@/components/modules/meeting-studio';
import {
  downloadMeetingIcs,
  exportMeetingAttendancePdf,
  openGoogleCalendarInvite,
} from '@/components/modules/meeting/calendar-export';
import type { MeetingAccessPolicy } from '@/components/modules/meeting/meeting-types';
import { useAuth, useLang } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, del, liveGet, patch, post, put } from '@/lib/api';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataManager, InternSidebarAccess } from '@/components/modules/admin/super-admin-tools';
import { AttendanceRulesSettings } from '@/components/modules/admin/attendance-rules-settings';
import { SupabaseHealthGuard } from '@/components/modules/admin/supabase-health-guard';
import { isSilentRefresh, useLiveSync } from '@/lib/use-live-sync';
import { exportBrandedPdf } from '@/lib/pdf-export';
import { ROLE_LABELS, type Role } from '@/lib/permissions';
import { APP_VERSION, APP_VERSION_PARTS } from '@/lib/version';
import { cn } from '@/lib/cn';

// ─── 2. MEETINGS PAGE (/meetings) — ZOOM-GRADE WEBRTC STUDIO ───────────────

const ROLE_AUDIENCE_OPTIONS = [
  { key: 'ALL', label: 'Everyone (All Roles)' },
  { key: 'SUPER_ADMIN', label: 'Super Admin / MD / CEO' },
  { key: 'ADMIN', label: 'Admin / C-Level / Legal' },
  { key: 'PROJECT_MANAGER', label: 'Management / HR / PM' },
  { key: 'STAFF', label: 'Core Staff / Engineers' },
  { key: 'INTERN', label: 'Interns / Trainees' },
] as const;

export function MeetingsView() {
  const { user } = useAuth();
  const toast = useToast();
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [policy, setPolicy] = useState<MeetingAccessPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalMode, setModalMode] = useState<'closed' | 'instant' | 'schedule'>('closed');

  // Unified Instant + Schedule form state
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [recurrence, setRecurrence] = useState<'NONE' | 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'>('NONE');
  const [notes, setNotes] = useState('');
  const [meetingScope, setMeetingScope] = useState('INTERNAL');
  const [allowedRoles, setAllowedRoles] = useState<string[]>(['ALL']);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [allowExternalGuests, setAllowExternalGuests] = useState(false);
  const [recordingAllowed, setRecordingAllowed] = useState(false);
  const [muteUponEntry, setMuteUponEntry] = useState(false);
  const [allowUnmuteSelf, setAllowUnmuteSelf] = useState(true);
  const [allowStartVideo, setAllowStartVideo] = useState(true);
  const [screenShareMode, setScreenShareMode] = useState<'ALL' | 'APPROVAL_REQUIRED' | 'HOST_ONLY'>('APPROVAL_REQUIRED');
  const [chatPermission, setChatPermission] = useState<'EVERYONE_DM' | 'EVERYONE_PUBLIC' | 'HOST_ONLY' | 'DISABLED'>('EVERYONE_DM');
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Join by room code & pre-join green room state
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preJoin, setPreJoin] = useState<
    | { mode: 'existing'; meeting: MeetingRow }
    | { mode: 'instant'; title: string; agenda: string; config?: Record<string, unknown> }
    | null
  >(null);
  const [activeSession, setActiveSession] = useState<{
    room: MeetingRow;
    micOn: boolean;
    camOn: boolean;
    micDeviceId?: string;
    camDeviceId?: string;
  } | null>(null);
  const handledUrlParamRef = useRef(false);

  const openCreateModal = (
    mode: 'instant' | 'schedule',
    preset?: { title: string; agenda: string },
  ) => {
    setJoinError(null);
    setModalMode(mode);
    if (preset) {
      setTitle(preset.title);
      setAgenda(preset.agenda);
      setRecurrence('NONE');
      if (mode === 'schedule') {
        setStartsAt(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
      }
    } else if (mode === 'instant') {
      setTitle(`${user?.fullName ?? 'Team'}'s Instant Studio`);
      setAgenda('Live video sync & screen share huddle');
      setRecurrence('NONE');
    } else {
      setTitle('');
      setAgenda('');
      setStartsAt(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
    }
    setPasscode('');
    setAllowedRoles(['ALL']);
    setWaitingRoomEnabled(false);
    setMuteUponEntry(false);
    setAllowUnmuteSelf(true);
    setAllowStartVideo(true);
    setScreenShareMode('APPROVAL_REQUIRED');
    setChatPermission('EVERYONE_DM');
    setAllowExternalGuests(false);
    setRecordingAllowed(Boolean(policy && policy.recordingScope !== 'NONE'));
  };

  const load = useCallback(async () => {
    if (!isSilentRefresh()) setLoading(true);
    try {
      const [list, pol] = await Promise.all([
        liveGet<MeetingRow[]>('/meetings'),
        api<MeetingAccessPolicy>('/meetings/access-policy').catch(() => null),
      ]);
      setMeetings(list);
      if (pol) {
        setPolicy(pol);
        if (pol.allowedScopes.length > 0) {
          const preferred = pol.allowedScopes.includes('INTERNAL') ? 'INTERNAL' : pol.allowedScopes[0];
          setMeetingScope((prev) => (pol.allowedScopes.includes(prev) ? prev : preferred));
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Periodically refresh meeting lobby list sequentially while visible & not inside a call
  useEffect(() => {
    if (activeSession || preJoin) return;
    let cancelled = false;
    const loop = async () => {
      while (!cancelled) {
        await new Promise((r) => setTimeout(r, 4000));
        if (cancelled) break;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') continue;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) continue;
        try {
          const fresh = await liveGet<MeetingRow[]>('/meetings');
          if (!cancelled) setMeetings(fresh);
        } catch {
          // Ignore transient 3G poll errors
        }
      }
    };
    void loop();
    return () => {
      cancelled = true;
    };
  }, [activeSession, preJoin]);

  // Auto-open Pre-Join Green Room if user navigated via ?room=YH-ROOM-XXX invite link
  useEffect(() => {
    if (handledUrlParamRef.current || loading || typeof window === 'undefined') return;
    const code = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
    if (!code) return;
    handledUrlParamRef.current = true;
    const match = meetings.find((m) => m.roomCode.toUpperCase() === code || m.id.toUpperCase() === code);
    if (match) {
      setPreJoin({ mode: 'existing', meeting: match });
    } else {
      setRoomCodeInput(code);
    }
  }, [loading, meetings]);

  const openPendingMeetingTab = (): Window | null => {
    if (typeof window === 'undefined') return null;
    const tab = window.open('about:blank', '_blank');
    if (tab) {
      try {
        tab.document.write(
          '<!doctype html><html><head><title>Launching Yakunex Meet...</title><style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#08090c;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;font-size:14px;}</style></head><body>Launching Yakunex Meeting Studio...</body></html>',
        );
        tab.document.close();
      } catch {
        // Ignore cross-origin doc write restrictions
      }
      tab.focus();
    }
    return tab;
  };

  const openMeetingPopup = (params: Record<string, string>, existingTab?: Window | null): boolean => {
    if (typeof window === 'undefined') return false;
    const qs = new URLSearchParams(params).toString();
    const targetUrl = `${window.location.origin}/meet?${qs}`;
    if (existingTab && !existingTab.closed) {
      existingTab.location.href = targetUrl;
      existingTab.focus();
      return true;
    }
    const win = window.open(targetUrl, '_blank');
    if (win) {
      win.focus();
      return true;
    }
    return false;
  };

  const broadcastLocalAlert = () => {
    try {
      const bc = new BroadcastChannel('yakunex_live_alerts');
      bc.postMessage({ type: 'meeting-started' });
      bc.close();
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('yakunex:meeting-started'));
    }
  };

  const confirmPreJoin = async ({
    micOn,
    camOn,
    micDeviceId,
    camDeviceId,
  }: {
    micOn: boolean;
    camOn: boolean;
    micDeviceId?: string;
    camDeviceId?: string;
  }) => {
    if (!preJoin) return;
    const preTab = openPendingMeetingTab();
    setJoining(true);
    setJoinError(null);
    try {
      let joined: MeetingRow;
      if (preJoin.mode === 'instant') {
        joined = await post<MeetingRow>('/meetings', {
          title: preJoin.title,
          agenda: preJoin.agenda,
          instant: true,
          micOn,
          camOn,
          ...(preJoin.config ?? {}),
        });
        broadcastLocalAlert();
      } else {
        joined = await post<MeetingRow>(`/meetings/${preJoin.meeting.id}/join`, {
          micOn,
          camOn,
        });
      }
      setPreJoin(null);
      void load();
      if (
        !openMeetingPopup(
          {
            room: joined.roomCode,
            mic: String(micOn),
            cam: String(camOn),
            ...(micDeviceId ? { micId: micDeviceId } : {}),
            ...(camDeviceId ? { camId: camDeviceId } : {}),
            autojoin: '1',
          },
          preTab,
        )
      ) {
        setActiveSession({ room: joined, micOn, camOn, micDeviceId, camDeviceId });
      }
    } catch (err) {
      if (preTab && !preTab.closed) preTab.close();
      setJoinError(err instanceof Error ? err.message : 'Unable to enter meeting room.');
    } finally {
      setJoining(false);
    }
  };

  // Clean single-step Join by Code — always opens synchronously in a dedicated new browser tab
  const onJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    const code = roomCodeInput.trim().toUpperCase();
    if (!code) return;
    setJoinError(null);
    setRoomCodeInput('');
    if (!openMeetingPopup({ room: code })) {
      setJoining(true);
      try {
        const match = await liveGet<MeetingRow>(`/meetings/by-code/${encodeURIComponent(code)}`);
        setPreJoin({ mode: 'existing', meeting: match });
      } catch (err) {
        setJoinError(err instanceof Error ? err.message : 'Invalid meeting room code.');
      } finally {
        setJoining(false);
      }
    }
  };

  const onSubmitMeetingForm = async (e: FormEvent) => {
    e.preventDefault();
    if (modalMode === 'closed') return;
    const isInstant = modalMode === 'instant';
    // Open tab SYNCHRONOUSLY inside user click gesture so browser popup blockers NEVER block it
    const preTab = isInstant ? openPendingMeetingTab() : null;
    setCreatingRoom(true);
    setJoinError(null);
    try {
      const created = await post<MeetingRow>('/meetings', {
        title: title.trim() || `${user?.fullName ?? 'Team'}'s Meeting`,
        agenda: agenda.trim() || 'Live team sync & screen share huddle',
        startsAt: isInstant ? new Date().toISOString() : new Date(startsAt).toISOString(),
        durationMinutes,
        recurrence: isInstant ? 'NONE' : recurrence,
        notes,
        meetingScope,
        allowedRoles,
        waitingRoomEnabled,
        passcode: passcode.trim() || undefined,
        allowExternalGuests,
        recordingAllowed,
        muteUponEntry,
        allowUnmuteSelf,
        allowStartVideo,
        screenShareMode,
        chatPermission,
        instant: isInstant,
        micOn: true,
        camOn: true,
      });
      broadcastLocalAlert();
      setModalMode('closed');
      setTitle('');
      setAgenda('');
      setNotes('');
      setPasscode('');
      await load();
      if (isInstant) {
        if (
          !openMeetingPopup(
            {
              room: created.roomCode,
              mic: 'true',
              cam: 'true',
              autojoin: '1',
            },
            preTab,
          )
        ) {
          setActiveSession({ room: created, micOn: true, camOn: true });
        }
      }
    } catch (err) {
      if (preTab && !preTab.closed) preTab.close();
      setJoinError(err instanceof Error ? err.message : 'Unable to create meeting room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const endedCount = meetings.filter((m) => m.status === 'COMPLETED' || m.status === 'CANCELLED').length;
  const sortedMeetings = useMemo(() => {
    const rank = (m: MeetingRow) => (m.status === 'LIVE' ? 0 : m.status === 'SCHEDULED' ? 1 : 2);
    return [...meetings].sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r) return r;
      // Upcoming: soonest first. History: most recent first.
      return rank(a) === 2 ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt);
    });
  }, [meetings]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res =
        deleteTarget.id === 'ENDED'
          ? await del<{ deleted: number }>('/meetings/ended')
          : await del<{ deleted: number }>(`/meetings/${deleteTarget.id}`);
      toast.success(res.deleted === 1 ? 'Meeting deleted.' : `${res.deleted} meetings deleted.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete.');
    } finally {
      setDeleting(false);
    }
  };

  const markCompleted = async (id: string) => {
    try {
      await patch(`/meetings/${id}`, { status: 'COMPLETED' });
      toast.success('Meeting ended.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to end meeting.');
    }
  };

  const copyInvite = async (mtg: MeetingRow) => {
    const url = `${window.location.origin}/meet?room=${mtg.roomCode}`;
    const text = mtg.passcode
      ? `Yakunex Hub Meeting: ${mtg.title}\nJoin Link: ${url}\nRoom Code: ${mtg.roomCode}\nPasscode: ${mtg.passcode}`
      : url;
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedId(mtg.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const exportAttendance = async (mtg: MeetingRow) => {
    try {
      const report = await liveGet<{ entries?: MeetingRow['attendanceLog'] }>(
        `/meetings/${mtg.id}/attendance`,
      );
      exportMeetingAttendancePdf({
        meeting: mtg,
        entries: report?.entries,
        generatedByName: user?.fullName,
        generatedByEmail: user?.email,
      });
    } catch {
      exportMeetingAttendancePdf({
        meeting: mtg,
        generatedByName: user?.fullName,
        generatedByEmail: user?.email,
      });
    }
  };

  if (activeSession) {
    return (
      <MeetingStudio
        initialRoom={activeSession.room}
        initialMicOn={activeSession.micOn}
        initialCamOn={activeSession.camOn}
        initialMicId={activeSession.micDeviceId}
        initialCamId={activeSession.camDeviceId}
        policy={policy}
        currentUser={{
          id: user?.id ?? '',
          companyId: user?.companyId ?? null,
          fullName: user?.fullName ?? 'You',
          role: user?.role ?? 'STAFF',
        }}
        onExited={() => {
          setActiveSession(null);
          void load();
        }}
        onMeetingUpdated={(updated) => {
          setMeetings((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        }}
      />
    );
  }

  if (preJoin) {
    const meetingTitle =
      preJoin.mode === 'instant' ? preJoin.title : preJoin.meeting.title;
    const roomCode =
      preJoin.mode === 'instant' ? 'NEW ROOM' : preJoin.meeting.roomCode;
    const organizerName =
      preJoin.mode === 'instant'
        ? user?.fullName ?? 'You'
        : preJoin.meeting.organizerName;

    return (
      <div className="space-y-4">
        {joinError && (
          <div className="mx-auto max-w-4xl rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-500">
            {joinError}
          </div>
        )}
        <PreJoinGreenRoom
          meetingTitle={meetingTitle}
          roomCode={roomCode}
          organizerName={organizerName}
          userName={user?.fullName ?? 'You'}
          joining={joining}
          onCancel={() => {
            setPreJoin(null);
            setJoinError(null);
          }}
          onJoin={(opts) => void confirmPreJoin(opts)}
        />
      </div>
    );
  }

  const liveCount = meetings.filter((m) => m.status === 'LIVE').length;
  const activePeople = meetings.reduce((sum, m) => sum + (m.participants?.length ?? 0), 0);

  return (
    <div className="space-y-5">
      {/* Yakunex Executive Broadcast Studio — Command Deck */}
      <section className="broadcast-stage relative overflow-hidden rounded-[24px] border border-white/[0.09] p-5 text-white shadow-2xl sm:p-6 md:p-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E8AD40]/50 to-transparent" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E8AD40]/30 bg-[#E8AD40]/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#F6CB6E]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Yakunex Broadcast Studio
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">
                Meetings &amp; Live Collaboration
              </h2>
              <p className="mt-1 max-w-xl text-xs text-white/60 sm:text-sm">
                Architectural studio rooms with encrypted SFU audio-video, synced agenda timeboxing, breakout pods &amp; live task capture.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              {user?.role !== 'INTERN' && policy?.canCreate && (
                <>
                  <button
                    type="button"
                    onClick={() => openCreateModal('instant')}
                    className="group flex flex-col items-center gap-2 focus:outline-none"
                  >
                    <span className="liquid-orb-gold flex h-16 w-16 items-center justify-center rounded-[22px]">
                      <Video className="h-7 w-7" />
                    </span>
                    <span className="text-xs font-semibold text-white/90">Instant Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCreateModal('schedule')}
                    className="group flex flex-col items-center gap-2 focus:outline-none"
                  >
                    <span className="liquid-orb flex h-16 w-16 items-center justify-center rounded-[22px] text-[#F5D06F]">
                      <Calendar className="h-7 w-7" />
                    </span>
                    <span className="text-xs font-semibold text-white/90">Schedule</span>
                  </button>
                </>
              )}

              {/* 3D Liquid Glass Join-by-Code Capsule */}
              <form
                onSubmit={onJoinByCode}
                className="liquid-glass flex flex-1 flex-wrap items-center gap-2 rounded-full p-2 sm:min-w-[320px]"
              >
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F5D06F]/80" />
                  <input
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value)}
                    placeholder="Studio code (YH-XXXX-XXXX)"
                    className="h-10 w-full rounded-full bg-black/35 pl-10 pr-3 font-mono text-xs uppercase text-white placeholder:text-white/45 focus:outline-none focus:ring-1 focus:ring-[#F5D06F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining || !roomCodeInput.trim()}
                  className="liquid-orb-gold h-10 rounded-full px-5 text-xs font-bold disabled:opacity-40"
                >
                  Enter Studio
                </button>
              </form>
            </div>
          </div>

          {/* Right: 3D Liquid Glass Telemetry Pods */}
            <div className="grid grid-cols-3 gap-2.5 lg:w-[330px]">
            <div className="liquid-glass rounded-[22px] p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Live Studios</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-300">{liveCount}</p>
            </div>
            <div className="liquid-glass rounded-[22px] p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">On Stage</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">{activePeople}</p>
            </div>
            <div className="liquid-glass rounded-[22px] p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Scheduled</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F5D06F]">
                {meetings.filter((m) => m.status === 'SCHEDULED').length}
              </p>
            </div>
          </div>
        </div>

        {/* 1-Click Executive Studio Launch Templates */}
        {user?.role !== 'INTERN' && policy?.canCreate && (
          <div className="relative mt-6 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-5 sm:grid-cols-3">
            {[
              {
                badge: '15m Sprint',
                title: 'Executive Daily Standup',
                subtitle: 'Blockers, today’s priorities & quick wins',
                agenda: 'Yesterday completions\nToday top priorities\nBlockers & owners',
              },
              {
                badge: '45m Showcase',
                title: 'Client Pitch & Demo Studio',
                subtitle: 'Live walkthrough, Q&A & next milestones',
                agenda: 'Executive overview\nLive product demo\nClient feedback & action items',
              },
              {
                badge: '60m Deep Dive',
                title: 'Architecture & Delivery Review',
                subtitle: 'System design, risks & sprint sign-off',
                agenda: 'Architecture walkthrough\nPerformance & security checklist\nRelease timeline approval',
              },
            ].map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => openCreateModal('instant', { title: tpl.title, agenda: tpl.agenda })}
                className="liquid-orb group flex flex-col items-start rounded-2xl p-3.5 text-left transition hover:border-[#F5D06F]/50"
              >
                <span className="rounded-full bg-[#F5D06F]/15 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#F5D06F]">
                  {tpl.badge}
                </span>
                <p className="mt-1.5 font-display text-sm font-bold text-white group-hover:text-[#F5D06F]">
                  {tpl.title}
                </p>
                <p className="mt-0.5 text-[11px] text-white/60">{tpl.subtitle}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      {joinError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-500">
          {joinError}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : meetings.length === 0 ? (
        <Card className="p-12 text-center text-muted">
          <Video className="mx-auto mb-3 h-10 w-10 text-muted/60" />
          <p className="font-display text-lg font-semibold text-ink">
            No active or scheduled meetings yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm">
            {user?.role === 'INTERN'
              ? 'Enter a room code above to join an invited meeting.'
              : 'Start a new instant video meeting with full role & security settings, or schedule a recurring sync.'}
          </p>
          {user?.role !== 'INTERN' && policy?.canCreate && (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button variant="primary" onClick={() => openCreateModal('instant')}>
                <Video className="h-4 w-4" /> Start Instant Meeting
              </Button>
              <Button variant="secondary" onClick={() => openCreateModal('schedule')}>
                <Plus className="h-4 w-4" /> Schedule Meeting
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <>
        {isSuperAdmin && endedCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px]">
            <span className="text-muted">
              {endedCount} ended or cancelled meeting(s) in history. Ended meetings cannot be started again.
            </span>
            <Button variant="ghost" size="sm" className="!text-danger hover:!bg-danger/10" onClick={() => setDeleteTarget({ id: 'ENDED', title: '' })}>
              <Trash2 className="h-3.5 w-3.5" /> Clear ended meetings
            </Button>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {sortedMeetings.map((mtg) => {
            const inCallCount = mtg.participants?.length ?? 0;
            const isLive = mtg.status === 'LIVE';
            const canEndThis =
              user?.role !== 'INTERN' &&
              (mtg.organizerId === user?.id ||
                (!mtg.organizerId && mtg.organizerName === user?.fullName) ||
                (mtg.coHostIds ?? []).includes(user?.id ?? '') ||
                user?.role === 'SUPER_ADMIN' ||
                user?.role === 'ADMIN' ||
                user?.role === 'PROJECT_MANAGER');
            const isEnded = mtg.status === 'COMPLETED' || mtg.status === 'CANCELLED';
            // An ended meeting is final for everyone (the API rejects it too): start a new one instead.
            const canJoin = !isEnded;
            const canDelete = isSuperAdmin && !(isLive && inCallCount > 0);

            return (
              <div key={mtg.id} className="liquid-surface-adaptive flex flex-col justify-between rounded-[26px] p-5 transition hover:-translate-y-0.5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={
                          isLive
                            ? 'danger'
                            : mtg.status === 'SCHEDULED'
                              ? 'gold'
                              : 'success'
                        }
                      >
                        {isLive ? '● LIVE NOW' : mtg.status}
                      </Badge>
                      <Badge tone="neutral">{mtg.roomCode}</Badge>
                      {mtg.waitingRoomEnabled && (
                        <Badge tone="neutral" className="gap-1">
                          <Shield className="h-3 w-3" /> Waiting Room
                        </Badge>
                      )}
                      {(mtg.hasPasscode ?? Boolean(mtg.passcode)) && (
                        <Badge tone="neutral" className="gap-1">
                          <Lock className="h-3 w-3" /> Passcode
                        </Badge>
                      )}
                      {mtg.allowExternalGuests && (
                        <Badge tone="gold" className="gap-1">
                          <Globe className="h-3 w-3" /> Guest Link
                        </Badge>
                      )}
                      {mtg.recurrence && mtg.recurrence !== 'NONE' && (
                        <Badge tone="neutral" className="gap-1">
                          <Repeat className="h-3 w-3" /> {mtg.recurrence}
                        </Badge>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyInvite(mtg)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted transition hover:bg-canvas hover:text-ink"
                    >
                      {copiedId === mtg.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Invite Link
                        </>
                      )}
                    </button>
                  </div>

                  <h3 className="mt-2.5 font-display text-lg font-semibold text-ink">
                    {mtg.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{mtg.agenda}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>Host: {mtg.organizerName}</span>
                    <span>
                      {new Date(mtg.startsAt).toLocaleString('en-LK', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                        timeZone: 'Asia/Colombo',
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-ink">
                      <Users className="h-3.5 w-3.5 text-gold-600" />
                      {mtg.status === 'CANCELLED'
                        ? 'Cancelled'
                        : mtg.status === 'COMPLETED'
                          ? 'Ended'
                          : inCallCount > 0
                            ? `${inCallCount} in call`
                            : 'Waiting to start'}
                    </span>
                    {mtg.allowedRoles && !mtg.allowedRoles.includes('ALL') && (
                      <span className="text-[11px] text-gold-strong dark:text-gold">
                        Roles: {mtg.allowedRoles.join(', ')}
                      </span>
                    )}
                  </div>

                  {mtg.notes && (
                    <div className="mt-3 rounded-xl bg-canvas px-3 py-2 text-xs text-muted">
                      <strong className="text-ink">Notes:</strong> {mtg.notes}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canJoin && (
                      <a
                        href={`/meet?room=${encodeURIComponent(mtg.roomCode)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          'inline-flex h-8.5 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition',
                          isLive
                            ? 'liquid-orb-gold'
                            : 'border border-line bg-surface/80 text-ink hover:border-gold',
                        )}
                      >
                        <Video className="h-3.5 w-3.5" />
                        {isLive ? 'Enter Live Studio' : 'Open Studio'}
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Download .ics Calendar Invite"
                      onClick={() => downloadMeetingIcs(mtg)}
                    >
                      <Calendar className="h-3.5 w-3.5" /> .ics
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Add to Google Calendar"
                      onClick={() => openGoogleCalendarInvite(mtg)}
                    >
                      GCal
                    </Button>
                    {canEndThis && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Export Attendance & Notes PDF"
                        onClick={() => void exportAttendance(mtg)}
                      >
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {canEndThis && !isEnded && (
                      <Button variant="ghost" size="sm" onClick={() => void markCompleted(mtg.id)}>
                        End / Complete
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Delete this meeting permanently"
                        onClick={() => setDeleteTarget({ id: mtg.id, title: mtg.title })}
                        className="!text-danger hover:!bg-danger/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget?.id === 'ENDED' ? 'Clear all ended meetings?' : 'Delete this meeting?'}
        description={
          deleteTarget?.id === 'ENDED'
            ? `This permanently deletes ${endedCount} ended or cancelled meeting(s), with their chat, attendance and notes. This cannot be undone.`
            : `"${deleteTarget?.title ?? ''}" will be deleted permanently, with its chat, attendance and notes. This cannot be undone.`
        }
        confirmLabel="Delete permanently"
        tone="danger"
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <Modal
        open={modalMode !== 'closed'}
        title={
          modalMode === 'instant'
            ? 'Start Instant Yakunex Meeting — Configure Access & Security'
            : 'Schedule Yakunex Meeting Room'
        }
        onClose={() => setModalMode('closed')}
      >
        <form onSubmit={onSubmitMeetingForm} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          {/* Quick Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ink/[0.05] p-1 text-xs dark:bg-white/[0.06]">
            <button
              type="button"
              onClick={() => setModalMode('instant')}
              className={cn(
                'rounded-lg py-1.5 font-semibold transition',
                modalMode === 'instant'
                  ? 'bg-gold text-slate-950 shadow-sm'
                  : 'text-muted hover:text-ink',
              )}
            >
              Start Instant Meeting Now
            </button>
            <button
              type="button"
              onClick={() => setModalMode('schedule')}
              className={cn(
                'rounded-lg py-1.5 font-semibold transition',
                modalMode === 'schedule'
                  ? 'bg-gold text-slate-950 shadow-sm'
                  : 'text-muted hover:text-ink',
              )}
            >
              Schedule for Later
            </button>
          </div>

          <Field label="Meeting title" htmlFor="mt-title">
            <Input
              id="mt-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Architecture Review & Sprint Demo"
            />
          </Field>

          {modalMode === 'schedule' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Date & time" htmlFor="mt-time">
                <Input
                  id="mt-time"
                  type="datetime-local"
                  required
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </Field>
              <Field label="Duration (mins)" htmlFor="mt-dur">
                <Select
                  id="mt-dur"
                  value={String(durationMinutes)}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                >
                  <option value="30">30 mins</option>
                  <option value="45">45 mins</option>
                  <option value="60">1 hour</option>
                  <option value="90">1.5 hours</option>
                  <option value="120">2 hours</option>
                </Select>
              </Field>
              <Field label="Recurrence" htmlFor="mt-rec">
                <Select
                  id="mt-rec"
                  value={recurrence}
                  onChange={(e) =>
                    setRecurrence(e.target.value as 'NONE' | 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY')
                  }
                >
                  <option value="NONE">One-time</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="BIWEEKLY">Bi-Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </Select>
              </Field>
            </div>
          )}

          <Field label="Agenda / Description" htmlFor="mt-agenda">
            <Input
              id="mt-agenda"
              required
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Topics to cover & screen share walkthrough"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            {policy && policy.allowedScopes.length > 0 && (
              <Field label="Meeting Scope" htmlFor="mt-scope">
                <Select id="mt-scope" value={meetingScope} onChange={(e) => setMeetingScope(e.target.value)}>
                  {policy.allowedScopes.map((sc) => (
                    <option key={sc} value={sc}>{sc}</option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Passcode (Optional)" htmlFor="mt-passcode">
              <div className="flex gap-1.5">
                <Input
                  id="mt-passcode"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Leave blank or 6 digits"
                  maxLength={16}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setPasscode(String(Math.floor(100000 + Math.random() * 900000)))}
                >
                  Auto
                </Button>
              </div>
            </Field>
          </div>

          <Field label="Allowed Roles (Who can join & receive instant alert)" htmlFor="mt-audience">
            <div id="mt-audience" className="flex flex-wrap gap-1.5 pt-1">
              {ROLE_AUDIENCE_OPTIONS.map((opt) => {
                const selected = allowedRoles.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (opt.key === 'ALL') {
                        setAllowedRoles(['ALL']);
                        return;
                      }
                      const next = allowedRoles.filter((r) => r !== 'ALL');
                      if (next.includes(opt.key)) {
                        const filtered = next.filter((r) => r !== opt.key);
                        setAllowedRoles(filtered.length > 0 ? filtered : ['ALL']);
                      } else {
                        setAllowedRoles([...next, opt.key]);
                      }
                    }}
                    className={cn(
                      'rounded-xl border px-2.5 py-1 text-xs font-medium transition',
                      selected
                        ? 'border-gold bg-gold/15 text-gold-strong dark:text-gold'
                        : 'border-line bg-surface text-muted hover:text-ink',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Screen Sharing Rule" htmlFor="mt-share-rule">
              <Select
                id="mt-share-rule"
                value={screenShareMode}
                onChange={(e) =>
                  setScreenShareMode(e.target.value as 'ALL' | 'APPROVAL_REQUIRED' | 'HOST_ONLY')
                }
              >
                <option value="APPROVAL_REQUIRED">Ask the host first (recommended)</option>
                <option value="ALL">Everyone can share (interns still ask)</option>
                <option value="HOST_ONLY">Host &amp; Co-Host Only</option>
              </Select>
            </Field>
            <Field label="Chat Permission" htmlFor="mt-chat-perm">
              <Select
                id="mt-chat-perm"
                value={chatPermission}
                onChange={(e) =>
                  setChatPermission(
                    e.target.value as 'EVERYONE_DM' | 'EVERYONE_PUBLIC' | 'HOST_ONLY' | 'DISABLED',
                  )
                }
              >
                <option value="EVERYONE_DM">Everyone + Private DM</option>
                <option value="EVERYONE_PUBLIC">Everyone Public Only</option>
                <option value="HOST_ONLY">Host &amp; Co-Host Only</option>
                <option value="DISABLED">Chat Disabled</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-2 rounded-xl bg-ink/[0.04] p-3 text-xs sm:grid-cols-2 dark:bg-white/[0.06]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={waitingRoomEnabled}
                onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
              />
              <span>Enable Waiting Room (Admit / Deny)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={muteUponEntry}
                onChange={(e) => setMuteUponEntry(e.target.checked)}
              />
              <span>Mute Participants Upon Entry</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={allowUnmuteSelf}
                onChange={(e) => setAllowUnmuteSelf(e.target.checked)}
              />
              <span>Allow Participants to Unmute Self</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={allowStartVideo}
                onChange={(e) => setAllowStartVideo(e.target.checked)}
              />
              <span>Allow Participants to Start Video</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                disabled={!policy?.canInviteExternal}
                checked={allowExternalGuests}
                onChange={(e) => setAllowExternalGuests(e.target.checked)}
              />
              <span className={!policy?.canInviteExternal ? 'text-muted' : ''}>
                Allow External Guests (No Login)
                {policy && !policy.canInviteExternal ? ' — Restricted' : ''}
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                disabled={policy?.recordingScope === 'NONE'}
                checked={recordingAllowed}
                onChange={(e) => setRecordingAllowed(e.target.checked)}
              />
              <span className={policy?.recordingScope === 'NONE' ? 'text-muted' : ''}>
                Allow Meeting Recording
                {policy?.recordingScope === 'NONE' ? ' — Restricted' : ''}
              </span>
            </label>
          </div>

          <Field label="Initial notes / action items" htmlFor="mt-notes">
            <Input
              id="mt-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional pre-meeting notes or agenda links"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" type="button" onClick={() => setModalMode('closed')}>
              Cancel
            </Button>
            <Button type="submit" disabled={creatingRoom}>
              {creatingRoom
                ? 'Starting...'
                : modalMode === 'instant'
                  ? 'Start Instant Meeting & Notify'
                  : 'Create Scheduled Meeting'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── 3. REPORTS PAGE (/reports) ──────────────────────────────────────────────

interface ReportsData {
  projectProgress: Array<{
    id: string;
    code: string;
    name: string;
    clientName: string;
    status: string;
    budget: number;
    progressPercent: number;
    totalTasks: number;
    completedTasks: number;
    hoursLogged: number;
  }>;
  bugsBySeverity: Array<{ severity: string; count: number }>;
  tasksByStatus: Array<{ status: string; count: number }>;
  timesheetSummary?: Array<{
    userId: string;
    userName: string;
    totalMinutes: number;
    regularMinutes: number;
    overtimeMinutes: number;
    billableMinutes: number;
    approvedMinutes: number;
    breakMinutes: number;
    lateCount: number;
    gpsVerifiedCount: number;
  }>;
  totalBillableMinutes: number;
  totalNonBillableMinutes: number;
}

export function ReportsView() {
  const { user } = useAuth();
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api<ReportsData>('/reports/summary');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync(load);

  function exportCsv() {
    if (!data) return;
    const header = 'Code,Project Name,Client,Status,Budget (LKR),Progress (%),Tasks Completed,Total Tasks,Hours Logged\n';
    const rows = data.projectProgress
      .map(
        (p) =>
          `"${p.code}","${p.name}","${p.clientName}","${p.status}",${p.budget},${p.progressPercent},${p.completedTasks},${p.totalTasks},${p.hoursLogged}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'yakunex-hub-delivery-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportTimesheetCsv() {
    const rows = data?.timesheetSummary ?? [];
    if (rows.length === 0) return;
    const header = 'Employee,Total Hours,Regular Hours,Overtime Hours,Billable Hours,Approved Hours,Break Minutes,Late Count,GPS Verified\n';
    const body = rows
      .map(
        (r) =>
          `"${r.userName}",${(r.totalMinutes / 60).toFixed(2)},${(r.regularMinutes / 60).toFixed(2)},${(r.overtimeMinutes / 60).toFixed(2)},${(r.billableMinutes / 60).toFixed(2)},${(r.approvedMinutes / 60).toFixed(2)},${r.breakMinutes},${r.lateCount},${r.gpsVerifiedCount}`,
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yakunex-timesheet-attendance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-semibold">Analytics & Reports</h2>
          <p className="mt-1 text-sm text-muted">
            Executive delivery metrics, live timesheet/overtime utilization &amp; defect distribution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={!data?.timesheetSummary?.length}
            onClick={() => {
              if (!data?.timesheetSummary) return;
              exportBrandedPdf({
                title: 'Timesheet, Overtime & Attendance Report',
                subtitle: 'Regular vs Overtime (>8h/day), Billable & GPS Verification Summary',
                generatedByEmail: user?.email,
                generatedByName: user?.fullName,
                columns: ['Employee', 'Total (h)', 'Regular (h)', 'Overtime (h)', 'Billable (h)', 'Approved (h)', 'Breaks (m)', 'Late / GPS'],
                rows: data.timesheetSummary.map((r) => [
                  r.userName,
                  (r.totalMinutes / 60).toFixed(1),
                  (r.regularMinutes / 60).toFixed(1),
                  (r.overtimeMinutes / 60).toFixed(1),
                  (r.billableMinutes / 60).toFixed(1),
                  (r.approvedMinutes / 60).toFixed(1),
                  r.breakMinutes,
                  `${r.lateCount} late / ${r.gpsVerifiedCount} GPS`,
                ]),
              });
            }}
          >
            <Download className="h-4 w-4" /> Timesheet PDF
          </Button>
          <Button
            disabled={!data}
            onClick={() => {
              if (!data) return;
              exportBrandedPdf({
                title: 'Executive Delivery & Utilization Report',
                subtitle: 'Project portfolio progress, hours logged & contract budgets',
                generatedByEmail: user?.email,
                generatedByName: user?.fullName,
                kpis: [
                  {
                    label: 'Avg Completion',
                    value: `${Math.round(
                      data.projectProgress.reduce((s, p) => s + p.progressPercent, 0) /
                        Math.max(1, data.projectProgress.length),
                    )}%`,
                  },
                  { label: 'Billable Hours', value: `${(data.totalBillableMinutes / 60).toFixed(1)}h` },
                  {
                    label: 'Total Budget',
                    value: `LKR ${(
                      data.projectProgress.reduce((s, p) => s + p.budget, 0) / 1_000_000
                    ).toFixed(1)}M`,
                  },
                ],
                columns: ['Code', 'Project', 'Client', 'Status', 'Tasks', 'Hours', 'Progress'],
                rows: data.projectProgress.map((p) => [
                  p.code,
                  p.name,
                  p.clientName,
                  p.status,
                  `${p.completedTasks}/${p.totalTasks}`,
                  `${p.hoursLogged}h`,
                  `${p.progressPercent}%`,
                ]),
              });
            }}
          >
            <Download className="h-4 w-4" /> Delivery PDF
          </Button>
          <Button variant="secondary" onClick={exportTimesheetCsv} disabled={!data?.timesheetSummary?.length}>
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button variant="secondary" onClick={exportCsv} disabled={!data}>
            <Download className="h-4 w-4" /> Delivery CSV
          </Button>
        </div>
      </header>

      {loading || !data ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Average project completion"
              value={`${Math.round(
                data.projectProgress.reduce((s, p) => s + p.progressPercent, 0) /
                  Math.max(1, data.projectProgress.length),
              )}%`}
              hint="Across active portfolio"
              icon={<FolderKanban className="h-4 w-4" />}
            />
            <StatCard
              label="Billable hours logged"
              value={`${(data.totalBillableMinutes / 60).toFixed(1)}h`}
              hint="Verified client delivery"
              icon={<Clock className="h-4 w-4" />}
            />
            <StatCard
              label="Total contracted budget"
              value={`LKR ${(
                data.projectProgress.reduce((s, p) => s + p.budget, 0) / 1_000_000
              ).toFixed(1)}M`}
              hint="Active client contracts"
              icon={<BarChart3 className="h-4 w-4" />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Project completion (%)"
                description="Delivery progress across active projects."
              />
              <div className="flex h-64 flex-col justify-center gap-3 overflow-y-auto p-5">
                {data.projectProgress.length === 0 ? (
                  <p className="text-center text-xs text-muted">No active projects yet.</p>
                ) : (
                  data.projectProgress.map((entry) => (
                    <div key={entry.id} className="grid grid-cols-[96px_1fr_42px] items-center gap-3 text-xs">
                      <span className="truncate font-mono font-medium text-muted" title={entry.name}>
                        {entry.code}
                      </span>
                      <div className="h-4 w-full overflow-hidden rounded-r-md bg-canvas">
                        <div
                          className="h-full rounded-r-md bg-[#D5A52E] transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, entry.progressPercent))}%` }}
                        />
                      </div>
                      <span className="text-right font-semibold tabular-nums text-text">
                        {entry.progressPercent}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Tasks by workflow stage"
                description="Distribution of tasks across Kanban columns."
              />
              <div className="flex h-64 flex-col justify-center gap-3 p-5">
                {(() => {
                  const maxCount = Math.max(...data.tasksByStatus.map((s) => s.count), 1);
                  return data.tasksByStatus.map((stage) => {
                    const pct = Math.round((stage.count / maxCount) * 100);
                    return (
                      <div key={stage.status} className="grid grid-cols-[110px_1fr_36px] items-center gap-3 text-xs">
                        <span className="truncate font-medium text-muted">{stage.status}</span>
                        <div className="h-4 w-full overflow-hidden rounded-r-md bg-canvas">
                          <div
                            className="h-full rounded-r-md bg-[#D5A52E] transition-all duration-300"
                            style={{ width: `${stage.count > 0 ? Math.max(pct, 6) : 0}%` }}
                          />
                        </div>
                        <span className="text-right font-semibold tabular-nums text-text">{stage.count}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            </Card>
          </div>

          {data.timesheetSummary && data.timesheetSummary.length > 0 && (
            <Card>
              <CardHeader
                title="Employee Timesheet, Overtime & Attendance Report"
                description="Regular vs Overtime (>8h/day), Billable, Approved, Break & GPS-verified breakdown."
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-canvas/60 text-xs uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-5 py-3">Employee</th>
                      <th className="px-5 py-3 text-right">Total</th>
                      <th className="px-5 py-3 text-right">Regular</th>
                      <th className="px-5 py-3 text-right">Overtime</th>
                      <th className="px-5 py-3 text-right">Billable</th>
                      <th className="px-5 py-3 text-right">Approved</th>
                      <th className="px-5 py-3 text-right">Breaks</th>
                      <th className="px-5 py-3 text-right">Late / GPS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.timesheetSummary.map((r) => (
                      <tr key={r.userId} className="hover:bg-canvas/40">
                        <td className="px-5 py-3.5 font-medium text-ink">{r.userName}</td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">
                          {(r.totalMinutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs text-muted">
                          {(r.regularMinutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs">
                          {r.overtimeMinutes > 0 ? (
                            <Badge tone="warning">{(r.overtimeMinutes / 60).toFixed(1)}h OT</Badge>
                          ) : (
                            <span className="text-muted">0.0h</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs text-success">
                          {(r.billableMinutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs">
                          {(r.approvedMinutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs text-muted">
                          {r.breakMinutes}m
                        </td>
                        <td className="px-5 py-3.5 text-right text-xs">
                          <span className="text-muted">{r.lateCount} late · </span>
                          <span className="font-semibold text-gold-strong dark:text-gold">{r.gpsVerifiedCount} GPS</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Project delivery & budget summary"
              description="Detailed breakdown included in CSV exports."
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="bg-canvas/60 text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-3">Code & Project</th>
                    <th className="px-5 py-3">Client</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Tasks</th>
                    <th className="px-5 py-3">Hours</th>
                    <th className="px-5 py-3">Budget</th>
                    <th className="px-5 py-3 text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.projectProgress.map((p) => (
                    <tr key={p.id} className="hover:bg-canvas/40">
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs text-muted">{p.code}</p>
                        <p className="font-medium text-ink">{p.name}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">{p.clientName}</td>
                      <td className="px-5 py-3.5">
                        <Badge tone="gold">{p.status}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {p.completedTasks}/{p.totalTasks}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs">{p.hoursLogged}h</td>
                      <td className="px-5 py-3.5 text-xs">LKR {p.budget.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-right font-semibold">{p.progressPercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

// ─── 4. AUDIT LOGS PAGE (/audit-logs) ────────────────────────────────────────

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { fullName: string } | null;
}

export function AuditLogsView() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<AuditRow[]>('/audit-logs');
      setLogs(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync(load);

  const filtered = logs.filter((l) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.entityType.toLowerCase().includes(q) ||
      (l.actor?.fullName.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      <header>
        <h2 className="font-display text-3xl font-semibold">Security Audit Logs</h2>
        <p className="mt-1 text-sm text-muted">
          Append-only record of authentication events, role assignments and workspace modifications.
        </p>
      </header>

      <Card className="p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            placeholder="Filter audit trail by action (e.g. LOGIN_SUCCESS), actor or entity…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="p-6">
            <Skeleton className="h-48" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-canvas/60 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3">Timestamp (Asia/Colombo)</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Entity</th>
                  <th className="px-5 py-3">IP & Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-muted">
                      No security audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-canvas/40">
                    <td className="px-5 py-3.5 font-mono text-xs text-muted">
                      {new Date(row.createdAt).toLocaleString('en-LK', {
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                        timeZone: 'Asia/Colombo',
                      })}
                    </td>
                    <td className="px-5 py-3.5 font-medium">
                      {row.actor?.fullName ?? 'System'}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge
                        tone={
                          row.action.includes('FAILED') || row.action.includes('LOCKED')
                            ? 'danger'
                            : 'gold'
                        }
                      >
                        {row.action}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <span className="font-medium text-ink">{row.entityType}</span>
                      {row.entityId && (
                        <span className="ml-1 font-mono text-muted">({row.entityId})</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-muted">
                      {row.ipAddress ?? '127.0.0.1'}
                      {row.metadata ? ` · ${JSON.stringify(row.metadata)}` : ''}
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── 5. SETTINGS & RBAC MATRIX PAGE (/settings) ──────────────────────────────

interface SettingsPayload {
  settings: {
    name: string;
    slug: string;
    timezone: string;
    workDayStart: string;
    workDayEnd: string;
    idleTimeoutMinutes: number;
    enforceSingleTimer: boolean;
    requirePasswordRotationDays: number;
    officeLatitude?: number;
    officeLongitude?: number;
    officeRadiusMeters?: number;
    googleMapsApiKey?: string;
  };
  roleMatrix: Record<Role, string[]>;
  permissionCatalog: string[];
  tierAccessMatrix?: Array<{
    tier: string;
    roles: string;
    legalGovernance: string;
    systemSettings: string;
    financialsPayroll: string;
    hrAttendance: string;
    projectsTasks: string;
    codeDeployments: string;
  }>;
}

const ROLES_ORDER: Role[] = ['SUPER_ADMIN', 'ADMIN', 'PROJECT_MANAGER', 'STAFF', 'INTERN'];

export function SettingsView() {
  const { lang } = useLang();
  const { isSuperAdminReal, user: settingsUser } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Colombo');
  const [workDayStart, setWorkDayStart] = useState('08:30');
  const [workDayEnd, setWorkDayEnd] = useState('17:30');
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState('10');
  const [officeLatitude, setOfficeLatitude] = useState('6.9271');
  const [officeLongitude, setOfficeLongitude] = useState('79.8612');
  const [officeRadiusMeters, setOfficeRadiusMeters] = useState('250');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<SettingsPayload>('/settings');
    setData(res);
    setName(res.settings.name);
    setTimezone(res.settings.timezone);
    setWorkDayStart(res.settings.workDayStart);
    setWorkDayEnd(res.settings.workDayEnd);
    setIdleTimeoutMinutes(String(res.settings.idleTimeoutMinutes));
    setOfficeLatitude(String(res.settings.officeLatitude ?? 6.9271));
    setOfficeLongitude(String(res.settings.officeLongitude ?? 79.8612));
    setOfficeRadiusMeters(String(res.settings.officeRadiusMeters ?? 250));
    setGoogleMapsApiKey(res.settings.googleMapsApiKey ?? '');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync(load);

  function useCurrentGpsForOffice() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOfficeLatitude(pos.coords.latitude.toFixed(6));
        setOfficeLongitude(pos.coords.longitude.toFixed(6));
        toast.success('Office GPS coordinates captured.');
      },
      (err) => {
        toast.error(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function saveOrgSettings(e: FormEvent) {
    e.preventDefault();
    try {
      await put('/settings', {
        name,
        timezone,
        workDayStart,
        workDayEnd,
        idleTimeoutMinutes: Number(idleTimeoutMinutes),
        officeLatitude: Number(officeLatitude),
        officeLongitude: Number(officeLongitude),
        officeRadiusMeters: Number(officeRadiusMeters),
        ...(isSuperAdminReal ? { googleMapsApiKey: googleMapsApiKey.trim() } : {}),
      });
      setSavedNotice('Organization profile, working policies, and office geofence saved.');
      toast.success('Organization settings saved.');
      setTimeout(() => setSavedNotice(null), 3000);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  }

  async function toggleRolePermission(role: Role, permKey: string) {
    if (!data || role === 'SUPER_ADMIN') return;
    try {
      const current = new Set(data.roleMatrix[role] ?? []);
      if (current.has(permKey)) current.delete(permKey);
      else current.add(permKey);
      await put('/settings/role-permissions', { role, permissions: [...current] });
      setSavedNotice(`Updated default permissions for ${ROLE_LABELS[role][lang]}.`);
      toast.success(`Updated permissions for ${ROLE_LABELS[role][lang]}.`);
      setTimeout(() => setSavedNotice(null), 3000);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update role permissions.');
    }
  }

  if (!data) {
    return <Skeleton className="h-72 rounded-2xl" />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-semibold">Settings &amp; Role Permissions</h2>
          <p className="mt-1 text-sm text-muted">
            Company profile, working schedule policies and the global Role → Permission matrix.
          </p>
        </div>
        <Badge tone="gold" className="font-mono">
          System Release · {APP_VERSION}
        </Badge>
      </header>

      {/* 4-Part Capital-V Release Standard Card (V<MAJOR>.<FEATURE>.<IMPROVEMENT>.<FIX>) */}
      <Card className="overflow-hidden p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-2xl font-bold tracking-tight text-ink">{APP_VERSION}</p>
            <p className="mt-0.5 text-xs text-muted">Major . Feature . Improvement . Fix</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="flex flex-col items-center rounded-2xl border border-line/70 bg-canvas/60 px-4 py-2.5 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <span className="font-mono text-2xl font-bold text-orange-500">{APP_VERSION_PARTS.major}</span>
              <span className="mt-1 rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-500">
                Major
              </span>
              <span className="mt-1 text-[10.5px] text-muted">Full Update</span>
            </div>
            <div className="flex flex-col items-center rounded-2xl border border-line/70 bg-canvas/60 px-4 py-2.5 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <span className="font-mono text-2xl font-bold text-emerald-500">{APP_VERSION_PARTS.feature}</span>
              <span className="mt-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                Feature
              </span>
              <span className="mt-1 text-[10.5px] text-muted">New Additions</span>
            </div>
            <div className="flex flex-col items-center rounded-2xl border border-line/70 bg-canvas/60 px-4 py-2.5 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <span className="font-mono text-2xl font-bold text-sky-500">{APP_VERSION_PARTS.improvement}</span>
              <span className="mt-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-500">
                Improvement
              </span>
              <span className="mt-1 text-[10.5px] text-muted">Enhancements</span>
            </div>
            <div className="flex flex-col items-center rounded-2xl border border-line/70 bg-canvas/60 px-4 py-2.5 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <span className="font-mono text-2xl font-bold text-ink">{APP_VERSION_PARTS.fix}</span>
              <span className="mt-1 rounded-full bg-ink/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink dark:bg-white/15">
                Fix
              </span>
              <span className="mt-1 text-[10.5px] text-muted">Bug / Error Fix</span>
            </div>
          </div>
        </div>
      </Card>

      {savedNotice && (
        <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
          {savedNotice}
        </div>
      )}

      <Card>
        <CardHeader
          title="Organization profile & work policy"
          description="Applies across attendance, time tracking and reporting."
        />
        <form onSubmit={saveOrgSettings} className="space-y-4 p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Company name" htmlFor="st-name">
              <Input
                id="st-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Default timezone" htmlFor="st-tz">
              <Select id="st-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Colombo">Asia/Colombo (GMT+05:30)</option>
                <option value="UTC">UTC</option>
                <option value="Europe/London">Europe/London</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Workday start" htmlFor="st-start">
              <Input
                id="st-start"
                type="time"
                value={workDayStart}
                onChange={(e) => setWorkDayStart(e.target.value)}
              />
            </Field>
            <Field label="Workday end" htmlFor="st-end">
              <Input
                id="st-end"
                type="time"
                value={workDayEnd}
                onChange={(e) => setWorkDayEnd(e.target.value)}
              />
            </Field>
            <Field label="Idle timeout (minutes)" htmlFor="st-idle">
              <Input
                id="st-idle"
                type="number"
                min={5}
                max={60}
                value={idleTimeoutMinutes}
                onChange={(e) => setIdleTimeoutMinutes(e.target.value)}
              />
            </Field>
          </div>
          <div className="rounded-2xl border border-line/70 bg-canvas/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink">
                  Office HQ Geofence Zone
                </h4>
                <p className="text-xs text-muted">
                  Coordinates and radius used to verify In-Zone vs Outside-Zone GPS attendance.
                </p>
              </div>
              <Button type="button" size="sm" variant="secondary" onClick={useCurrentGpsForOffice}>
                Use My Current GPS
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Office Latitude" htmlFor="st-lat">
                <Input
                  id="st-lat"
                  type="number"
                  step="any"
                  value={officeLatitude}
                  onChange={(e) => setOfficeLatitude(e.target.value)}
                />
              </Field>
              <Field label="Office Longitude" htmlFor="st-lon">
                <Input
                  id="st-lon"
                  type="number"
                  step="any"
                  value={officeLongitude}
                  onChange={(e) => setOfficeLongitude(e.target.value)}
                />
              </Field>
              <Field label="Geofence Radius (meters)" htmlFor="st-rad">
                <Input
                  id="st-rad"
                  type="number"
                  min={25}
                  max={10000}
                  value={officeRadiusMeters}
                  onChange={(e) => setOfficeRadiusMeters(e.target.value)}
                />
              </Field>
            </div>
            {isSuperAdminReal && (
              <div className="mt-3 border-t border-line/70 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink">
                      Google Maps Live Tracking API Key (Optional · Super Admin)
                    </p>
                    <p className="text-[11.5px] text-muted">
                      Works immediately without a key using Google Maps Live View. Paste a Google Maps JavaScript API key anytime to unlock multi-pin trails &amp; drag-to-pin geofencing.
                    </p>
                  </div>
                  <Badge tone={googleMapsApiKey.trim() ? 'success' : 'gold'}>
                    {googleMapsApiKey.trim() ? 'JS SDK Key Configured' : 'Key-Free Google Maps Active'}
                  </Badge>
                </div>
                <Input
                  id="st-gmaps-key"
                  type="password"
                  autoComplete="off"
                  value={googleMapsApiKey}
                  onChange={(e) => setGoogleMapsApiKey(e.target.value)}
                  placeholder="AIzaSy... (leave blank to use built-in key-free Google Maps)"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit">Save settings</Button>
          </div>
        </form>
      </Card>

      {data.tierAccessMatrix && data.tierAccessMatrix.length > 0 && (
        <Card>
          <CardHeader
            title="6-Tier Enterprise Access Control Matrix"
            description="Role hierarchy and domain access rules across Legal, System, Financials, HR, Projects, and Code & Deployments."
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-canvas/60 uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Tier / Level</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Legal & Governance</th>
                  <th className="px-4 py-3">System & Settings</th>
                  <th className="px-4 py-3">Financials & Payroll</th>
                  <th className="px-4 py-3">HR & Attendance</th>
                  <th className="px-4 py-3">Projects & Tasks</th>
                  <th className="px-4 py-3">Code & Deployments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.tierAccessMatrix.map((row) => (
                  <tr key={row.tier} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-semibold text-ink">{row.tier}</td>
                    <td className="px-4 py-3 font-medium text-gold-strong">{row.roles}</td>
                    <td className="px-4 py-3 text-muted">{row.legalGovernance}</td>
                    <td className="px-4 py-3 text-muted">{row.systemSettings}</td>
                    <td className="px-4 py-3 text-muted">{row.financialsPayroll}</td>
                    <td className="px-4 py-3 text-muted">{row.hrAttendance}</td>
                    <td className="px-4 py-3 text-muted">{row.projectsTasks}</td>
                    <td className="px-4 py-3 text-muted">{row.codeDeployments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Role → Permission Matrix"
          description="Click any cell to grant or revoke a default permission for a role. Super Admin always holds all permissions."
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-canvas/60 uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Permission Key</th>
                {ROLES_ORDER.map((r) => (
                  <th key={r} className="px-4 py-3 text-center">
                    {ROLE_LABELS[r][lang]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.permissionCatalog.map((perm) => (
                <tr key={perm} className="hover:bg-canvas/40">
                  <td className="px-4 py-2.5 font-mono font-medium text-ink">{perm}</td>
                  {ROLES_ORDER.map((role) => {
                    const enabled = data.roleMatrix[role]?.includes(perm);
                    const locked = role === 'SUPER_ADMIN';
                    return (
                      <td key={role} className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => toggleRolePermission(role, perm)}
                          className={cn(
                            'inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors',
                            enabled
                              ? 'border-gold bg-gold/20 text-gold-strong'
                              : 'border-line bg-canvas text-transparent',
                            locked && 'cursor-not-allowed opacity-70',
                          )}
                          aria-label={`${perm} for ${role}`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {(isSuperAdminReal || settingsUser?.role === 'ADMIN') && <AttendanceRulesSettings />}

      {isSuperAdminReal && (
        <>
          <InternSidebarAccess internPermissions={data?.roleMatrix?.INTERN ?? []} />
          <SupabaseHealthGuard />
          <DataManager />
        </>
      )}
    </div>
  );
}

