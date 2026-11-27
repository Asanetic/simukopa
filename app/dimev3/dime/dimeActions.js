// Action-registry entries shared by the Devices and Allocations modules. Both row types carry device_id.
import React from 'react';
import { DimeShell, openDimeCard } from './dimeUi';
import DimeAllocateModal from './DimeAllocateModal';
import DimeLockModal from './DimeLockModal';
import DimeRegisterForm, { registrationFromClient } from './DimeRegisterForm';
import { dimeGet } from './dimeApi';

function open(title, Component, { rows, refresh }, props = {}) {
  const deviceId = rows?.[0]?.device_id;
  if (!deviceId) return { ok: false, message: 'Save the record with a device first.' };
  openDimeCard(title, React.createElement(Component, { key: `${deviceId}-${Date.now()}`, deviceId, onDone: refresh, ...props }));
  return { ok: true };
}

async function syncClient({ rows, refresh }) {
  const client = rows?.[0];
  if (!client?.client_id) return { ok: false, message: 'Open a saved client first.' };
  const res = await dimeGet({ view: 'mode' });
  if (res?.status !== 'success') return { ok: false, message: res?.message || 'Could not reach the server.' };
  openDimeCard('Sync to Dime', React.createElement(
    DimeShell,
    { key: `${client.client_id}-${Date.now()}`, icon: 'refresh', title: 'Sync to Dime', subtitle: client.name },
    React.createElement(DimeRegisterForm, { initial: registrationFromClient(client), clientId: client.client_id, sample: res.mode.sample, onDone: refresh }),
  ));
  return undefined;
}

export const dimeActions = {
  sync_client_dime: syncClient,
  allocate_device: (ctx) => { open('Allocate device', DimeAllocateModal, ctx); },
  lock_device: (ctx) => { open('Lock device', DimeLockModal, ctx, { flag: 'LOCK' }); },
  unlock_device: (ctx) => { open('Unlock device', DimeLockModal, ctx, { flag: 'UNLOCK' }); },
};
