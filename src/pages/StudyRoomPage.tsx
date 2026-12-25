import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  Globe,
  Headphones,
  Link2,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppState, StudyAlarm, StudySession } from '../types';
import { getOrCreateDeviceId, supabase } from '../utils/supabaseClient';
import {
  addDays,
  formatShortDate,
  getShortWeekdayLabel,
  getTodayKey,
  getWeekDates,
  parseDateKey,
} from '../utils/dateUtils';

interface StudyRoomPageProps {
  state: AppState;
  onLogSession: (session: StudySession) => void;
  onUseStreakFreeze: () => void;
  onAddSubject: (subject: string) => void;
  onRemoveSubject: (subject: string) => void;
  onAddAlarm: (alarm: StudyAlarm) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onToast: (msg: string) => void;
}

type StudyTab = 'rooms' | 'live' | 'strict' | 'stats';
type StatsRange = 'daily' | 'weekly' | 'monthly';

const DEFAULT_BLOCKED_APPS = [
  'Instagram Reels',
  'YouTube Shorts',
  'Snapchat',
  'WhatsApp Status',
  'X / Twitter',
  'Shopping Apps',
];

interface RoomInfo {
  id: string;
  name: string;
  vibe: string;
  defaultMins: number;
  isPublic?: boolean;
}

interface PublicLobbyEntry {
  roomId: string;
  roomName: string;
  defaultMins: number;
  hostName: string;
}

interface LivePeer {
  clientId: string;
  name: string;
  emoji: string;
  goal: string;
  running: boolean;
}

