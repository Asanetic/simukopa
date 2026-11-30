'use client';
// Shared look of the Dime popups.
import { closeMosyCard, MosyCard } from '../../components/MosyCard';
import mosyThemeConfigs from '../../appConfigs/mosyTheme';
import './dime.css';

const POPUP = 'modal4';
// the system's button colours, handed to dime.css
const THEME = { '--dui-c1': mosyThemeConfigs.btnFirstColor, '--dui-c2': mosyThemeConfigs.btnSecondColor };

// Outside clicks do not close it, so a request is never abandoned by accident.
export const openDimeCard = (title, body, dismiss = false) => MosyCard(title, body, dismiss, POPUP, 'dime-dialog');
export const closeDimeCard = () => closeMosyCard(POPUP);

export function DimeShell({ icon = 'mobile', title, subtitle, children }) {
  return (
    <div className="dui" style={THEME}>
      <div className="dui-head">
        <span className="dui-icon"><i className={`fa fa-${icon}`} /></span>
        <div className="dui-grow">
          <div className="dui-title">{title}</div>
          {subtitle && <div className="dui-sub">{subtitle}</div>}
        </div>
        <button type="button" className="dui-x" aria-label="Close" onClick={closeDimeCard}><i className="fa fa-times" /></button>
      </div>
      <div className="dui-body">{children}</div>
    </div>
  );
}

export const Chip = ({ tone = 'grey', dot, children }) => (
  <span className={`dui-chip dui-${tone}`}>{dot && <span className="dui-dot" />}{children}</span>
);

export const Avatar = ({ name, dark }) => (
  <span className={`dui-avatar${dark ? ' dui-dark' : ''}`}>
    {String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
  </span>
);

export const Spinner = ({ children }) => <div className="dui-note"><i className="fa fa-spinner fa-spin mr-1" /> {children}</div>;

export function SearchBox({ value, onChange, placeholder, meta, busy }) {
  return (
    <div className="dui-search">
      <i className="fa fa-search" />
      <input type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
      <span className="dui-meta">{busy ? <i className="fa fa-spinner fa-spin" /> : meta}</span>
    </div>
  );
}

export const Footer = ({ hint }) => (
  <div className="dui-foot">
    <span>{hint}</span>
    <button type="button" className="dui-link" onClick={closeDimeCard}>Cancel</button>
  </div>
);

// First load / load failure of a popup.
export const DimeLoading = ({ title, error }) => (
  <DimeShell title={title}>{error ? <div className="alert alert-danger">{error}</div> : <Spinner>Loading…</Spinner>}</DimeShell>
);
