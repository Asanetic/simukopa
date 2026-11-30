// Action-registry entries shared by the Devices and Allocations modules. Both row types carry device_id.
import React from 'react';
import { DimeShell, openDimeCard } from './dimeUi';
import DimeAllocateModal from './DimeAllocateModal';
import DimeLockModal from './DimeLockModal';
import DeviceStatus from './DeviceStatus';
import DimeBulkSync from './DimeBulkSync';
import ClientAllocate from './ClientAllocate';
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

export const dimeActions = {
  allocate_to_client: (ctx) => { allocateToClient(ctx); },
  activate_device: activateDevice,
  check_device_status: (ctx) => { open('Device status', DeviceStatus, ctx, {}, true); },
  refresh_lock_status: refreshLockStatus,
  sync_client_dime: syncClient,
  allocate_device: (ctx) => { open('Issue device', DimeAllocateModal, ctx); },
  lock_device: (ctx) => { open('Lock device', DimeLockModal, ctx, { flag: 'LOCK' }); },
  unlock_device: (ctx) => { open('Unlock device', DimeLockModal, ctx, { flag: 'UNLOCK' }); },
};
