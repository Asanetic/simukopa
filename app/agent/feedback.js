'use client';
import { useEffect } from 'react';
import { MosyNotify } from '../MosyUtils/ActionModals';
import s from './agent.module.css';

export const popError = (message) => MosyNotify({ message, icon: 'times-circle', iconColor: 'text-danger', addTimer: false });
export const popInfo = (message) => MosyNotify({ message, icon: 'info-circle', iconColor: 'text-primary' });

// show a page's error as a popup too, so it cannot be missed
export const usePopError = (error) => useEffect(() => { if (error) popError(error); }, [error]);

// A button that explains itself: with `why` it looks disabled, and clicking it says what is missing.
export function Btn({ why, busy, variant = 'primary', className = '', onClick, type = 'button', ...props }) {
  const click = (e) => {
    if (!why) return onClick?.(e);
    e.preventDefault(); // also stops a form submit
    popInfo(why);
  };
  return (
    <button {...props} type={type} disabled={busy} aria-disabled={!!why} onClick={click}
      className={`${s[variant]} ${why ? s.off : ''} ${className}`} />
  );
}
