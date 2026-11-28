'use client';
import React from 'react';
import { MosyCard } from '../../components/MosyCard';
import SmartGridClean from '../moduleControl/UiControl/SmartGridClean';
import { SystemlogsSchema } from './SystemlogsSchema';

const pretty = (value) => {
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value || '(empty)'; }
};

const Block = ({ title, value }) => (
  <>
    <div className="small font-weight-bold mt-2">{title}</div>
    <pre className="bg-light p-2 small mb-0" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', textAlign: 'left' }}>{value}</pre>
  </>
);

const actions = {
  log_details: ({ rows }) => {
    const log = rows?.[0];
    if (!log) return;
    MosyCard(`${log.action} · ${log.status}`, (
      <div className="p-3 text-left">
        <div className="small">{log.created_at} · {log.user_name || '-'} · HTTP {log.http}{log.trace ? ` · trace ${log.trace}` : ''}</div>
        <Block title="URL" value={log.url || '-'} />
        <Block title="Sent" value={pretty(log.payload)} />
        <Block title="Reply" value={pretty(log.response)} />
      </div>
    ), true, 'modal4', 'mosycard_wide');
  },
};

export default function LogsList() {
  return <SmartGridClean moduleActions={actions} schema={SystemlogsSchema} title="System Logs" description="Calls to Dime and SMS sent" />;
}
