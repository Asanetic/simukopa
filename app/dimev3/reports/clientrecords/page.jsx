'use client';
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { mosyGetData } from '../../../MosyUtils/hiveUtils';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';

// [key, header, format]
const COLUMNS = [
  ['no', 'No.'], ['saleDate', 'Sale date'], ['name', 'Client name'], ['idNumber', 'ID / Passport'], ['phone', 'Phone / M-Pesa'],
  ['model', 'Phone model'], ['imei1', 'IMEI 1'], ['imei2', 'IMEI 2'], ['price', 'Selling price', 'money'], ['rate', 'Rate/mo', 'percent'],
  ['term', 'Term (mo)'], ['deposit', 'Deposit 20%', 'money'], ['financed', 'Amount financed', 'money'], ['fee', 'Fee', 'money'],
  ['total', 'Total payable', 'money'], ['daily', 'Daily', 'money'], ['weekly', 'Weekly', 'money'], ['paid', 'Paid to date', 'money'],
  ['balance', 'Balance', 'money'], ['status', 'Status'], ['kin', 'Next of kin'], ['kinPhone', 'NoK phone'], ['notes', 'Notes'],
];

const show = (value, format) => {
  if (value == null || value === '') return '';
  if (format === 'money') return Math.round(value).toLocaleString();
  return format === 'percent' ? `${value}%` : value;
};

export default function ClientRecords() {
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    mosyGetData({ endpoint: `${hiveRoutes.hiveBaseRoute}/api/dimev3/reports/clientrecords` }).then(setResult);
  }, []);

  const term = search.trim().toLowerCase();
  const rows = (result?.data || [])
    .filter((r) => (!from || r.saleDate >= from) && (!to || r.saleDate <= to))
    .filter((r) => !term || Object.values(r).join(' ').toLowerCase().includes(term))
    .map((r, i) => ({ no: i + 1, ...r }));

  // numbers stay numbers in Excel; IDs, phones and IMEIs stay text
  const exportExcel = () => {
    const cells = rows.map((r) => COLUMNS.map(([key, , format]) => (format === 'percent' ? show(r[key], format) : r[key] ?? '')));
    const sheet = XLSX.utils.aoa_to_sheet([COLUMNS.map(([, label]) => label), ...cells]);
    sheet['!cols'] = COLUMNS.map(([key]) => ({ wch: ['name', 'kin', 'notes', 'imei1', 'imei2', 'model'].includes(key) ? 22 : 14 }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Client Records');
    XLSX.writeFile(book, 'client-records.xlsx');
  };

  return (
    <div className="main-wrapper"><div className="page-wrapper"><div className="content container-fluid">
      <h3 className="mb-3">Client Records</h3>
      <div className="d-flex flex-wrap align-items-end mb-3" style={{ gap: 8 }}>
        <input className="form-control" style={{ maxWidth: 260 }} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="mb-0 small">From<input type="date" className="form-control" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="mb-0 small">To<input type="date" className="form-control" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button type="button" className="btn btn-success" disabled={!rows.length} onClick={exportExcel}>Export to Excel</button>
      </div>
      {!result && <div className="text-center p-5">Loading...</div>}
      {result && result.status !== 'success' && <div className="alert alert-danger">{result.message || 'Could not load client records.'}</div>}
      {result?.status === 'success' && (
        <div className="table-responsive">
          <table className="table table-sm table-bordered table-striped text-nowrap">
            <thead style={{ background: '#1f4e79', color: '#fff' }}>
              <tr>{COLUMNS.map(([key, label]) => <th key={key}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.no}>{COLUMNS.map(([key, , format]) => <td key={key} className={format ? 'text-right' : ''}>{show(r[key], format)}</td>)}</tr>
              ))}
              {!rows.length && <tr><td colSpan={COLUMNS.length}>No records.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div></div></div>
  );
}
