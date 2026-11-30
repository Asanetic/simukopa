'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FiHome, FiMenu,FiUserPlus, FiUsers, FiSmartphone, FiRotateCcw, FiFileText, FiUser, FiMessageCircle, FiPhone, FiCamera, FiLogOut } from 'react-icons/fi';
import { useAgent } from './store';
import { agentFetch, clearSession, getSession } from './session';
import s from './agent.module.css';

const NAV = [
  ['/agent', 'Home', FiHome],
  ['/agent/new', 'New customer', FiUserPlus],
  ['/agent/customers', 'My customers', FiUsers],
  ['/agent/allocate', 'Allocate device', FiSmartphone],
  ['/agent/allocations', 'Allocation history', FiRotateCcw],
  ['/agent/history', 'Application history', FiFileText],
  ['/agent/profile', 'My profile', FiUser],
];

const SUPPORT_PHONE = '254700000000'; // placeholder

export function Screen({ title, onBack, footer, children }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const { agent, setAgent } = useAgent();

  // signed-in pages only; the server re-checks the token on every API call
  useEffect(() => {
    if (agent) return;
    const session = getSession();
    if (!session?.token) { router.replace('/agent/login'); return; }
    setAgent(session.agent);
    agentFetch('me').then((res) => setAgent(res.agent)).catch(() => {});
  }, [agent, router, setAgent]);
  if (!agent) return null;

  return (
    <div className={s.app}>
      <header className={s.header}>
        <button type="button" className={s.iconBtn} onClick={() => setOpen(true)} aria-label="Menu"><FiMenu /></button>
        <h1>{title}</h1>
        {onBack && <button type="button" className={s.back} onClick={onBack}>Back</button>}
      </header>
      <main className={s.body}>{children}</main>
      <Support className={`${s.fabs} ${footer ? s.fabsUp : ''}`} />
      {footer && <footer className={s.footer}>{footer}</footer>}
      <aside className={s.side}><Nav path={path} /></aside>
      {open && (
        <div className={s.overlay} onClick={() => setOpen(false)}><Nav path={path} onPick={() => setOpen(false)} /></div>
      )}
    </div>
  );
}

const Nav = ({ path, onPick }) => {
  const { agent, setAgent } = useAgent();
  const signOut = () => { clearSession(); setAgent(null); }; // Screen then redirects to login
  return (
  <nav className={s.drawer} onClick={(e) => e.stopPropagation()}>
    <strong>Agent Portal</strong>
    <small>{agent?.name}</small>
    {NAV.map(([href, label, Icon]) => (
      <Link key={href} href={href} className={path === href ? s.active : ''} onClick={onPick}>
        <Icon /> {label}
      </Link>
    ))}
    <button type="button" className={s.logout} onClick={signOut}><FiLogOut /> Sign out</button>
  </nav>
  );
};

export const Support = ({ className }) => (
  <div className={className}>
    <a className={`${s.fab} ${s.chat}`} href={`https://wa.me/${SUPPORT_PHONE}`} aria-label="Chat support"><FiMessageCircle /></a>
    <a className={s.fab} href={`tel:+${SUPPORT_PHONE}`} aria-label="Call support"><FiPhone /></a>
  </div>
);

const TONES = { Pending: s.amber, Rejected: s.red, 'Needs device': s.amber, Issued: s.green, Approved: s.green, Returned: s.red, Submitted: s.blue };
export const Badge = ({ status }) => <span className={`${s.badge} ${TONES[status] || s.blue}`}>{status}</span>;

export const Rows = ({ items }) =>
  items.map(([label, value]) => (
    <div className={s.row} key={label}><span>{label}</span><b>{value}</b></div>
  ));

export const ScanBox = ({ title, hint, onClick }) => (
  <button type="button" className={s.scan} onClick={onClick}>
    <FiCamera />
    <b>{title}</b>
    <span>{hint}</span>
  </button>
);
