import React, { useRef, useState } from 'react';
import {
  Bell,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  Plus,
  RotateCcw,
  Type,
  Upload,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { AppSettings, AppState, FontId, ThemeId } from '../types';
import { ALL_QUOTE_CATEGORIES, BONUS_QUOTE_CATEGORIES } from '../data/initialData';
import { pullFromGitHubGist, pushToGitHubGist } from '../utils/githubSync';
import { ALARM_TONES, AlarmToneId, playAlarmTone } from '../utils/alarmSounds';
import { updateCloudPassword } from '../utils/supabaseClient';

interface SettingsPageProps {
  state: AppState;
  cloudEmail: string | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onManualCloudSync: () => void;
  onSignOutCloud: () => void;
  onDeleteCloudData: () => Promise<void>;
  onOpenCloudAuth: () => void;
  onTriggerTestAlarm: () => void;
  onTriggerTestNotif: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdatePeriodPin: (enabled: boolean, pinCode: string) => void;
  onReplaceState: (next: AppState) => void;
  onResetDemo: () => void;
  onToast: (msg: string) => void;
}

const THEME_CARDS: { id: ThemeId; name: string; swatches: [string, string, string] }[] = [
  { id: 'misty-blush', name: 'Misty Blue & Blush', swatches: ['#c8dce4', '#e87fa5', '#7ec8f8'] },
  { id: 'lavender-ivory', name: 'Lavender Ivory', swatches: ['#e6dff0', '#c97fa8', '#c7b4e8'] },
  { id: 'matcha-cream', name: 'Matcha Cream', swatches: ['#d5e2d5', '#d98276', '#9fd1a9'] },
  { id: 'midnight-dark', name: 'Midnight Dark', swatches: ['#121821', '#f08cb0', '#26384f'] },
];

const FONT_OPTIONS: { id: FontId; label: string }[] = [
  { id: 'dm-sans', label: 'DM Sans (Clean)' },
  { id: 'quicksand', label: 'Quicksand (Soft)' },
  { id: 'jakarta', label: 'Jakarta (Crisp)' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  state,
  cloudEmail,
  cloudSyncStatus,
  onManualCloudSync,
  onSignOutCloud,
  onDeleteCloudData,
  onOpenCloudAuth,
  onTriggerTestAlarm,
  onTriggerTestNotif,
  onUpdateSettings,
  onUpdatePeriodPin,
  onReplaceState,
  onResetDemo,
  onToast,
}) => {
  const { settings } = state;
  const [syncBusy, setSyncBusy] = useState(false);
  const [pinCode, setPinCode] = useState(state.period.pinCode);
  const [newTopic, setNewTopic] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPwNew, setShowPwNew] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hiddenTopics = settings.hiddenQuoteCategories ?? [];
  const allTopics = Array.from(
    new Set([
      ...ALL_QUOTE_CATEGORIES,
      ...BONUS_QUOTE_CATEGORIES,
      ...(settings.customCategories ?? []),
    ])
  ).filter((cat) => !hiddenTopics.includes(cat));

  const handleDeleteTopic = (cat: string) => {
    if (allTopics.length <= 1) {
      onToast('Keep at least 1 topic 🌸');
      return;
    }
    const nextFollowed = settings.followedCategories.filter((c) => c !== cat);
    const remaining = allTopics.filter((c) => c !== cat);
    onUpdateSettings({
      customCategories: (settings.customCategories ?? []).filter((c) => c !== cat),
      hiddenQuoteCategories: hiddenTopics.includes(cat) ? hiddenTopics : [...hiddenTopics, cat],
      followedCategories: nextFollowed.length > 0 ? nextFollowed : [remaining[0]],
    });
    onToast(`Removed topic "${cat}"`);
  };

  const toggleCategory = (cat: string) => {
    const exists = settings.followedCategories.includes(cat);
    const next = exists
      ? settings.followedCategories.filter((c) => c !== cat)
      : [...settings.followedCategories, cat];
    if (next.length === 0) {
      onToast('Keep at least 1 topic followed 🌸');
      return;
    }
    onUpdateSettings({ followedCategories: next });
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTopic.trim();
    if (!clean) return;
    const custom = settings.customCategories ?? [];
    onUpdateSettings({
      customCategories: custom.includes(clean) ? custom : [...custom, clean],
      hiddenQuoteCategories: hiddenTopics.filter((c) => c !== clean),
      followedCategories: settings.followedCategories.includes(clean)
        ? settings.followedCategories
        : [...settings.followedCategories, clean],
    });
    setNewTopic('');
    onToast(`Added topic "${clean}" ✨`);
  };

  const handleGitHubPush = async () => {
    setSyncBusy(true);
    const res = await pushToGitHubGist(
      settings.githubSync.token,
      settings.githubSync.gistId,
      state
    );
    setSyncBusy(false);
    if (res.ok && res.gistId) {
      onUpdateSettings({
        githubSync: {
          ...settings.githubSync,
          gistId: res.gistId,
          lastSyncedAt: new Date().toLocaleString(),
        },
      });
    }
    onToast(res.message);
  };

  const handleGitHubPull = async () => {
    setSyncBusy(true);
    const res = await pullFromGitHubGist(
      settings.githubSync.token,
      settings.githubSync.gistId
    );
    setSyncBusy(false);
    if (res.ok && res.data) {
      // Preserve current token & gistId
      onReplaceState({
        ...res.data,
        settings: {
          ...res.data.settings,
          githubSync: {
            ...settings.githubSync,
            lastSyncedAt: new Date().toLocaleString(),
          },
        },
      });
    }
    onToast(res.message);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bloomspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Backup JSON exported 📦');
  };

  const handleExportCsv = () => {
    const rows: string[][] = [['Type', 'Title', 'Date / Schedule', 'Details']];
    state.habits.forEach((h) => {
      const doneCount = Object.values(h.logs).filter((v) => v === 'done').length;
      rows.push(['Habit', h.title, h.scheduleType, `Category: ${h.category} | Done days: ${doneCount}`]);
    });
    state.events.forEach((ev) => {
      rows.push(['Calendar', ev.title, ev.date, ev.startTime || ev.notes || ev.type]);
    });
    state.study.sessions.forEach((s) => {
      rows.push(['Study', s.goal, s.date, `${s.minutes} min (${s.roomName})`]);
    });
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bloomspace-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Spreadsheet CSV exported 📊');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (parsed && parsed.habits && parsed.settings) {
          onReplaceState(parsed);
          onToast('Backup restored successfully ✨');
        } else {
          onToast('Invalid BloomSpace backup file');
        }
      } catch {
        onToast('Could not parse JSON file');
      }
    };
    reader.readAsText(file);
  };

  const handleToggleNotifications = async () => {
    if (settings.notificationsEnabled) {
      onUpdateSettings({ notificationsEnabled: false });
      onToast('Notifications turned off 🔕');
      return;
    }
    if (!('Notification' in window)) {
      onUpdateSettings({ notificationsEnabled: true });
      onToast('In-app reminders turned on 🔔');
      return;
    }
    if (Notification.permission === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onToast('Notifications turned on 🔔');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onToast('Notifications enabled 🔔');
    } else if (perm === 'denied') {
      onUpdateSettings({ notificationsEnabled: true });
      onToast('In-app banners ON (browser popups blocked in site settings)');
    } else {
      onUpdateSettings({ notificationsEnabled: true });
      onToast('In-app reminders turned on 🔔');
    }
  };

  const notifPerm =
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
  const currentAlarmTone: AlarmToneId = settings.alarmTone ?? 'bloom-chime';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwNew.length < 6) {
      onToast('Password must be at least 6 characters');
      return;
    }
    if (pwNew !== pwConfirm) {
      onToast('Passwords do not match');
      return;
    }
    setPwBusy(true);
    const res = await updateCloudPassword(pwNew);
    setPwBusy(false);
    onToast(res.message);
    if (res.ok) {
      setPwNew('');
      setPwConfirm('');
      setShowChangePw(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* BloomSpace Cloud Account Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, fontSize: '0.94rem', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Cloud size={17} style={{ color: 'var(--accent-primary)' }} /> Cloud Account & Auto-Sync
          </span>
          {cloudEmail && (
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                color:
                  cloudSyncStatus === 'synced'
                    ? '#10b981'
                    : cloudSyncStatus === 'error'
                    ? '#e11d48'
                    : 'var(--text-muted)',
              }}
            >
              {cloudSyncStatus === 'syncing'
                ? 'Syncing...'
                : cloudSyncStatus === 'synced'
                ? 'Synced ✓'
                : cloudSyncStatus === 'error'
                ? 'Not synced'
                : 'Ready'}
            </span>
          )}
        </div>

        {cloudEmail ? (
          <>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Signed in as <b>{cloudEmail}</b>. Your habits, calendar, study stats & cycle logs are backed up automatically—safe even if you reinstall or switch phones.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button className="btn-primary" style={{ fontSize: '0.78rem' }} onClick={onManualCloudSync}>
                <CloudUpload size={14} /> Sync Now
              </button>
              <button className="btn-soft" style={{ fontSize: '0.78rem', color: '#e11d48' }} onClick={onSignOutCloud}>
                <LogOut size={14} /> Sign Out
              </button>
            </div>
            <button
              className="btn-soft"
              style={{ fontSize: '0.76rem', justifyContent: 'center' }}
              onClick={() => setShowChangePw((s) => !s)}
            >
              <KeyRound size={13} /> {showChangePw ? 'Close Password Form' : 'Change Password'}
            </button>
            {showChangePw && (
              <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPwNew ? 'text' : 'password'}
                    className="input-field"
                    placeholder="New password (min 6 chars)"
                    value={pwNew}
                    onChange={(e) => setPwNew(e.target.value)}
                    minLength={6}
                    required
                    style={{ paddingRight: 38 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwNew((s) => !s)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {showPwNew ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <input
                  type={showPwNew ? 'text' : 'password'}
                  className="input-field"
                  placeholder="Confirm new password"
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                  minLength={6}
                  required
                />
                <button type="submit" className="btn-primary" disabled={pwBusy} style={{ fontSize: '0.78rem' }}>
                  {pwBusy ? 'Updating...' : 'Save New Password 🔑'}
                </button>
              </form>
            )}
          </>
        ) : (
          <>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Sign in or create a free account so your data stays protected across reinstalls and new phones.
            </div>
            <button className="btn-primary" style={{ fontSize: '0.8rem' }} onClick={onOpenCloudAuth}>
              <Cloud size={15} /> Sign In / Create Account
            </button>
          </>
        )}
      </div>

      {/* Alarms & Notifications Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, fontSize: '0.94rem', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Bell size={16} style={{ color: 'var(--accent-primary)' }} /> Alarms & Notifications
          </span>
          <button
            type="button"
            onClick={handleToggleNotifications}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '4px 11px',
              fontSize: '0.7rem',
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: 'inherit',
              background: settings.notificationsEnabled
                ? 'rgba(16, 185, 129, 0.14)'
                : 'rgba(100, 116, 139, 0.14)',
              color: settings.notificationsEnabled ? '#059669' : 'var(--text-muted)',
            }}
          >
            {settings.notificationsEnabled ? 'Notifications ON ✓' : 'Notifications OFF'}
          </button>
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          {settings.notificationsEnabled
            ? 'Choose your alarm ringtone (tap any tone to preview) and test live alerts.'
            : 'Reminder popups & pings are muted. Tap below to turn notifications back on anytime.'}
        </div>

        {/* 5 Realistic Alarm Tones */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {ALARM_TONES.map((t) => {
            const active = currentAlarmTone === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ alarmTone: t.id });
                  playAlarmTone(t.id);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 11px',
                  borderRadius: 13,
                  border: active ? '1.8px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-surface-soft)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span style={{ fontSize: '1.05rem' }}>{t.emoji}</span>
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{t.name}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{t.desc}</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Volume2 size={13} /> {active ? 'Active' : 'Preview'}
                </span>
              </button>
            );
          })}
        </div>

        <button
          className={settings.notificationsEnabled ? 'btn-soft' : 'btn-primary'}
          style={{
            fontSize: '0.78rem',
            color: settings.notificationsEnabled ? '#e11d48' : undefined,
          }}
          onClick={handleToggleNotifications}
        >
          <Bell size={14} />{' '}
          {settings.notificationsEnabled ? 'Turn Off Notifications 🔕' : 'Turn On Notifications 🔔'}
        </button>

        {notifPerm === 'denied' && settings.notificationsEnabled && (
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            Tip: Browser popups are blocked in your browser bar — in-app banners will still appear.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-soft" style={{ fontSize: '0.76rem' }} onClick={onTriggerTestNotif}>
            🔔 Test Notification
          </button>
          <button className="btn-soft" style={{ fontSize: '0.76rem' }} onClick={onTriggerTestAlarm}>
            ⏰ Test Alarm
          </button>
        </div>
      </div>

      {/* Profile Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 7 }}>
          <User size={16} style={{ color: 'var(--accent-primary)' }} /> My Profile
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: 8 }}>
          <input
            className="input-field"
            style={{ textAlign: 'center', fontSize: '1.3rem' }}
            maxLength={4}
            value={settings.profile.avatarEmoji}
            onChange={(e) =>
              onUpdateSettings({
                profile: { ...settings.profile, avatarEmoji: e.target.value },
              })
            }
          />
          <input
            className="input-field"
            placeholder="Your Name"
            value={settings.profile.name}
            onChange={(e) =>
              onUpdateSettings({
                profile: { ...settings.profile, name: e.target.value },
              })
            }
          />
        </div>
        <input
          className="input-field"
          placeholder="Personal Affirmation / Tagline"
          value={settings.profile.tagline}
          onChange={(e) =>
            onUpdateSettings({
              profile: { ...settings.profile, tagline: e.target.value },
            })
          }
        />
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
            Personalization Mode (Cycle vs. Men's Wellness)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {(
              [
                ['female', 'Female'],
                ['male', 'Male'],
                ['other', 'Other'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={`pill-chip ${(settings.profile.gender || 'female') === val ? 'active' : ''}`}
                style={{ padding: '7px 4px', fontSize: '0.74rem', textAlign: 'center' }}
                onClick={() => {
                  onUpdateSettings({ profile: { ...settings.profile, gender: val } });
                  onToast(
                    val === 'male'
                      ? 'Switched to Wellness & Vitality mode ⚡'
                      : 'Switched to Cycle & Wellness mode 🌸'
                  );
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Aesthetic Themes */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Palette size={16} style={{ color: 'var(--accent-primary)' }} /> Aesthetic Themes
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {THEME_CARDS.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() =>
                  onUpdateSettings({
                    theme: t.id,
                    darkMode: t.id === 'midnight-dark' ? true : false,
                  })
                }
                style={{
                  border: active ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-soft)',
                  borderRadius: 14,
                  padding: '10px 10px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  color: 'var(--text-primary)',
                }}
              >
                <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: hex,
                        border: '1px solid rgba(0,0,0,0.1)',
                      }}
                    />
                  ))}
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{t.name}</div>
              </button>
            );
          })}
        </div>

        {/* Font Picker */}
        <div style={{ fontWeight: 700, fontSize: '0.82rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Type size={14} /> Font Style
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {FONT_OPTIONS.map((f) => (
            <button
              key={f.id}
              className={`pill-chip ${settings.font === f.id ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ font: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Followed Quote Topics */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Bloom Quotes Topics (Unlimited)</div>
        <form onSubmit={handleAddTopic} style={{ display: 'flex', gap: 6 }}>
          <input
            className="input-field"
            style={{ padding: '8px 10px', fontSize: '0.82rem' }}
            placeholder="Add any custom topic you like..."
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
          />
          <button type="submit" className="btn-primary" style={{ padding: '8px 12px', fontSize: '0.78rem' }}>
            <Plus size={14} /> Add
          </button>
        </form>
        <div
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            maxHeight: 112,
            overflowY: 'auto',
            paddingRight: 4,
            alignContent: 'flex-start',
          }}
        >
          {allTopics.map((cat) => {
            const on = settings.followedCategories.includes(cat);
            return (
              <div
                key={cat}
                className={`pill-chip ${on ? 'active' : ''}`}
                style={{
                  padding: '5px 8px 5px 11px',
                  fontSize: '0.75rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
                onClick={() => toggleCategory(cat)}
              >
                <span>
                  {on ? '✓ ' : '+ '}
                  {cat}
                </span>
                {allTopics.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Delete topic ${cat}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTopic(cat);
                    }}
                    style={{
                      border: 'none',
                      background: on ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.14)',
                      color: 'inherit',
                      width: 15,
                      height: 15,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <X size={9} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {hiddenTopics.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({ hiddenQuoteCategories: [] });
              onToast('Default topics restored ✨');
            }}
            style={{
              alignSelf: 'flex-start',
              border: 'none',
              background: 'transparent',
              color: 'var(--accent-primary)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
              fontFamily: 'inherit',
            }}
          >
            ↺ Restore default topics
          </button>
        )}
      </div>

      {/* GitHub Cloud Sync (Private Gist Storage) */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Github size={17} /> GitHub Cloud Sync (Private Gist)
        </div>
        <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          Store your habits, calendar & cycle data privately in your own GitHub account! Create a GitHub Personal Access Token (classic) with only the <b>gist</b> scope and paste it below.
        </p>
        <input
          type="password"
          className="input-field"
          placeholder="GitHub Personal Access Token (ghp_...)"
          value={settings.githubSync.token}
          onChange={(e) =>
            onUpdateSettings({
              githubSync: { ...settings.githubSync, token: e.target.value },
            })
          }
        />
        <input
          className="input-field"
          placeholder="Gist ID (auto-created on first Push)"
          value={settings.githubSync.gistId}
          onChange={(e) =>
            onUpdateSettings({
              githubSync: { ...settings.githubSync, gistId: e.target.value },
            })
          }
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-primary" disabled={syncBusy} onClick={handleGitHubPush} style={{ fontSize: '0.8rem' }}>
            <CloudUpload size={15} /> {syncBusy ? 'Syncing...' : 'Push to GitHub'}
          </button>
          <button className="btn-soft" disabled={syncBusy} onClick={handleGitHubPull} style={{ fontSize: '0.8rem' }}>
            <CloudDownload size={15} /> Restore
          </button>
        </div>
        {settings.githubSync.lastSyncedAt && (
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            Last synced: {settings.githubSync.lastSyncedAt}
          </div>
        )}
      </div>

      {/* Privacy Dashboard, Discreet Notifications & Backups */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Lock size={16} style={{ color: 'var(--accent-primary)' }} /> Privacy Dashboard &amp; Backups
        </div>

        <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.45, background: 'var(--bg-surface-soft)', padding: '9px 11px', borderRadius: 12 }}>
          🔒 <b>Privacy Notice:</b> Your data stays on your device and, when signed in, syncs privately to your Supabase account protected by Row-Level Security (only your login can read/write it).
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ fontSize: '0.82rem' }}>
            <b>Discreet Lock-Screen Alerts</b>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Show "BloomSpace Reminder" instead of event/cycle details</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(settings.discreetNotifications)}
            onChange={(e) => {
              onUpdateSettings({ discreetNotifications: e.target.checked });
              onToast(e.target.checked ? 'Discreet alerts enabled 🛡️' : 'Full alert text enabled');
            }}
            style={{ width: 20, height: 20 }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ fontSize: '0.82rem' }}>
            <b>{settings.profile.gender === 'male' ? 'Wellness & Journal PIN Lock' : 'Period Tracker PIN Lock'}</b>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {settings.profile.gender === 'male'
                ? 'Require 4-digit PIN to open Wellness tab'
                : 'Require 4-digit PIN to open Cycle tab'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.period.pinEnabled}
            onChange={(e) => {
              onUpdatePeriodPin(e.target.checked, pinCode || '1234');
              onToast(e.target.checked ? 'Period PIN lock enabled 🔒' : 'Period PIN lock disabled');
            }}
            style={{ width: 20, height: 20 }}
          />
        </div>

        {state.period.pinEnabled && (
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input-field"
              maxLength={4}
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
              placeholder="4-digit PIN"
            />
            <button
              className="btn-soft"
              onClick={() => {
                if (pinCode.length === 4) {
                  onUpdatePeriodPin(true, pinCode);
                  onToast('PIN updated 🔒');
                } else {
                  onToast('Enter exactly 4 digits');
                }
              }}
            >
              Save PIN
            </button>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-soft" onClick={handleExportJson}>
            <Download size={14} /> Export JSON
          </button>
          <button className="btn-soft" onClick={handleExportCsv}>
            <Download size={14} /> Export CSV
          </button>
        </div>
        <button className="btn-soft" onClick={() => fileInputRef.current?.click()}>
          <Upload size={14} /> Import JSON Backup
        </button>
        <input ref={fileInputRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={handleImportJson} />

        {cloudEmail && (
          !confirmDeleteCloud ? (
            <button
              className="btn-soft"
              style={{ color: '#e11d48', fontSize: '0.78rem' }}
              onClick={() => setConfirmDeleteCloud(true)}
            >
              Delete All Cloud Data &amp; Sign Out
            </button>
          ) : (
            <div style={{ background: 'rgba(225, 29, 72, 0.08)', border: '1px solid rgba(225, 29, 72, 0.3)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.74rem', color: '#e11d48', fontWeight: 700 }}>
                Permanently erase your cloud backup from Supabase and sign out?
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button className="btn-soft" style={{ fontSize: '0.75rem' }} onClick={() => setConfirmDeleteCloud(false)}>
                  Cancel
                </button>
                <button
                  className="btn-primary"
                  disabled={deleteBusy}
                  style={{ background: '#e11d48', fontSize: '0.75rem' }}
                  onClick={async () => {
                    setDeleteBusy(true);
                    await onDeleteCloudData();
                    setDeleteBusy(false);
                    setConfirmDeleteCloud(false);
                  }}
                >
                  {deleteBusy ? 'Deleting...' : 'Yes, Delete'}
                </button>
              </div>
            </div>
          )
        )}

        <button
          className="btn-soft"
          style={{ color: '#d93838' }}
          onClick={() => {
            onResetDemo();
            onToast('Reset to fresh starter data 🌸');
          }}
        >
          <RotateCcw size={14} /> Reset Local Data
        </button>
      </div>
    </div>
  );
};
