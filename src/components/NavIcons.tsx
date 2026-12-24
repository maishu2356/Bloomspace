import React from 'react';

interface IconProps {
  size?: number;
  strokeWidth?: number;
}

export const HomeNavIcon: React.FC<IconProps> = ({ size = 23, strokeWidth = 1.9 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 10.5L12 3l9 7.5" />
    <path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-5.5h3V21h4a1 1 0 0 0 1-1V9.5" />
  </svg>
);

export const CalendarNavIcon: React.FC<IconProps> = ({ size = 23, strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="16" height="15" rx="2.5" />
    <path d="M3 9.5h16" />
    <path d="M7.5 3v3M14.5 3v3" />
    <circle cx="17.5" cy="17.5" r="4" fill="var(--bg-nav)" stroke="currentColor" />
    <path d="M16 17.6l1.1 1.1 2-2.2" />
  </svg>
);

export const HabitNavIcon: React.FC<IconProps> = ({ size = 23, strokeWidth = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11.5l3 3L21 5.5" />
    <path d="M20 12.5V18a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V7a2.5 2.5 0 0 1 2.5-2.5H15" />
  </svg>
);

export const StudyBookNavIcon: React.FC<IconProps> = ({ size = 24, strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6.5C10.2 5 7.4 4.5 4 5v13.5c3.4-.5 6.2 0 8 1.5" />
    <path d="M12 6.5c1.8-1.5 4.6-2 8-1.5v13.5c-3.4-.5-6.2 0-8 1.5" />
    <path d="M12 6.5V20" />
    <path d="M6.5 9h3M6.5 12h3M14.5 9h3M14.5 12h3" />
  </svg>
);

export const PeriodFeatherNavIcon: React.FC<IconProps> = ({ size = 24, strokeWidth = 1.65 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    {/* Curved notched feather body */}
    <path d="M20.2 4.3c-2.6-.6-5.5.2-7.8 1.9l-1 1.7.8-.2c-1.8 1.5-3.2 3.5-3.8 5.9l-.6 2.8 2.8-.5c2.2-.4 4.3-1.4 5.9-3l-.9-1.1 2-.9c1.2-1.8 2.1-4.1 2.6-6.6z" />
    {/* Graceful curved quill stem */}
    <path d="M6.4 20.4c1.3-3.5 3.6-7.2 7.2-10.3" />
    {/* 4-point sparkles matching user's exact icon */}
    <path d="M6.5 4.2v2M5.5 5.2h2" strokeWidth="1.35" />
    <path d="M19.3 11.4l.6 1.3 1.3.6-1.3.6-.6 1.3-.6-1.3-1.3-.6 1.3-.6z" strokeWidth="1.3" />
    <path d="M15.2 17.5v1.8M14.3 18.4h1.8" strokeWidth="1.3" />
    <path d="M6.6 11.6l.5 1 .9.5-.9.5-.5 1-.5-1-.9-.5.9-.5z" strokeWidth="1.25" />
  </svg>
);

export const WellnessPulseNavIcon: React.FC<IconProps> = ({ size = 23, strokeWidth = 1.9 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    <path d="M7.5 11h2l1.5-2.5 2 5 1.5-2.5h2" />
  </svg>
);

export const SettingsNavIcon: React.FC<IconProps> = ({ size = 23, strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);
