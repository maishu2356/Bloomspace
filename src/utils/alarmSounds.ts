export type AlarmToneId =
  | 'bloom-chime'
  | 'radar-classic'
  | 'soft-bell'
  | 'digital-beep'
  | 'zen-harp';

export const ALARM_TONES: { id: AlarmToneId; name: string; desc: string; emoji: string }[] = [
  { id: 'bloom-chime', name: 'Morning Bloom', desc: 'Warm ascending chimes', emoji: '🌸' },
  { id: 'radar-classic', name: 'Classic Radar', desc: 'Crisp phone-style pulse', emoji: '📡' },
  { id: 'soft-bell', name: 'Crystal Bell', desc: 'Clear resonant bell', emoji: '🔔' },
  { id: 'digital-beep', name: 'Digital Clock', desc: 'Loud 4-beep bedside alarm', emoji: '⏰' },
  { id: 'zen-harp', name: 'Calm Harp', desc: 'Peaceful study arpeggio', emoji: '🎵' },
];

function getAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    return new AudioCtx();
  } catch {
    return null;
  }
}

export function playNotificationPing(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [659.25, 987.77].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.11);
    gain.gain.setValueAtTime(0.09, now + i * 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.11);
    osc.stop(now + i * 0.11 + 0.36);
  });
}

export function playAlarmTone(tone: AlarmToneId = 'bloom-chime'): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (tone === 'radar-classic') {
    // Crisp iPhone-style rhythmic radar pulse
    const hits = [0, 0.14, 0.28, 0.42, 0.66, 0.80, 0.94];
    hits.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx % 2 === 0 ? 1174.66 : 987.77, now + offset);
      gain.gain.setValueAtTime(0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.13);
    });
    return;
  }

  if (tone === 'digital-beep') {
    // Classic 4-beep bedside alarm clock
    [0, 0.16, 0.32, 0.48].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1760, now + offset);
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    });
    return;
  }

  if (tone === 'soft-bell') {
    // Resonant crystal bell
    [0, 0.55].forEach((offset) => {
      [880, 1760].forEach((freq, h) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(h === 0 ? 0.14 : 0.05, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.52);
      });
    });
    return;
  }

  if (tone === 'zen-harp') {
    // Gentle harp arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.15;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
    return;
  }

  // Default: 'bloom-chime' — warm ascending marimba-like chimes
  const notes = [587.33, 739.99, 880, 1174.66];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const t = now + i * 0.18;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.34);
  });
}
