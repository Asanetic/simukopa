// Action-registry entries shared by the Devices and Allocations modules. Both row types carry device_id.
import React from 'react';
import { DimeShell, openDimeCard } from './dimeUi';
import DimeAllocateModal from './DimeAllocateModal';
import DimeLockModal from './DimeLockModal';
import DeviceStatus from './DeviceStatus';
import DimeBulkSync from './DimeBulkSync';
import ClientAllocate from './ClientAllocate';
import DimeCustomerControl from './DimeCustomerControl';
import DimeExpiryModal from './DimeExpiryModal';
import RepaymentModal from './RepaymentModal';
import DimeRegisterForm, { registrationFromClient } from './DimeRegisterForm';
import { dimeGet, dimePost } from './dimeApi';
import { MosyNotify } from '../../MosyUtils/ActionModals';
import { confirmLive } from './confirmLive';

function open(title, Component, { rows, refresh }, props = {}, dismiss = false) {
  const deviceId = rows?.[0]?.device_id;
  if (!deviceId) return { ok: false, message: 'Save the record with a device first.' };
  openDimeCard(title, React.createElement(Component, { key: `${deviceId}-${Date.now()}`, deviceId, onDone: refresh, ...props }), dismiss);
  return { ok: true };
}

// Profile (has setValue): the editable form. List / sheet: every ticked client.
async function syncClient({ rows, refresh, setValue }) {
  const chosen = (rows || []).filter((r) => r?.client_id);
  const client = chosen[0];
  if (!client) {
    MosyNotify({ message: setValue ? 'Save the client first.' : 'Tick one or more clients first.', icon: 'info-circle', iconColor: 'text-primary' });
    return undefined;
  }
  const res = await dimeGet({ view: 'mode' });
  if (res?.status !== 'success') return { ok: false, message: res?.message || 'Could not reach the server.' };
  if (!setValue) {
    openDimeCard('Sync to Dime', React.createElement(DimeBulkSync, { key: `bulk-${Date.now()}`, clients: chosen, sample: res.mode.sample, onDone: refresh }));
    return undefined;
  }
  openDimeCard('Sync to Dime', React.createElement(
    DimeShell,
    { key: `${client.client_id}-${Date.now()}`, icon: 'refresh', title: 'Sync to Dime', subtitle: client.name },
    React.createElement(DimeRegisterForm, { initial: registrationFromClient(client), clientId: client.client_id, sample: res.mode.sample, onDone: refresh }),
  ));
  return undefined;
}

// Asks Dime what the phone reports; the server saves it (live mode only).
async function refreshLockStatus({ rows, refresh }) {
  const row = rows?.[0];
  if (!row?.device_id) return;
  const flag = row.lock_status === 'unlock_pending' ? 'UNLOCK' : 'LOCK';
  MosyNotify({ message: 'Checking the phone…', icon: 'refresh', addTimer: false });
  const res = await dimePost({ action: 'state', deviceId: row.device_id, flag });
  const failed = res?.status !== 'success' || !res.result?.ok;
  let message = res?.result?.message || res?.message || 'Could not read the phone state.';
  if (!failed) message = res.result.sample ? 'Sample mode: the status was not changed.' : res.verdict?.headline || 'The phone state is unknown.';
  MosyNotify({ message, icon: failed ? 'times-circle' : 'info-circle', iconColor: failed ? 'text-danger' : 'text-primary' });
  if (!failed) refresh?.();
}

// Enrolls the device on PayTrigger.
async function activateDevice({ rows, refresh }) {
  const row = rows?.[0];
  if (!row?.device_id) return;
  const name = row.model_name || row.device_id;
  if (!(await confirmLive(`Activate (enroll) ${name} on PayTrigger?`))) return;
  MosyNotify({ message: 'Enrolling the phone…', icon: 'refresh', addTimer: false });
  const res = await dimePost({ action: 'enroll', deviceId: row.device_id });
  const ok = res?.status === 'success' && res.result?.ok;
  let message = res?.result?.message || res?.message || 'Could not enroll the device.';
  if (ok) message = res.result.sample ? 'SAMPLE: nothing was sent to PayTrigger.' : `${name} enrolled on PayTrigger.`;
  MosyNotify({ message, icon: ok ? 'check-circle' : 'times-circle', iconColor: ok ? 'text-success' : 'text-danger' });
  if (ok) refresh?.();
}

function allocateToClient({ rows, refresh }) {
  const client = rows?.[0];
  if (!client?.client_id || !client.national_id_number) {
    MosyNotify({ message: 'The client needs to be saved with an ID number first.', icon: 'info-circle', iconColor: 'text-primary' });
    return;
  }
  openDimeCard('Issue device', React.createElement(ClientAllocate, { key: `${client.client_id}-${Date.now()}`, client, onDone: refresh }));
}

