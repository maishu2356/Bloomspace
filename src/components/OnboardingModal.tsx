import React, { useState } from 'react';
import { Check, ChevronRight, Sparkles, User, X } from 'lucide-react';

interface OnboardingModalProps {
  initialName: string;
  initialGender?: 'female' | 'male' | 'other';
  initialEmail?: string;
  onSaveProfile: (info: { name: string; gender: 'female' | 'male' | 'other'; email?: string }) => void;
  onComplete: () => void;
}

const SLIDES = [
  {
    emoji: '🌸',
    badge: 'Bloom Quotes',
    title: 'Your Daily Focus & Wellness Space',
    points: [
      'Double-tap any quote card to like ❤️',
      'Swipe right for more · Swipe left to skip',
      'Tap Topics at the top to add any interest you love',
    ],
  },
  {
    emoji: '✅',
    badge: 'Habit Tracker',
    title: 'One Circle, Three States',
    points: [
      '1× tap → ✓ Done · 2× tap → ✕ Not done · 3× tap → ⊘ Missed',
      'Switch to Calendar for weekday & weekend rituals',
      'Check Matrix for priorities & Insights for Weekly/Monthly/Yearly stats',
    ],
  },
  {
    emoji: '📖',
    badge: 'Study & Strict Mode',
    title: 'Stay Locked In',
    points: [
      'Tap Start Study Session to track focus time automatically',
      'Join Study Rooms or turn on Strict Mode to block distractions',
      'Track Daily, Weekly & Monthly study hours in Stats',
    ],
  },
  {
    emoji: '📅',
    badge: 'Calendar, Wellness & Sync',
    title: 'Private & Always With You',
    points: [
      'Add course timelines, repeating events & goals in Calendar',
      'Track cycle & wellness patterns privately (with optional PIN)',
      'Switch themes or back up to GitHub anytime in Settings',
    ],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialName,
  initialGender = 'female',
  initialEmail = '',
  onSaveProfile,
  onComplete,
}) => {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName || '');
  const [gender, setGender] = useState<'female' | 'male' | 'other' | ''>(initialGender || '');
  const [email, setEmail] = useState(initialEmail);

  const isProfileStep = step === 0;
  const currentSlide = !isProfileStep ? SLIDES[step - 1] : null;
  const isLast = step === SLIDES.length;

  const handleProfileContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !gender) return;
    onSaveProfile({
      name: name.trim(),
      gender,
      email: email.trim() || undefined,
    });
    setStep(1);
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 95,
        background: 'rgba(12, 18, 28, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
        animation: 'fadeIn 0.2s ease',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 355,
          borderRadius: 28,
          padding: '22px 20px 20px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent-primary)',
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: '0.7rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Sparkles size={12} /> {isProfileStep ? 'Welcome to BloomSpace' : currentSlide!.badge}
          </span>
          {!isProfileStep && (
            <button
              onClick={onComplete}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                fontFamily: 'inherit',
              }}
            >
              Skip <X size={14} />
            </button>
          )}
        </div>

        {isProfileStep ? (
          <form onSubmit={handleProfileContinue} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 18,
                  margin: '0 auto 8px',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <User size={26} />
              </div>
              <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800 }}>Let&apos;s personalize your space</h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Takes 10 seconds to tailor BloomSpace to you.
              </p>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Your Name *</label>
              <input
                className="input-field"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                style={{ marginTop: 4 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Gender * (customizes Cycle Tracker tab)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 5 }}>
                {(
                  [
                    ['female', 'Female'],
                    ['male', 'Male'],
                    ['other', 'Other'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    type="button"
                    key={val}
                    className={`pill-chip ${gender === val ? 'active' : ''}`}
                    style={{ padding: '8px 4px', fontSize: '0.76rem', textAlign: 'center' }}
                    onClick={() => setGender(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Email (optional)
              </label>
              <input
                type="email"
                className="input-field"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ marginTop: 4 }}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={!name.trim() || !gender}
              style={{ marginTop: 2, opacity: !name.trim() || !gender ? 0.5 : 1 }}
            >
              Continue <ChevronRight size={16} />
            </button>
          </form>
        ) : (
          <>
            <div style={{ textAlign: 'center', paddingTop: 2 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  margin: '0 auto 10px',
                  background: 'var(--bg-surface-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.8rem',
                }}
              >
                {currentSlide!.emoji}
              </div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, lineHeight: 1.3 }}>
                {currentSlide!.title}
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {currentSlide!.points.map((pt, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 9,
                    background: 'var(--bg-surface-soft)',
                    padding: '9px 11px',
                    borderRadius: 13,
                    fontSize: '0.79rem',
                    lineHeight: 1.38,
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    style={{
                      width: 17,
                      height: 17,
                      borderRadius: '50%',
                      background: 'var(--accent-primary)',
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: 1,
                    }}
                  >
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span>{pt}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setStep(idx + 1)}
                  aria-label={`Slide ${idx + 1}`}
                  style={{
                    width: idx + 1 === step ? 22 : 7,
                    height: 7,
                    borderRadius: 999,
                    border: 'none',
                    padding: 0,
                    background: idx + 1 === step ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    cursor: 'pointer',
                    transition: 'width 0.2s ease',
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-soft" style={{ flex: 0.65 }} onClick={() => setStep((s) => s - 1)}>
                Back
              </button>
              <button
                className="btn-primary"
                style={{ flex: 1 }}
                onClick={() => (isLast ? onComplete() : setStep((s) => s + 1))}
              >
                {isLast ? 'Get Started 🌸' : 'Next'}
                {!isLast && <ChevronRight size={16} />}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
