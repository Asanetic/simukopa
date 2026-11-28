'use client';
import { eatDateTime, toSeconds } from './interpret';

// Renders any Dime result (200, 400, 401, 303 ...) as a readable grid. React + Bootstrap classes only.

const TIME_KEY = /(time|expir|expiration|_at|_ts|date)$/i;

function Cell({ name, value }) {
  if (value === null || value === undefined) return <span className="text-muted">null</span>;
  if (typeof value === 'boolean') return <b className={value ? 'text-success' : 'text-danger'}>{String(value)}</b>;
  if (typeof value === 'object') return <Grid data={value} />;
  const text = String(value);
  if (TIME_KEY.test(name) && /^\d+(\.\d+)?$/.test(text)) {
    const seconds = toSeconds(text);
    if (seconds > 946684800 && seconds < 4102444800) { // sane epoch range
      return <>{text}<br /><small className="text-primary">{eatDateTime(seconds)}</small></>;
    }
  }
  if (/^[[{]/.test(text)) { // JSON stored inside a string, e.g. lockTypeSwitch
    try { return <Grid data={JSON.parse(text)} />; } catch { /* plain text */ }
  }
  return <span style={{ wordBreak: 'break-word' }}>{text}</span>;
}

const isRecord = (v) => v && typeof v === 'object' && !Array.isArray(v);

function Grid({ data }) {
  const entries = Object.entries(data || {});
  if (!entries.length) return <span className="text-muted">(empty)</span>;
  const rows = Array.isArray(data) && data.every(isRecord) ? data : null;
  const columns = rows ? [...new Set(rows.flatMap(Object.keys))] : ['Field', 'Value'];
  return (
    <div className="table-responsive">
      <table className="table table-sm table-bordered mb-0 small">
        <thead><tr>{rows && <th>#</th>}{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows
            ? rows.map((row, i) => (
              <tr key={i}><td>{i + 1}</td>{columns.map((c) => <td key={c}>{c in row && <Cell name={c} value={row[c]} />}</td>)}</tr>
            ))
            : entries.map(([k, v]) => <tr key={k}><th>{k}</th><td><Cell name={k} value={v} /></td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Collapsible({ title, text }) {
  return (
    <details className="small mt-1">
      <summary>{title}</summary>
      <pre className="bg-light p-2 mb-0" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{text}</pre>
    </details>
  );
}

// A folded "Show details" section, closed until clicked.
export function Details({ children, title = 'Show details' }) {
  return (
    <details className="text-left">
      <summary className="small font-weight-bold fw-bold text-primary" style={{ cursor: 'pointer' }}>{title}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

// expanded: the caller already folds it, so show everything directly
export default function DimeResultView({ result, label, expanded = false }) {
  if (!result) return null;
  const { ok, http, message, trace, url, payload, raw, sample, simulated } = result;
  const tone = ok ? 'alert-success' : http >= 300 && http < 400 ? 'alert-warning' : 'alert-danger';

  let json = null;
  try { json = JSON.parse(raw); } catch { /* not JSON */ }
  const data = result.data ?? json; // errors and redirects still show their fields

  return (
    <div className="mb-3">
      <div className={`alert ${tone} py-2 mb-1`}>
        <b>{label ? `${label}: ` : ''}{ok ? 'OK' : 'FAILED'} | HTTP {http}</b>
        {sample && <span className="badge badge-warning bg-warning text-dark ml-2 ms-2">{simulated ? 'SIMULATED' : 'SAMPLE'}</span>}
        {message && <div style={{ wordBreak: 'break-word' }}>{message}</div>}
      </div>
      {(() => {
        const technical = (
          <>
            {trace && <div className="small mb-1">Trace ID (quote to Dime support): <b>{trace}</b></div>}
            {data && typeof data === 'object'
              ? (data.results ? <><div className="small">Count: {data.count}</div><Grid data={data.results} /></> : <Grid data={data} />)
              : raw && <pre className="small">{raw.slice(0, 3000)}</pre>}
            {url && <Collapsible title="URL" text={url} />}
            {payload && <Collapsible title="Payload sent" text={payload} />}
            {raw && <Collapsible title="Raw response" text={json ? JSON.stringify(json, null, 2) : raw} />}
          </>
        );
        return expanded ? technical : <Details>{technical}</Details>;
      })()}
    </div>
  );
}
