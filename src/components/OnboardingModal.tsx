import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Cloud, Eye, EyeOff, KeyRound, Lock, Mail, Sparkles, User, X } from 'lucide-react';
import {
  loadCloudState,
  sendPasswordResetEmail,
  signInWithCloud,
  signUpWithCloud,
  syncUserToSupabase,
  updateCloudPassword,
  verifyRecoveryOtp,
} from '../utils/supabaseClient';
import { AppState } from '../types';

interface OnboardingModalProps {
  initialName: string;
  initialGender?: 'female' | 'male' | 'other';
  initialEmail?: string;
  onSaveProfile: (info: {
    name: string;
    gender: 'female' | 'male' | 'other';
    email?: string;
    cloudUserId?: string;
  }) => void;
  onRestoreCloudState: (restored: AppState, cloudUserId: string, email?: string) => void;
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
    emoji: '☁️',
    badge: 'Cloud Sync & Privacy',
    title: 'Safe Even If You Switch Phones',
    points: [
      'Your habits, calendar, study stats & cycle logs sync automatically to your private cloud account',
      'Sign in on any phone or browser to restore everything instantly',
      'Optional 4-digit PIN lock & aesthetic themes live in Settings',
    ],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialName,
  initialGender,
  initialEmail = '',
  onSaveProfile,
  onRestoreCloudState,
  onComplete,
}) => {
  // Step 0 = Mandatory Account / Profile Setup; Steps 1..4 = App Guide Slides
  const [step, setStep] = useState(0);
  const [authMode, setAuthMode] = useState<'signup' | 'signin' | 'forgot'>('signup');
  const [name, setName] = useState(initialName || '');
  const [gender, setGender] = useState<'female' | 'male' | 'other' | ''>(initialGender || '');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const isProfileStep = step === 0;
  const currentSlide = !isProfileStep ? SLIDES[step - 1] : null;
  const isLast = step === SLIDES.length;

  // Allow dismissing modal via Escape key so users are never trapped (TC-008)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onComplete();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onComplete]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);

    if (authMode === 'forgot') {
      if (otpVerified) {
        if (password.length < 6) {
          setAuthError('New password must be at least 6 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setAuthError('Passwords do not match.');
          return;
        }
        setBusy(true);
        const res = await updateCloudPassword(password);
        setBusy(false);
        if (!res.ok) {
          setAuthError(res.message);
          return;
        }
        setAuthInfo('Password updated! You can sign in with your new password now 🌸');
        setOtpVerified(false);
        setResetSent(false);
        setOtpCode('');
        setPassword('');
        setConfirmPassword('');
        setAuthMode('signin');
        return;
      }

      if (resetSent && otpCode.trim().length >= 6) {
        setBusy(true);
        const res = await verifyRecoveryOtp(email.trim(), otpCode.trim());
        setBusy(false);
        if (!res.ok) {
          setAuthError(res.message);
          return;
        }
        setOtpVerified(true);
        setAuthInfo(res.message);
        return;
      }

      if (!email.trim()) {
        setAuthError('Please enter your email address to receive a reset link.');
        return;
      }
      setBusy(true);
      const res = await sendPasswordResetEmail(email.trim());
      setBusy(false);
      if (!res.ok) {
        setAuthError(res.message);
      } else {
        setResetSent(true);
        setAuthInfo(res.message);
      }
      return;
    }

    if (authMode === 'signup') {
      if (!name.trim() || !gender || !email.trim() || password.length < 6) {
        setAuthError('Please fill in your name, gender, email, and a password (6+ characters).');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match. Tap the eye icon to double-check.');
        return;
      }
      setBusy(true);
      const res = await signUpWithCloud({
        email: email.trim(),
        password,
        name: name.trim(),
        gender,
      });
      setBusy(false);

      if (!res.ok) {
        setAuthError(res.message);
        return;
      }

      if (res.needsEmailConfirm) {
        // Still record the new user in public.bloomspace_users immediately on signup!
        syncUserToSupabase({
          name: name.trim(),
          gender,
          email: res.email ?? email.trim(),
          theme: 'misty-blush',
        });
        setAuthInfo(res.message);
        setAuthMode('signin');
        return;
      }

      onSaveProfile({
        name: name.trim(),
        gender,
        email: res.email ?? email.trim(),
        cloudUserId: res.userId,
      });
      setStep(1);
    } else {
      if (!email.trim() || !password) {
        setAuthError('Enter your email and password to sign in.');
        return;
      }
      setBusy(true);
      const res = await signInWithCloud(email.trim(), password);
      if (!res.ok || !res.userId) {
        setBusy(false);
        setAuthError(res.message);
        return;
      }

      // Restore user's cloud data immediately if it exists!
      const restored = await loadCloudState(res.userId);
      setBusy(false);

      if (restored) {
        onRestoreCloudState(restored, res.userId, res.email);
        onComplete();
      } else {
        onSaveProfile({
          name: name.trim() || email.split('@')[0],
          gender: gender || 'female',
          email: res.email ?? email.trim(),
          cloudUserId: res.userId,
        });
        setStep(1);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account and BloomSpace Guide"
      onClick={onComplete}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 95,
        background: 'rgba(12, 18, 28, 0.66)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        animation: 'fadeIn 0.2s ease',
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 360,
          maxHeight: '92%',
          overflowY: 'auto',
          borderRadius: 28,
          padding: '20px 18px 18px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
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
          <button
            type="button"
            aria-label="Close modal"
            onClick={onComplete}
            style={{
              border: 'none',
              background: 'var(--bg-surface-soft)',
              color: 'var(--text-secondary)',
              width: 30,
              height: 30,
              borderRadius: '50%',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'inherit',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {isProfileStep ? (
          <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 16,
                  margin: '0 auto 7px',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {authMode === 'signup' ? (
                  <User size={24} />
                ) : authMode === 'forgot' ? (
                  <KeyRound size={24} />
                ) : (
                  <Cloud size={24} />
                )}
              </div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                {authMode === 'signup'
                  ? 'Create Your BloomSpace Account'
                  : authMode === 'forgot'
                  ? 'Reset Your Password 🔑'
                  : 'Welcome Back 🌸'}
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                {authMode === 'signup'
                  ? 'Protects & syncs your data even if you reinstall or switch phones.'
                  : authMode === 'forgot'
                  ? 'Enter your email and we will send you a password reset link.'
                  : 'Sign in to restore your habits, calendar & cycle data.'}
              </p>
            </div>

            {/* Mode Switcher: Create Account | Sign In */}
            {authMode !== 'forgot' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 4,
                  padding: 3,
                  borderRadius: 12,
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                  style={{
                    border: 'none',
                    borderRadius: 9,
                    padding: '7px 4px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    background: authMode === 'signup' ? 'var(--bg-surface)' : 'transparent',
                    color: authMode === 'signup' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: authMode === 'signup' ? 'var(--shadow-soft)' : 'none',
                  }}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                  style={{
                    border: 'none',
                    borderRadius: 9,
                    padding: '7px 4px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    background: authMode === 'signin' ? 'var(--bg-surface)' : 'transparent',
                    color: authMode === 'signin' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: authMode === 'signin' ? 'var(--shadow-soft)' : 'none',
                  }}
                >
                  Sign In
                </button>
              </div>
            )}

            {authMode === 'signup' && (
              <>
                <div>
                  <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Your Name *
                  </label>
                  <input
                    className="input-field"
                    placeholder="Enter your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    style={{ marginTop: 3 }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Gender * (customizes Cycle Tracker)
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 4 }}>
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
                        style={{ padding: '7px 4px', fontSize: '0.75rem', textAlign: 'center' }}
                        onClick={() => setGender(val)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Mail size={12} /> Email *
              </label>
              <input
                type="email"
                className="input-field"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ marginTop: 3 }}
              />
            </div>

            {authMode === 'forgot' && resetSent && !otpVerified && (
              <div>
                <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Or enter 6-digit code from email (optional)
                </label>
                <input
                  className="input-field"
                  placeholder="Enter recovery code if shown in email"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  style={{ marginTop: 3, letterSpacing: '0.12em' }}
                />
              </div>
            )}

            {(authMode !== 'forgot' || otpVerified) && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Lock size={12} /> {otpVerified ? 'New Password * (min 6 chars)' : `Password * ${authMode === 'signup' ? '(min 6 characters)' : ''}`}
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot');
                        setResetSent(false);
                        setOtpVerified(false);
                        setOtpCode('');
                        setAuthError(null);
                        setAuthInfo(null);
                      }}
                      style={{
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
                      Forgot password?
                    </button>
                  )}
                </div>
                <div style={{ position: 'relative', marginTop: 3 }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input-field"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    style={{ paddingRight: 44 }}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPassword((s) => !s);
                    }}
                    style={{
                      position: 'absolute',
                      right: 6,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      zIndex: 2,
                      width: 34,
                      height: 34,
                      border: 'none',
                      background: 'transparent',
                      color: showPassword ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            )}

            {(authMode === 'signup' || otpVerified) && (
              <div>
                <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Lock size={12} /> Confirm Password *
                </label>
                <div style={{ position: 'relative', marginTop: 3 }}>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    className="input-field"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                    style={{ paddingRight: 40 }}
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowConfirmPassword((s) => !s);
                    }}
                    style={{
                      position: 'absolute',
                      right: 6,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      zIndex: 2,
                      width: 34,
                      height: 34,
                      border: 'none',
                      background: 'transparent',
                      color: showConfirmPassword ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            )}

            {authError && (
              <div style={{ background: 'rgba(225, 29, 72, 0.1)', color: '#e11d48', padding: '8px 10px', borderRadius: 10, fontSize: '0.74rem', fontWeight: 600 }}>
                {authError}
              </div>
            )}

            {authInfo && (
              <div style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669', padding: '8px 10px', borderRadius: 10, fontSize: '0.74rem', fontWeight: 600 }}>
                {authInfo}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary"
              disabled={busy}
              style={{ marginTop: 2, opacity: busy ? 0.65 : 1 }}
            >
              {busy
                ? 'Please wait...'
                : authMode === 'signup'
                ? 'Create Account & Sync ☁️'
                : authMode === 'forgot'
                ? otpVerified
                  ? 'Save New Password 🔑'
                  : resetSent && otpCode.trim().length >= 6
                  ? 'Verify Code →'
                  : resetSent
                  ? 'Resend Reset Link ✉️'
                  : 'Send Reset Link ✉️'
                : 'Sign In & Restore Data ☁️'}
              {!busy && <ChevronRight size={16} />}
            </button>

            {authMode === 'forgot' && (
              <button
                type="button"
                className="btn-soft"
                onClick={() => {
                  setAuthMode('signin');
                  setResetSent(false);
                  setOtpVerified(false);
                  setOtpCode('');
                  setAuthError(null);
                  setAuthInfo(null);
                }}
                style={{ fontSize: '0.78rem', justifyContent: 'center' }}
              >
                <ArrowLeft size={14} /> Back to Sign In
              </button>
            )}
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
              <button className="btn-soft" style={{ flex: 0.65 }} onClick={() => setStep((s) => Math.max(1, s - 1))}>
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