const REWARD_TIERS = [
  { name: 'Seedling', minDays: 1, icon: '🌱' },
  { name: 'Consistent', minDays: 7, icon: '🌸' },
  { name: 'Scholar', minDays: 14, icon: '🎓' },
  { name: 'Luminary', minDays: 30, icon: '👑' },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatHoursMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatStopwatch(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudyRoomPage: React.FC<StudyRoomPageProps> = ({
  state,
  onLogSession,
  onUseStreakFreeze,
  onAddSubject,
  onRemoveSubject,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onToast,
}) => {
  const [alarmTime, setAlarmTime] = useState('16:00');
  const [alarmLabel, setAlarmLabel] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomMins, setNewRoomMins] = useState<number>(50);
  const [newRoomVisibility, setNewRoomVisibility] = useState<'public' | 'private'>('public');
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [livePeers, setLivePeers] = useState<LivePeer[]>([]);
  const [publicRooms, setPublicRooms] = useState<(PublicLobbyEntry & { count: number })[]>([]);
  const todayKey = getTodayKey();
  const [activeTab, setActiveTab] = useState<StudyTab>('rooms');
  const [statsRange, setStatsRange] = useState<StatsRange>('daily');
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, -1 = last week, etc.

  // Dedicated Quick Live Study Session (Stopwatch)
  const [liveSessionOn, setLiveSessionOn] = useState(false);
  const [livePaused, setLivePaused] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [liveSubject, setLiveSubject] = useState('General');
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');

  // Strict Mode (Anti-Distraction Study Lock)
  const [blockedApps, setBlockedApps] = useState<string[]>(DEFAULT_BLOCKED_APPS);
  const [activeBlockedApps, setActiveBlockedApps] = useState<string[]>([
    'Instagram Reels',
    'YouTube Shorts',
    'Snapchat',
  ]);
  const [customBlockInput, setCustomBlockInput] = useState('');
  const [strictMins, setStrictMins] = useState(45);
  const [strictActive, setStrictActive] = useState(false);
  const [strictSecondsLeft, setStrictSecondsLeft] = useState(45 * 60);
  const [distractionAttempts, setDistractionAttempts] = useState(0);
  const [showUnlockChallenge, setShowUnlockChallenge] = useState(false);
  const [unlockPhrase, setUnlockPhrase] = useState('');

  // Pomodoro Room state
  const [activeRoom, setActiveRoom] = useState<RoomInfo | null>(null);
  const [durationMins, setDurationMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionGoal, setSessionGoal] = useState('');
  const [ambientOn, setAmbientOn] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseNodeRef = useRef<AudioNode | null>(null);

  const stopAmbient = () => {
    try {
      noiseNodeRef.current?.disconnect();
      audioCtxRef.current?.close();
    } catch {
      // ignore
    }
    noiseNodeRef.current = null;
    audioCtxRef.current = null;
    setAmbientOn(false);
  };

  const toggleAmbient = () => {
    if (ambientOn) {
      stopAmbient();
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const bufferSize = 2 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 0.28;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0.14;
      whiteNoise.connect(gain);
      gain.connect(ctx.destination);
      whiteNoise.start(0);

      audioCtxRef.current = ctx;
      noiseNodeRef.current = whiteNoise;
      setAmbientOn(true);
      onToast('Soft Rain ambient sound enabled 🌧️');
    } catch {
      onToast('Ambient audio unavailable in this browser');
    }
  };

  useEffect(() => {
    return () => stopAmbient();
  }, []);

  // Live Study Session Stopwatch tick
  useEffect(() => {
    if (!liveSessionOn || livePaused) return;
    const id = window.setInterval(() => {
      setLiveSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [liveSessionOn, livePaused]);

  // Room Pomodoro Timer tick
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          completeRoomSession(durationMins);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, durationMins, activeRoom, sessionGoal]);

  // Strict Mode countdown + tab-switch distraction detector
  useEffect(() => {
    if (!strictActive) return;

    const timer = window.setInterval(() => {
      setStrictSecondsLeft((prev) => {
        if (prev <= 1) {
          setStrictActive(false);
          setShowUnlockChallenge(false);
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          onLogSession({
            id: 'st-strict-' + Date.now(),
            roomId: 'strict-mode',
            roomName: 'Strict Mode Lock',
            date: getTodayKey(),
            minutes: strictMins,
            goal: liveSubject.trim() || 'Strict Deep Focus',
            completedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          });
          onToast(`Strict Mode complete! ${strictMins}m logged with pride 🔥`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleVisibility = () => {
      if (document.hidden) {
        setDistractionAttempts((n) => n + 1);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('BloomSpace Strict Mode 🔒', {
            body: 'Come back! Stay away from Reels, Shorts & distracting apps until your timer ends.',
          });
        }
      } else {
        onToast('Welcome back! Stay locked in — distractions blocked 🛡️');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [strictActive, strictMins, liveSubject]);

  const handleStartStrictMode = () => {
    setStrictSecondsLeft(strictMins * 60);
    setDistractionAttempts(0);
    setShowUnlockChallenge(false);
    setUnlockPhrase('');
    setStrictActive(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
    onToast('Strict Mode ON 🔒 Distractions shielded!');
  };

  const handleToggleBlockedApp = (appName: string) => {
    setActiveBlockedApps((prev) =>
      prev.includes(appName) ? prev.filter((a) => a !== appName) : [...prev, appName]
    );
  };

  const handleConfirmEarlyUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (unlockPhrase.trim().toLowerCase() !== 'i choose focus') {
      onToast('Type "I choose focus" to unlock early');
      return;
    }
    const elapsedMins = Math.floor((strictMins * 60 - strictSecondsLeft) / 60);
    setStrictActive(false);
    setShowUnlockChallenge(false);
    setUnlockPhrase('');
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (elapsedMins >= 1) {
      onLogSession({
        id: 'st-strict-' + Date.now(),
        roomId: 'strict-mode',
        roomName: 'Strict Mode Lock',
        date: getTodayKey(),
        minutes: elapsedMins,
        goal: liveSubject.trim() || 'Strict Deep Focus',
        completedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      onToast(`Strict Mode ended early · Saved ${elapsedMins}m`);
    } else {
      onToast('Strict Mode ended');
    }
  };

  const handleStartLiveSession = () => {
    setLiveSessionOn(true);
    setLivePaused(false);
    setLiveSeconds(0);
    setActiveTab('live');
    onToast('Study Session started! Stay focused ✨');
  };

  const handleStopAndSaveLiveSession = () => {
    setLiveSessionOn(false);
    setLivePaused(false);
    stopAmbient();
    if (liveSeconds < 60) {
      setLiveSeconds(0);
      onToast('Session under 1 min — not logged');
      return;
    }
    const mins = Math.round(liveSeconds / 60);
    const now = new Date();
    onLogSession({
      id: 'st-live-' + Date.now(),
      roomId: 'solo-live',
      roomName: 'Live Focus Session',
      date: todayKey,
      minutes: mins,
      goal: liveSubject.trim() || 'Focused Study',
      completedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    setLiveSeconds(0);
    setActiveTab('stats');
    onToast(`Saved ${formatHoursMinutes(mins)} to your Study Stats 🔥`);
  };

  const completeRoomSession = (mins: number) => {
    if (!activeRoom || mins < 1) return;
    const now = new Date();
    onLogSession({
      id: 'st-' + Date.now(),
      roomId: activeRoom.id,
      roomName: activeRoom.name,
      date: todayKey,
      minutes: mins,
      goal: sessionGoal.trim() || 'Focused Study',
      completedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    onToast(`Logged ${mins}m focus session! Streak updated 🔥`);
  };

  const enterRoom = (room: RoomInfo) => {
    setActiveRoom(room);
    setDurationMins(room.defaultMins);
    setSecondsLeft(room.defaultMins * 60);
    setRunning(false);
  };

  const leaveRoom = () => {
    setRunning(false);
    stopAmbient();
    setActiveRoom(null);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // STATS COMPUTATIONS (Daily, Weekly, Monthly)
  const stats = useMemo(() => {
    const sessions = state.study.sessions;
    const todayMins = sessions
      .filter((s) => s.date === todayKey)
      .reduce((acc, s) => acc + s.minutes, 0);

    // Daily: last 7 days
    const dailySeries = Array.from({ length: 7 }, (_, i) => {
      const dKey = addDays(todayKey, i - 6);
      const mins = sessions
        .filter((s) => s.date === dKey)
        .reduce((acc, s) => acc + s.minutes, 0);
      return {
        key: dKey,
        label: getShortWeekdayLabel(dKey),
        minutes: mins,
        hours: Number((mins / 60).toFixed(1)),
      };
    });
    const last7Total = dailySeries.reduce((a, b) => a + b.minutes, 0);

    // Focus To-Do style Weekly Report (Mon-Sun for selected weekOffset)
    const weekAnchor = addDays(todayKey, weekOffset * 7);
    const selectedWeekDates = getWeekDates(weekAnchor);
    const prevWeekDates = getWeekDates(addDays(weekAnchor, -7));

    const focusToDoWeekDays = selectedWeekDates.map((dKey) => {
      const mins = sessions
        .filter((s) => s.date === dKey)
        .reduce((acc, s) => acc + s.minutes, 0);
      return {
        key: dKey,
        label: getShortWeekdayLabel(dKey),
        isToday: dKey === todayKey,
        minutes: mins,
      };
    });

    const selectedWeekTotal = focusToDoWeekDays.reduce((a, b) => a + b.minutes, 0);
    const prevWeekTotal = prevWeekDates.reduce((acc, dKey) => {
      return acc + sessions.filter((s) => s.date === dKey).reduce((a, s) => a + s.minutes, 0);
    }, 0);
    const activeWeekDaysCount = focusToDoWeekDays.filter((d) => d.minutes > 0).length;
    const weeklyDailyAvg = Math.round(selectedWeekTotal / 7);
    const bestWeekDay = focusToDoWeekDays.reduce(
      (best, cur) => (cur.minutes > best.minutes ? cur : best),
      focusToDoWeekDays[0]
    );
    const weekDiffPct =
      prevWeekTotal > 0
        ? Math.round(((selectedWeekTotal - prevWeekTotal) / prevWeekTotal) * 100)
        : null;

    // Weekly Subject Distribution for Donut Chart
    const weekStart = selectedWeekDates[0];
    const weekEnd = selectedWeekDates[6];
    const weekSessions = sessions.filter((s) => s.date >= weekStart && s.date <= weekEnd);
    const weekBySubjectMap = new Map<string, number>();
    for (const s of weekSessions) {
      weekBySubjectMap.set(s.goal, (weekBySubjectMap.get(s.goal) ?? 0) + s.minutes);
    }
    const DONUT_COLORS = ['#ff6b6b', '#667eea', '#22c55e', '#f59e0b', '#e87fa5'];
    const weeklyDistribution = Array.from(weekBySubjectMap.entries())
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 5)
      .map((item, idx) => ({
        ...item,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        pct: selectedWeekTotal > 0 ? Math.round((item.minutes / selectedWeekTotal) * 100) : 0,
      }));

    // Monthly: Jan - Dec of current year
    const currentYear = parseDateKey(todayKey).getFullYear();
    const monthlySeries = MONTHS_SHORT.map((label, mIdx) => {
      const prefix = `${currentYear}-${String(mIdx + 1).padStart(2, '0')}`;
      const mins = sessions
        .filter((s) => s.date.startsWith(prefix))
        .reduce((acc, s) => acc + s.minutes, 0);
      return {
        key: prefix,
        label,
        minutes: mins,
        hours: Number((mins / 60).toFixed(1)),
      };
    });
    const yearTotal = monthlySeries.reduce((a, b) => a + b.minutes, 0);

    // Subject breakdown (All-time)
    const byGoal = new Map<string, number>();
    for (const s of sessions) {
      byGoal.set(s.goal, (byGoal.get(s.goal) ?? 0) + s.minutes);
    }
    const topSubjects = Array.from(byGoal.entries())
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 4);

    return {
      todayMins,
      last7Total,
      yearTotal,
      dailySeries,
      monthlySeries,
      topSubjects,
      focusToDoWeek: {
        rangeLabel: `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`,
        days: focusToDoWeekDays,
        totalMins: selectedWeekTotal,
        dailyAvgMins: weeklyDailyAvg,
        activeDays: activeWeekDaysCount,
        bestDay: bestWeekDay,
        diffPct: weekDiffPct,
        distribution: weeklyDistribution,
      },
    };
  }, [state.study.sessions, todayKey, weekOffset]);

  const activeSeries =
    statsRange === 'daily' ? stats.dailySeries : stats.monthlySeries;

  const activeTotalMins =
    statsRange === 'daily'
      ? stats.last7Total
      : statsRange === 'weekly'
      ? stats.focusToDoWeek.totalMins
      : stats.yearTotal;

  const monthlyStreakPct = Math.min(100, Math.round((state.study.dailyStreak / 30) * 100));

  // Auto-join friend's study room if opened via ?room=... invite link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim();
    if (code) {
      const rName = params.get('name')?.trim() || `Study Room (${code})`;
      const rMins = Math.max(5, Math.min(180, Number(params.get('mins')) || 50));
      setActiveRoom({ id: code, name: rName, vibe: `${rMins}m focus session`, defaultMins: rMins });
      setDurationMins(rMins);
      setSecondsLeft(rMins * 60);
      setActiveTab('rooms');
    }
  }, []);

  // Real Supabase Realtime Presence when inside an invite-link study room
  useEffect(() => {
    if (!activeRoom) {
      setLivePeers([]);
      return;
    }
    const myId = getOrCreateDeviceId();
    const channel = supabase.channel(`bloom-room-${activeRoom.id}`, {
      config: { presence: { key: myId } },
    });

    const syncPeers = () => {
      const presenceState = channel.presenceState<LivePeer>();
      const others: LivePeer[] = [];
      Object.entries(presenceState).forEach(([key, list]) => {
        if (key !== myId && list && list.length > 0) {
          others.push(list[0]);
        }
      });
      setLivePeers(others);
    };

    channel
      .on('presence', { event: 'sync' }, syncPeers)
      .on('presence', { event: 'join' }, syncPeers)
      .on('presence', { event: 'leave' }, syncPeers)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            clientId: myId,
            name: state.settings.profile.name || 'Friend',
            emoji: state.settings.profile.avatarEmoji || '🌸',
            goal: sessionGoal || 'Focusing',
            running,
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeRoom?.id, running, sessionGoal, state.settings.profile.name, state.settings.profile.avatarEmoji]);

  // Shared Supabase Realtime Public Lobby (discovers real live Public rooms & broadcasts yours if Public)
  useEffect(() => {
    const myId = getOrCreateDeviceId();
    const lobby = supabase.channel('bloom-public-lobby', {
      config: { presence: { key: myId } },
    });

    const syncLobby = () => {
      const pres = lobby.presenceState<PublicLobbyEntry>();
      const byRoom = new Map<string, PublicLobbyEntry & { count: number }>();
      Object.values(pres).forEach((entries) => {
        entries.forEach((entry) => {
          if (!entry?.roomId) return;
          const prev = byRoom.get(entry.roomId);
          if (prev) {
            prev.count += 1;
          } else {
            byRoom.set(entry.roomId, { ...entry, count: 1 });
          }
        });
      });
      setPublicRooms(Array.from(byRoom.values()));
    };

    lobby
      .on('presence', { event: 'sync' }, syncLobby)
      .on('presence', { event: 'join' }, syncLobby)
      .on('presence', { event: 'leave' }, syncLobby)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && activeRoom?.isPublic) {
          await lobby.track({
            roomId: activeRoom.id,
            roomName: activeRoom.name,
            defaultMins: activeRoom.defaultMins,
            hostName: state.settings.profile.name || 'Student',
          });
        }
      });

    return () => {
      supabase.removeChannel(lobby);
    };
  }, [activeRoom?.id, activeRoom?.isPublic, activeRoom?.name, activeRoom?.defaultMins, state.settings.profile.name]);

  const buildInviteLink = (room: RoomInfo) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const q = new URLSearchParams({
      room: room.id,
      name: room.name,
      mins: String(room.defaultMins),
    });
    return `${base}?${q.toString()}`;
  };

  const handleShareRoomInvite = async (room: RoomInfo) => {
    const url = buildInviteLink(room);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join my BloomSpace Study Room: ${room.name}`,
          text: `Study with me in "${room.name}" on BloomSpace!`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      onToast('Invite link copied! Share it with friends 🔗');
    } catch {
      onToast(`Room code: ${room.id}`);
    }
  };

  const handleCreateCustomRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newRoomName.trim() || 'My Study Room';
    const code = 'bloom-' + Math.random().toString(36).slice(2, 6);
    const isPub = newRoomVisibility === 'public';
    const room: RoomInfo = {
      id: code,
      name: cleanName,
      vibe: `${newRoomMins}m focus session`,
      defaultMins: newRoomMins,
      isPublic: isPub,
    };
    setNewRoomName('');
    enterRoom(room);
    onToast(
      isPub
        ? 'Public Room is live 🌐 Anyone can join or use your invite link!'
        : 'Private Room created 🔒 Share the invite link with friends!'
    );
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinRoomInput.trim();
    if (!raw) return;
    let code = raw;
    let rName = `Study Room (${raw})`;
    let rMins = 50;
    try {
      if (raw.includes('http')) {
        const u = new URL(raw);
        code = u.searchParams.get('room') || raw;
        rName = u.searchParams.get('name') || `Study Room (${code})`;
        rMins = Math.max(5, Math.min(180, Number(u.searchParams.get('mins')) || 50));
      }
    } catch {
      // treat as plain code
    }
    setJoinRoomInput('');
    enterRoom({ id: code, name: rName, vibe: `${rMins}m focus session`, defaultMins: rMins });
  };

  // INSIDE A POMODORO STUDY ROOM
  if (activeRoom) {
    const elapsedMins = Math.max(1, Math.round((durationMins * 60 - secondsLeft) / 60));

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button className="btn-soft" onClick={leaveRoom} style={{ padding: '7px 12px' }}>
            <ArrowLeft size={15} /> Leave
          </button>
          <button
            className="btn-primary"
            onClick={() => handleShareRoomInvite(activeRoom)}
            style={{ padding: '7px 12px', fontSize: '0.76rem', borderRadius: 999 }}
          >
            <Share2 size={14} /> Invite Friend
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', fontSize: '0.74rem' }}>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
            {activeRoom.isPublic ? '🌐 Public' : '🔒 Private'} · Code: <b>{activeRoom.id}</b>
          </span>
          <span style={{ color: '#22c55e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e' }} />
            {livePeers.length + 1} live in room
          </span>
        </div>

        <div className="card" style={{ textAlign: 'center', padding: '20px 16px' }}>
          <div
            style={{
              fontSize: '0.78rem',
              fontWeight: 700,
              color: 'var(--accent-primary)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            {activeRoom.name}
          </div>

          <div
            style={{
              fontSize: '3.2rem',
              fontWeight: 800,
              letterSpacing: '0.03em',
              margin: '10px 0 8px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatTimer(secondsLeft)}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 14 }}>
            {[15, 25, 45, 50].map((m) => (
              <button
                key={m}
                className={`pill-chip ${durationMins === m ? 'active' : ''}`}
                style={{ padding: '5px 11px', fontSize: '0.75rem' }}
                onClick={() => {
                  setRunning(false);
                  setDurationMins(m);
                  setSecondsLeft(m * 60);
                }}
              >
                {m}m
              </button>
            ))}
          </div>

          <input
            className="input-field"
            value={sessionGoal}
            onChange={(e) => setSessionGoal(e.target.value)}
            placeholder="Your focus goal for this session..."
            style={{ textAlign: 'center', marginBottom: 14, fontSize: '0.84rem' }}
          />

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
            <button className="btn-primary" style={{ flex: 1 }} onClick={() => setRunning((r) => !r)}>
              {running ? <Pause size={17} /> : <Play size={17} />}
              {running ? 'Pause Focus' : 'Start Focus'}
            </button>
            <button
              className="btn-soft"
              title="Reset timer"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(durationMins * 60);
              }}
            >
              <RotateCcw size={16} />
            </button>
            <button
              className="btn-soft"
              title="Ambient Rain Sound"
              onClick={toggleAmbient}
              style={{ color: ambientOn ? 'var(--accent-primary)' : undefined }}
            >
              {ambientOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>

          {secondsLeft < durationMins * 60 && (
            <button
              className="btn-soft"
              style={{ width: '100%', marginTop: 10, fontSize: '0.78rem' }}
              onClick={() => {
                setRunning(false);
                completeRoomSession(elapsedMins);
                setSecondsLeft(durationMins * 60);
              }}
            >
              Finish & Save {elapsedMins}m to Study Stats 🔥
            </button>
          )}
        </div>

        <div>
          <div className="section-title" style={{ marginTop: 2 }}>
            In This Room ({livePeers.length + 1})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: livePeers.length > 0 ? '1fr 1fr' : '1fr', gap: 8 }}>
            <div className="card" style={{ padding: 12, border: '1.5px solid var(--accent-primary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '1.35rem' }}>{state.settings.profile.avatarEmoji}</span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: running ? '#22c55e' : 'var(--text-muted)',
                  }}
                >
                  {running ? 'FOCUSING' : 'READY'}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', marginTop: 6 }}>
                {state.settings.profile.name || 'You'}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {sessionGoal || 'Focus Session'}
              </div>
            </div>

            {livePeers.map((peer) => (
              <div key={peer.clientId} className="card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '1.35rem' }}>{peer.emoji}</span>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: peer.running ? '#22c55e' : 'var(--text-muted)' }}>
                    {peer.running ? 'FOCUSING' : 'READY'}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', marginTop: 6 }}>{peer.name}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{peer.goal}</div>
              </div>
            ))}
          </div>
          {livePeers.length === 0 && (
            <button
              type="button"
              className="btn-soft"
              onClick={() => handleShareRoomInvite(activeRoom)}
              style={{ width: '100%', marginTop: 8, fontSize: '0.76rem' }}
            >
              <Copy size={13} /> Copy Invite Link to Study With Friends
            </button>
          )}
        </div>
      </div>
    );
  }

  // MAIN STUDY HUB (Rooms | Focus Timer | Strict Mode | Statistics)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
      {/* STRICT MODE FULL-SCREEN LOCK OVERLAY */}
      {strictActive && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 80,
            background: 'linear-gradient(160deg, #0f172a 0%, #1e1b4b 55%, #111827 100%)',
            color: '#f8fafc',
            padding: '28px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            textAlign: 'center',
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(239, 68, 68, 0.2)',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                color: '#fca5a5',
                padding: '6px 13px',
                borderRadius: 999,
                fontSize: '0.74rem',
                fontWeight: 700,
              }}
            >
              <Lock size={13} /> STRICT STUDY MODE ACTIVE
            </div>
            <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginTop: 10 }}>
              Focusing on <b>{liveSubject || 'General Study'}</b>
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: '3.6rem',
                fontWeight: 800,
                letterSpacing: '0.04em',
                fontVariantNumeric: 'tabular-nums',
                color: '#ffffff',
              }}
            >
              {formatStopwatch(strictSecondsLeft)}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 6 }}>
              Reels, Shorts & {activeBlockedApps.length} distracting apps shielded
            </div>

            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginTop: 16 }}>
              {activeBlockedApps.map((app) => (
                <span
                  key={app}
                  style={{
                    fontSize: '0.7rem',
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    color: '#e2e8f0',
                  }}
                >
                  🚫 {app}
                </span>
              ))}
            </div>

            {distractionAttempts > 0 && (
              <div
                style={{
                  marginTop: 16,
                  background: 'rgba(245, 158, 11, 0.16)',
                  border: '1px solid rgba(251, 191, 36, 0.4)',
                  color: '#fde68a',
                  padding: '8px 12px',
                  borderRadius: 12,
                  fontSize: '0.76rem',
                  fontWeight: 600,
                }}
              >
                ⚠️ {distractionAttempts} tab-switch distraction attempt{distractionAttempts > 1 ? 's' : ''} caught — stay locked in!
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              className="btn-soft"
              style={{
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
              onClick={toggleAmbient}
            >
              {ambientOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              {ambientOn ? 'Soft Rain Sound: ON' : 'Turn On Soft Rain Sound'}
            </button>

            {!showUnlockChallenge ? (
              <button
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#94a3b8',
                  borderRadius: 12,
                  padding: '10px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
                onClick={() => setShowUnlockChallenge(true)}
              >
                Emergency Unlock Early
              </button>
            ) : (
              <form
                onSubmit={handleConfirmEarlyUnlock}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  borderRadius: 16,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                  Are you sure you want to break focus? Type <b>I choose focus</b> to exit:
                </div>
                <input
                  className="input-field"
                  style={{ background: '#1e293b', color: '#fff', borderColor: '#475569' }}
                  placeholder='Type "I choose focus"'
                  value={unlockPhrase}
                  onChange={(e) => setUnlockPhrase(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ flex: 1, fontSize: '0.78rem' }}
                    onClick={() => setShowUnlockChallenge(false)}
                  >
                    Stay Locked In 💪
                  </button>
                  <button
                    type="submit"
                    className="btn-soft"
                    style={{ background: '#334155', color: '#fca5a5', border: 'none', fontSize: '0.78rem' }}
                  >
                    Unlock
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Top Segmented Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          border: '1.5px solid var(--border-subtle)',
          borderRadius: 14,
          overflow: 'hidden',
          background: 'var(--bg-surface)',
        }}
      >
        {(
          [
            ['rooms', 'Rooms'],
            ['live', liveSessionOn ? '● Focus' : 'Timer'],
            ['strict', 'Strict'],
            ['stats', 'Stats'],
          ] as [StudyTab, string][]
        ).map(([id, label]) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              style={{
                border: 'none',
                borderRight: id !== 'stats' ? '1px solid var(--border-subtle)' : 'none',
                padding: '9px 4px',
                background: active ? 'var(--accent-primary)' : 'transparent',
                color: active ? '#ffffff' : 'var(--text-primary)',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Separate Quick-Start / Live Study Session Banner (always 1-tap away!) */}
      {!liveSessionOn ? (
        <button
          onClick={handleStartLiveSession}
          className="card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 15px',
            border: '1.5px solid var(--accent-primary)',
            background: 'linear-gradient(135deg, var(--bg-surface) 0%, var(--accent-soft) 100%)',
            cursor: 'pointer',
            textAlign: 'left',
            fontFamily: 'inherit',
            color: 'var(--text-primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: 'var(--accent-primary)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Play size={18} fill="#fff" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Start Study Session</div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                Tracks focus time & updates Daily / Weekly / Monthly stats
              </div>
            </div>
          </div>
          <Clock size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
        </button>
      ) : (
        activeTab !== 'live' && (
          <div
            className="card"
            onClick={() => setActiveTab('live')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '11px 14px',
              border: '1.5px solid #22c55e',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#22c55e' }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                  Focusing: {liveSubject || 'Study Session'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  Tap to open timer or save session
                </div>
              </div>
            </div>
            <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#22c55e' }}>
              {formatStopwatch(liveSeconds)}
            </span>
          </div>
        )
      )}

      {/* TAB 1: ROOMS LOBBY */}
      {activeTab === 'rooms' && (
        <>
          <div className="card" style={{ padding: '15px 15px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '10px 6px' }}>
                <Flame size={18} style={{ color: '#f97316' }} />
                <div style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: 2 }}>{state.study.dailyStreak}d</div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Current Streak</div>
              </div>
              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '10px 6px' }}>
                <Shield size={18} style={{ color: '#3b82f6' }} />
                <div style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: 2 }}>{state.study.streakFreezesLeft}</div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Streak Shields</div>
              </div>
              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '10px 6px' }}>
                <Headphones size={18} style={{ color: 'var(--accent-primary)' }} />
                <div style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: 2 }}>{formatHoursMinutes(stats.todayMins)}</div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Today</div>
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 600, marginBottom: 5 }}>
                <span>Monthly Streak Reward</span>
                <span style={{ color: 'var(--accent-primary)' }}>{state.study.dailyStreak} / 30 days</span>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${monthlyStreakPct}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #e87fa5, #667eea)',
                    borderRadius: 999,
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 10 }}>
              {REWARD_TIERS.map((tier) => {
                const unlocked = state.study.bestStreak >= tier.minDays || state.study.dailyStreak >= tier.minDays;
                return (
                  <span
                    key={tier.name}
                    style={{
                      fontSize: '0.7rem',
                      padding: '3px 7px',
                      borderRadius: 999,
                      background: unlocked ? 'var(--accent-soft)' : 'var(--bg-surface-soft)',
                      opacity: unlocked ? 1 : 0.45,
                      fontWeight: 600,
                    }}
                  >
                    {tier.icon} {tier.name}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Create Your Own Study Room + Invite Friends via Link */}
          <div className="card" style={{ padding: '15px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 800, fontSize: '0.92rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={16} style={{ color: 'var(--accent-primary)' }} /> Create a Study Room
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Start your own live focus room and share the invite link so friends can join and study with you in real time.
            </div>
            <form onSubmit={handleCreateCustomRoom} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="input-field"
                placeholder="Room name (optional)..."
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {[25, 45, 50, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`pill-chip ${newRoomMins === m ? 'active' : ''}`}
                    style={{ flex: 1, padding: '6px 4px', fontSize: '0.74rem', textAlign: 'center' }}
                    onClick={() => setNewRoomMins(m)}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                <button
                  type="button"
                  className={`pill-chip ${newRoomVisibility === 'public' ? 'active' : ''}`}
                  style={{ padding: '7px 8px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                  onClick={() => setNewRoomVisibility('public')}
                >
                  <Globe size={13} /> Public Room
                </button>
                <button
                  type="button"
                  className={`pill-chip ${newRoomVisibility === 'private' ? 'active' : ''}`}
                  style={{ padding: '7px 8px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                  onClick={() => setNewRoomVisibility('private')}
                >
                  <Lock size={13} /> Private (Invite Only)
                </button>
              </div>
              <button type="submit" className="btn-primary">
                <Plus size={15} /> Create {newRoomVisibility === 'public' ? 'Public' : 'Private'} Room
              </button>
            </form>
          </div>

          {/* Live Public Rooms (Real-time via Supabase Lobby — zero fake rooms!) */}
          <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 800, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Globe size={15} style={{ color: '#22c55e' }} /> Live Public Rooms
              </span>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#22c55e' }}>
                {publicRooms.length} live
              </span>
            </div>
            {publicRooms.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textAlign: 'center', padding: '6px 0' }}>
                No live public rooms right now — create a Public Room above to start one!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {publicRooms.map((r) => (
                  <div
                    key={r.roomId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 14,
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{r.roomName}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        Hosted by {r.hostName} · {r.defaultMins}m ·{' '}
                        <span style={{ color: '#22c55e', fontWeight: 700 }}>{r.count} live</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '7px 13px', fontSize: '0.76rem' }}
                      onClick={() =>
                        enterRoom({
                          id: r.roomId,
                          name: r.roomName,
                          vibe: `${r.defaultMins}m focus session`,
                          defaultMins: r.defaultMins,
                          isPublic: true,
                        })
                      }
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Join a Friend's Room via Link or Code */}
          <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Link2 size={15} style={{ color: 'var(--accent-primary)' }} /> Join a Friend's Room
            </div>
            <form onSubmit={handleJoinByCode} style={{ display: 'flex', gap: 6 }}>
              <input
                className="input-field"
                style={{ padding: '8px 10px', fontSize: '0.8rem' }}
                placeholder="Paste invite link or room code..."
                value={joinRoomInput}
                onChange={(e) => setJoinRoomInput(e.target.value)}
                required
              />
              <button type="submit" className="btn-primary" style={{ padding: '8px 14px', fontSize: '0.78rem' }}>
                Join
              </button>
            </form>
          </div>
        </>
      )}

      {/* TAB 2: DEDICATED LIVE FOCUS SESSION STOPWATCH */}
      {activeTab === 'live' && (
        <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            {liveSessionOn ? (livePaused ? 'Session Paused' : 'Live Study Session Active') : 'Ready to Focus'}
          </div>

          <div
            style={{
              fontSize: '2.9rem',
              fontWeight: 800,
              margin: '12px 0',
              fontVariantNumeric: 'tabular-nums',
              color: liveSessionOn && !livePaused ? '#22c55e' : 'var(--text-primary)',
            }}
          >
            {formatStopwatch(liveSeconds)}
          </div>

          <input
            className="input-field"
            value={liveSubject}
            onChange={(e) => setLiveSubject(e.target.value)}
            placeholder="Session label (default: General)"
            style={{ textAlign: 'center', marginBottom: 12 }}
          />

          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginBottom: showAddSubject ? 10 : 16 }}>
            {['General', 'Study', 'Revision', 'Project'].map((tag) => (
              <button
                key={tag}
                className={`pill-chip ${liveSubject === tag ? 'active' : ''}`}
                style={{ fontSize: '0.72rem', padding: '5px 11px' }}
                onClick={() => setLiveSubject(tag)}
              >
                {tag}
              </button>
            ))}
            {(state.study.customSubjects ?? []).map((tag) => (
              <span
                key={tag}
                className={`pill-chip ${liveSubject === tag ? 'active' : ''}`}
                style={{
                  fontSize: '0.72rem',
                  padding: '5px 8px 5px 11px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
                onClick={() => setLiveSubject(tag)}
              >
                {tag}
                <X
                  size={12}
                  style={{ cursor: 'pointer', opacity: 0.75 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveSubject(tag);
                    if (liveSubject === tag) setLiveSubject('General');
                  }}
                />
              </span>
            ))}
            <button
              className="pill-chip"
              style={{
                fontSize: '0.72rem',
                padding: '5px 10px',
                border: '1px dashed var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              onClick={() => setShowAddSubject((s) => !s)}
            >
              <Plus size={12} /> Add Subject
            </button>
          </div>

          {showAddSubject && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              <input
                className="input-field"
                style={{ padding: '7px 10px', fontSize: '0.8rem' }}
                placeholder="Type your subject (optional)..."
                value={newSubjectInput}
                onChange={(e) => setNewSubjectInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSubjectInput.trim()) {
                    e.preventDefault();
                    onAddSubject(newSubjectInput.trim());
                    setLiveSubject(newSubjectInput.trim());
                    setNewSubjectInput('');
                    setShowAddSubject(false);
                    onToast('Subject added ✨');
                  }
                }}
              />
              <button
                className="btn-primary"
                style={{ padding: '7px 12px', fontSize: '0.78rem' }}
                onClick={() => {
                  if (!newSubjectInput.trim()) return;
                  onAddSubject(newSubjectInput.trim());
                  setLiveSubject(newSubjectInput.trim());
                  setNewSubjectInput('');
                  setShowAddSubject(false);
                  onToast('Subject added ✨');
                }}
              >
                Add
              </button>
            </div>
          )}

          {!liveSessionOn ? (
            <button className="btn-primary" style={{ width: '100%' }} onClick={handleStartLiveSession}>
              <Play size={17} fill="#fff" /> Turn On Study Session
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn-soft"
                style={{ flex: 1 }}
                onClick={() => setLivePaused((p) => !p)}
              >
                {livePaused ? <Play size={16} /> : <Pause size={16} />}
                {livePaused ? 'Resume' : 'Pause'}
              </button>
              <button
                className="btn-soft"
                title="Ambient Rain"
                onClick={toggleAmbient}
                style={{ color: ambientOn ? 'var(--accent-primary)' : undefined }}
              >
                {ambientOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              <button
                className="btn-primary"
                style={{ flex: 1.4, background: '#22c55e' }}
                onClick={handleStopAndSaveLiveSession}
              >
                <Square size={14} fill="#fff" /> End & Save
              </button>
            </div>
          )}
        </div>
      )}

      {/* STUDY ALARMS CARD (inside Timer tab) */}
      {activeTab === 'live' && (
        <div className="card" style={{ padding: '14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AlarmClock size={16} style={{ color: 'var(--accent-primary)' }} /> Study Alarms
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Rings with loud sound</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!alarmTime) return;
              onAddAlarm({
                id: 'alm-' + Date.now(),
                time: alarmTime,
                label: alarmLabel.trim() || 'Study Alarm',
                enabled: true,
              });
              setAlarmLabel('');
              onToast(`Alarm set for ${alarmTime} ⏰`);
            }}
            style={{ display: 'grid', gridTemplateColumns: '108px 1fr auto', gap: 6 }}
          >
            <input
              type="time"
              className="input-field"
              style={{ padding: '7px 8px', fontSize: '0.8rem' }}
              value={alarmTime}
              onChange={(e) => setAlarmTime(e.target.value)}
              required
            />
            <input
              className="input-field"
              style={{ padding: '7px 10px', fontSize: '0.8rem' }}
              placeholder="Label (e.g., GMeet, Break)..."
              value={alarmLabel}
              onChange={(e) => setAlarmLabel(e.target.value)}
            />
            <button type="submit" className="btn-primary" style={{ padding: '7px 12px', fontSize: '0.78rem' }}>
              <Plus size={14} />
            </button>
          </form>

          {(state.study.alarms ?? []).length === 0 ? (
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>
              No study alarms yet — set one for classes, GMeets, or break times.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {(state.study.alarms ?? []).map((alm) => (
                <div
                  key={alm.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '9px 11px',
                    borderRadius: 14,
                    background: 'var(--bg-surface-soft)',
                    border: '1px solid var(--border-subtle)',
                    opacity: alm.enabled ? 1 : 0.55,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.94rem', fontVariantNumeric: 'tabular-nums' }}>
                      {alm.time}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{alm.label}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={alm.enabled}
                      onChange={() => onToggleAlarm(alm.id)}
                      style={{ width: 18, height: 18, cursor: 'pointer' }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28, color: 'var(--text-muted)' }}
                      onClick={() => {
                        onDeleteAlarm(alm.id);
                        onToast('Alarm removed');
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STRICT MODE (ANTI-DISTRACTION SHIELD) */}
      {activeTab === 'strict' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            className="card"
            style={{
              padding: '18px 16px',
              background: 'linear-gradient(155deg, var(--bg-surface) 0%, var(--accent-soft) 100%)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 6 }}>
              <ShieldAlert size={22} style={{ color: 'var(--accent-primary)' }} />
              <span style={{ fontWeight: 800, fontSize: '1.02rem' }}>Strict Study Mode</span>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Locks BloomSpace into full-screen deep focus, shields Reels & Shorts, detects tab-switching attempts, and adds an anti-quit lock so you cannot impulsively open distracting apps.
            </p>

            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Lock Duration
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 14 }}>
              {[25, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  className={`pill-chip ${strictMins === m ? 'active' : ''}`}
                  style={{ padding: '8px 4px', fontSize: '0.78rem' }}
                  onClick={() => setStrictMins(m)}
                >
                  {m} min
                </button>
              ))}
            </div>

            <button className="btn-primary" style={{ width: '100%' }} onClick={handleStartStrictMode}>
              <Lock size={16} /> Turn On Strict Mode ({strictMins}m)
            </button>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={16} style={{ color: '#22c55e' }} /> Distractions Shielded ({activeBlockedApps.length})
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {blockedApps.map((app) => {
                const blocked = activeBlockedApps.includes(app);
                return (
                  <button
                    key={app}
                    className={`pill-chip ${blocked ? 'active' : ''}`}
                    style={{ fontSize: '0.74rem', padding: '6px 11px' }}
                    onClick={() => handleToggleBlockedApp(app)}
                  >
                    {blocked ? '🚫 ' : '+ '}
                    {app}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = customBlockInput.trim();
                if (!clean) return;
                if (!blockedApps.includes(clean)) setBlockedApps((p) => [...p, clean]);
                if (!activeBlockedApps.includes(clean)) setActiveBlockedApps((p) => [...p, clean]);
                setCustomBlockInput('');
                onToast(`Added "${clean}" to Strict Mode blocklist 🚫`);
              }}
              style={{ display: 'flex', gap: 6 }}
            >
              <input
                className="input-field"
                style={{ padding: '8px 10px', fontSize: '0.8rem' }}
                placeholder="Add distracting app or site to block..."
                value={customBlockInput}
                onChange={(e) => setCustomBlockInput(e.target.value)}
              />
              <button type="submit" className="btn-soft" style={{ padding: '8px 12px', fontSize: '0.78rem' }}>
                <Plus size={14} /> Add
              </button>
            </form>

            <div
              style={{
                background: 'var(--bg-surface-soft)',
                borderRadius: 12,
                padding: '9px 11px',
                fontSize: '0.71rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.4,
              }}
            >
              <b>Tip for Phone:</b> Because web apps run inside your browser, pair Strict Mode with your phone&apos;s <b>Digital Wellbeing / Focus Mode</b> for full OS-level app locking while BloomSpace tracks your session & catches tab switches!
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STUDYSTREAM-INSPIRED STATISTICS SPACE */}
      {activeTab === 'stats' && (
        <>
          {/* Streak & Shield Overview Card (inspired by StudyStream screenshot) */}
          <div className="card" style={{ padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '11px 6px' }}>
                <Trophy size={18} style={{ color: '#f59e0b' }} />
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>Best Streak</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{state.study.bestStreak}d</div>
                <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#667eea' }}>Top 6%</span>
              </div>

              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '11px 6px' }}>
                <Flame size={18} style={{ color: '#f97316' }} />
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>Current Streak</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{state.study.dailyStreak}d</div>
                <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#22c55e' }}>Active</span>
              </div>

              <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 14, padding: '11px 6px' }}>
                <Clock size={18} style={{ color: 'var(--accent-primary)' }} />
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>All-Time</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{formatHoursMinutes(state.study.totalMinutes)}</div>
                <span style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  {state.study.sessions.length} logs
                </span>
              </div>
            </div>

            {/* StudyStream-style 5 Streak Freeze Shields */}
            <div
              style={{
                background: 'var(--bg-surface-soft)',
                borderRadius: 14,
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                  Streak Freezes ({state.study.streakFreezesLeft} of 5 left)
                </div>
                <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                  {Array.from({ length: 5 }, (_, idx) => {
                    const active = idx < state.study.streakFreezesLeft;
                    return (
                      <div
                        key={idx}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          background: active ? 'rgba(59, 130, 246, 0.2)' : 'var(--border-subtle)',
                          color: active ? '#3b82f6' : 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: active ? 1 : 0.45,
                        }}
                      >
                        <Shield size={14} fill={active ? '#3b82f6' : 'none'} />
                      </div>
                    );
                  })}
                </div>
              </div>
              {state.study.streakFreezesLeft > 0 && (
                <button
                  className="btn-soft"
                  style={{ fontSize: '0.72rem', padding: '7px 10px' }}
                  onClick={() => {
                    onUseStreakFreeze();
                    onToast('Streak Freeze activated for today 🛡️');
                  }}
                >
                  Use Freeze
                </button>
              )}
            </div>
          </div>

          {/* Daily / Weekly / Monthly Chart Card */}
          <div className="card" style={{ padding: '16px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BarChart3 size={18} style={{ color: 'var(--accent-primary)' }} />
                  {formatHoursMinutes(activeTotalMins)}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  spent studying ({statsRange === 'daily' ? 'last 7 days' : statsRange === 'weekly' ? 'last 4 weeks' : 'this year'})
                </div>
              </div>

              {/* Daily / Weekly / Monthly Switcher */}
              <div style={{ display: 'flex', gap: 4 }}>
                {(['daily', 'weekly', 'monthly'] as StatsRange[]).map((r) => (
                  <button
                    key={r}
                    className={`pill-chip ${statsRange === r ? 'active' : ''}`}
                    style={{ padding: '5px 9px', fontSize: '0.7rem' }}
                    onClick={() => setStatsRange(r)}
                  >
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* StudyStream-inspired Line + Dot Chart (Monthly), Focus To-Do Weekly Report, or Daily Bars */}
            {statsRange === 'weekly' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Focus To-Do Week Navigator */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'var(--bg-surface-soft)',
                    borderRadius: 12,
                    padding: '6px 10px',
                  }}
                >
                  <button
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={() => setWeekOffset((w) => w - 1)}
                    aria-label="Previous week"
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                      {weekOffset === 0 ? 'This Week' : weekOffset === -1 ? 'Last Week' : `${Math.abs(weekOffset)} Weeks Ago`}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>
                      {stats.focusToDoWeek.rangeLabel}
                    </div>
                  </div>
                  <button
                    className="icon-btn"
                    style={{ width: 28, height: 28, opacity: weekOffset === 0 ? 0.35 : 1 }}
                    disabled={weekOffset === 0}
                    onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
                    aria-label="Next week"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>

                {/* Focus To-Do KPI Strip: Daily Avg, Active Days, Best Day */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, textAlign: 'center' }}>
                  <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 12, padding: '8px 6px' }}>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Daily Avg</div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#ff6b6b', marginTop: 2 }}>
                      {formatHoursMinutes(stats.focusToDoWeek.dailyAvgMins)}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 12, padding: '8px 6px' }}>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Best Day</div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#667eea', marginTop: 2 }}>
                      {stats.focusToDoWeek.bestDay.minutes > 0
                        ? `${stats.focusToDoWeek.bestDay.label} (${formatHoursMinutes(stats.focusToDoWeek.bestDay.minutes)})`
                        : '—'}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 12, padding: '8px 6px' }}>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', fontWeight: 600 }}>vs Last Wk</div>
                    <div
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 800,
                        color:
                          stats.focusToDoWeek.diffPct === null
                            ? 'var(--text-secondary)'
                            : stats.focusToDoWeek.diffPct >= 0
                            ? '#22c55e'
                            : '#ef4444',
                        marginTop: 2,
                      }}
                    >
                      {stats.focusToDoWeek.diffPct === null
                        ? `${stats.focusToDoWeek.activeDays}/7 days`
                        : `${stats.focusToDoWeek.diffPct >= 0 ? '+' : ''}${stats.focusToDoWeek.diffPct}%`}
                    </div>
                  </div>
                </div>

                {/* Focus To-Do Mon-Sun Bar Chart with Dotted Goal Line */}
                {(() => {
                  const goalMins = state.study.dailyGoalMinutes || 90;
                  const maxVal = Math.max(goalMins, ...stats.focusToDoWeek.days.map((d) => d.minutes), 60);
                  const goalBottomPct = Math.round((goalMins / maxVal) * 100);

                  return (
                    <div style={{ position: 'relative', paddingTop: 18 }}>
                      {/* Dashed Daily Goal Line */}
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 24 + (goalBottomPct / 100) * 104,
                          borderTop: '1.5px dashed rgba(255, 107, 107, 0.5)',
                          pointerEvents: 'none',
                          display: 'flex',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.58rem',
                            fontWeight: 700,
                            color: '#ff6b6b',
                            background: 'var(--bg-surface)',
                            padding: '0 4px',
                            marginTop: -8,
                          }}
                        >
                          Goal {formatHoursMinutes(goalMins)}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 7, alignItems: 'end', height: 140 }}>
                        {stats.focusToDoWeek.days.map((d) => {
                          const barPx = d.minutes > 0 ? Math.max(10, Math.round((d.minutes / maxVal) * 104)) : 4;
                          const hitGoal = d.minutes >= goalMins;

                          return (
                            <div
                              key={d.key}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                height: '100%',
                                gap: 5,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '0.6rem',
                                  fontWeight: 700,
                                  color: d.minutes > 0 ? (hitGoal ? '#22c55e' : '#ff6b6b') : 'var(--text-muted)',
                                }}
                              >
                                {d.minutes > 0 ? formatHoursMinutes(d.minutes) : ''}
                              </span>
                              <div
                                style={{
                                  width: '100%',
                                  maxWidth: 26,
                                  height: 104,
                                  background: 'var(--bg-surface-soft)',
                                  borderRadius: 9,
                                  display: 'flex',
                                  alignItems: 'flex-end',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    width: '100%',
                                    height: barPx,
                                    borderRadius: 9,
                                    background:
                                      d.minutes === 0
                                        ? 'var(--border-subtle)'
                                        : hitGoal
                                        ? 'linear-gradient(180deg, #34d399 0%, #22c55e 100%)'
                                        : 'linear-gradient(180deg, #ff8585 0%, #ff5e7e 100%)',
                                    transition: 'height 0.35s ease',
                                  }}
                                />
                              </div>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: d.isToday ? 800 : 600,
                                  color: d.isToday ? '#ff6b6b' : 'var(--text-secondary)',
                                }}
                              >
                                {d.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Focus To-Do Subject Distribution Donut Chart */}
                <div
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  {(() => {
                    const dist = stats.focusToDoWeek.distribution;
                    let acc = 0;
                    const stops = dist.map((item) => {
                      const start = acc;
                      acc += item.pct;
                      return `${item.color} ${start}% ${acc}%`;
                    });
                    const donutBg =
                      dist.length > 0
                        ? `conic-gradient(${stops.join(', ')}, var(--bg-surface-soft) ${acc}% 100%)`
                        : 'var(--bg-surface-soft)';

                    return (
                      <>
                        <div
                          style={{
                            width: 82,
                            height: 82,
                            borderRadius: '50%',
                            background: donutBg,
                            padding: 15,
                            flexShrink: 0,
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              borderRadius: '50%',
                              background: 'var(--bg-surface)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              textAlign: 'center',
                            }}
                          >
                            {dist.length > 0 ? formatHoursMinutes(stats.focusToDoWeek.totalMins) : '0m'}
                          </div>
                        </div>

                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>Focus Time Distribution</div>
                          {dist.length === 0 ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Log a study session this week to see your subject breakdown!
                            </div>
                          ) : (
                            dist.map((item) => (
                              <div
                                key={item.name}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  fontSize: '0.72rem',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: '50%',
                                      background: item.color,
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {item.name}
                                  </span>
                                </span>
                                <span style={{ fontWeight: 700, color: 'var(--text-secondary)', marginLeft: 6 }}>
                                  {formatHoursMinutes(item.minutes)} ({item.pct}%)
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            ) : statsRange === 'monthly' ? (
              <div style={{ width: '100%', paddingTop: 6 }}>
                {(() => {
                  const maxVal = Math.max(60, ...activeSeries.map((d) => d.minutes));
                  const width = 340;
                  const height = 110;
                  const padX = 14;
                  const padY = 14;
                  const stepX = (width - padX * 2) / (activeSeries.length - 1);
                  const points = activeSeries.map((d, i) => {
                    const x = padX + i * stepX;
                    const y = height - padY - (d.minutes / maxVal) * (height - padY * 2);
                    return { x, y, ...d };
                  });
                  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

                  return (
                    <>
                      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 118, overflow: 'visible' }}>
                        <line
                          x1={padX}
                          y1={height - padY}
                          x2={width - padX}
                          y2={height - padY}
                          stroke="var(--border-subtle)"
                          strokeWidth="1.2"
                        />
                        <polyline
                          fill="none"
                          stroke="#667eea"
                          strokeWidth="2.5"
                          strokeLinejoin="round"
                          points={polyline}
                        />
                        {points.map((p) => (
                          <g key={p.key}>
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={p.minutes > 0 ? 4.5 : 3.2}
                              fill={p.minutes > 0 ? '#e87fa5' : '#ffffff'}
                              stroke="#667eea"
                              strokeWidth="1.8"
                            />
                          </g>
                        ))}
                      </svg>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', textAlign: 'center', marginTop: 2 }}>
                        {activeSeries.map((d) => (
                          <span key={d.key} style={{ fontSize: '0.58rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                            {d.label}
                          </span>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${activeSeries.length}, 1fr)`, gap: 8, alignItems: 'end', height: 132, paddingTop: 14 }}>
                {(() => {
                  const maxVal = Math.max(60, ...activeSeries.map((d) => d.minutes));
                  return activeSeries.map((d) => {
                    const barPct = Math.max(6, Math.round((d.minutes / maxVal) * 100));
                    return (
                      <div key={d.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, height: '100%', justifyContent: 'flex-end' }}>
                        <span style={{ fontSize: '0.62rem', fontWeight: 700, color: d.minutes > 0 ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                          {d.minutes > 0 ? formatHoursMinutes(d.minutes) : '0m'}
                        </span>
                        <div style={{ width: '100%', maxWidth: 28, height: 80, background: 'var(--bg-surface-soft)', borderRadius: 10, display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: '100%',
                              height: `${d.minutes > 0 ? barPct : 4}%`,
                              background: d.minutes > 0 ? 'linear-gradient(180deg, #e87fa5 0%, #667eea 100%)' : 'var(--border-subtle)',
                              borderRadius: 10,
                              transition: 'height 0.3s ease',
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{d.label}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            )}
          </div>

          {/* Subject Breakdown */}
          {stats.topSubjects.length > 0 && (
            <div className="card" style={{ padding: '14px 15px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 10 }}>Focus Time by Subject</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {stats.topSubjects.map((sub) => {
                  const pct = Math.max(
                    8,
                    Math.round((sub.minutes / Math.max(1, state.study.totalMinutes)) * 100)
                  );
                  return (
                    <div key={sub.name}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>
                        <span>{sub.name}</span>
                        <span style={{ color: 'var(--accent-primary)' }}>{formatHoursMinutes(sub.minutes)}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: '#667eea', borderRadius: 999 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent Study Sessions */}
          {state.study.sessions.length > 0 && (
            <div>
              <div className="section-title" style={{ marginTop: 2 }}>
                <Award size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                Saved Focus Sessions
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {state.study.sessions.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="card"
                    style={{
                      padding: '10px 14px',
                      borderRadius: 16,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{s.goal}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {s.roomName} · {s.date} · {s.completedAt}
                      </div>
                    </div>
                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--accent-primary)' }}>
                      +{formatHoursMinutes(s.minutes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