// Freeze / unfreeze / loan limit for the client on the profile
async function customerControl(mode, { rows, refresh }) {
  const client = rows?.[0];
  if (!client?.client_id || !client.national_id_number) {
    MosyNotify({ message: 'The client needs to be saved with an ID number first.', icon: 'info-circle', iconColor: 'text-primary' });
    return;
  }
  const res = await dimeGet({ view: 'mode' });
  if (res?.status !== 'success') {
    MosyNotify({ message: res?.message || 'Could not reach the server.', icon: 'times-circle', iconColor: 'text-danger' });
    return;
  }
  const title = { freeze: 'Freeze customer', unfreeze: 'Unfreeze customer', loanLimit: 'Adjust loan limit' }[mode];
  openDimeCard(title, React.createElement(DimeCustomerControl, { key: `${mode}-${client.client_id}-${Date.now()}`, mode, client, sample: res.mode.sample, onDone: refresh }));
}

// Refreshes one loan from Dime (Dime's figures replace ours; the change is logged).
async function syncLoan({ rows, refresh }) {
  const loan = rows?.[0];
  if (!loan?.loan_id) {
    MosyNotify({ message: 'Save the loan first.', icon: 'info-circle', iconColor: 'text-primary' });
    return;
  }
  if (!(await confirmLive('Update this loan from Dime? Dime\'s figures will replace the ones saved here.'))) return;
  MosyNotify({ message: 'Getting the loan from Dime…', icon: 'refresh', addTimer: false });
  const res = await dimePost({ action: 'syncLoan', loanId: loan.loan_id });
  const ok = res?.status === 'success' && res.result?.ok !== false;
  MosyNotify({ message: res?.note || res?.message || 'Could not get the loan from Dime.', icon: ok ? 'check-circle' : 'times-circle', iconColor: ok ? 'text-success' : 'text-danger' });
  if (ok) refresh?.();
}

// Pulls the client's loans from Dime into Loans (adds new ones, updates known ones).
async function syncClientLoans({ rows, refresh }) {
  const client = rows?.[0];
  if (!client?.client_id || !client.national_id_number) {
    MosyNotify({ message: 'The client needs to be saved with an ID number first.', icon: 'info-circle', iconColor: 'text-primary' });
    return;
  }
  if (!(await confirmLive(`Pull ${client.name || 'this client'}'s loans from Dime into Simu Kopa?`))) return;
  MosyNotify({ message: 'Getting the loans from Dime…', icon: 'refresh', addTimer: false });
  const res = await dimePost({ action: 'syncLoans', clientId: client.client_id });
  const ok = res?.status === 'success' && res.result?.ok !== false;
  MosyNotify({ message: res?.note || res?.message || 'Could not get the loans from Dime.', icon: ok ? 'check-circle' : 'times-circle', iconColor: ok ? 'text-success' : 'text-danger' });
  if (ok) refresh?.();
}

// Add a repayment by hand. The row tells us where we were opened from: an allocation has a loan,
// a device has a device id, a client has a client id.
function addRepayment({ rows, refresh }) {
  const row = rows?.[0];
  const source = row?.loan_id ? { loanId: row.loan_id } : row?.device_id ? { deviceId: row.device_id } : row?.client_id ? { clientId: row.client_id } : null;
  if (!source) {
    MosyNotify({ message: 'Save the record first.', icon: 'info-circle', iconColor: 'text-primary' });
    return;
  }
  const title = row.name || row.model_name || row.loan_id || row.device_id;
  openDimeCard('Add repayment', React.createElement(RepaymentModal, { key: `repay-${Date.now()}`, source, title, onDone: refresh }));
}

export const dimeActions = {
  add_repayment: addRepayment,
  sync_client_loans: syncClientLoans,
  sync_loan: syncLoan,
  set_expiry: (ctx) => { open('Set expiry', DimeExpiryModal, ctx, { currentDate: ctx.rows?.[0]?.next_expiration_date }); },
  freeze_customer: (ctx) => customerControl('freeze', ctx),
  unfreeze_customer: (ctx) => customerControl('unfreeze', ctx),
  adjust_loan_limit: (ctx) => customerControl('loanLimit', ctx),
  allocate_to_client: (ctx) => { allocateToClient(ctx); },
  activate_device: activateDevice,
  check_device_status: (ctx) => { open('Device status', DeviceStatus, ctx, {}, true); },
  refresh_lock_status: refreshLockStatus,
  sync_client_dime: syncClient,
  allocate_device: (ctx) => { open('Issue device', DimeAllocateModal, ctx); },
  lock_device: (ctx) => { open('Lock device', DimeLockModal, ctx, { flag: 'LOCK' }); },
  unlock_device: (ctx) => { open('Unlock device', DimeLockModal, ctx, { flag: 'UNLOCK' }); },
};
