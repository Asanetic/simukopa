// Action-registry entries: send_sms and call_contact. Work from a row, a profile or a bare toolbar button.
import React from 'react';
import { openDimeCard } from '../dime/dimeUi';
import CallModal from './CallModal';
import SmsModal from './SmsModal';

function open(title, Component, { rows, refresh }) {
  const row = rows?.length === 1 ? rows[0] : null;
  openDimeCard(title, React.createElement(Component, { key: `${title}-${Date.now()}`, row, onDone: refresh }));
}

export const commsActions = {
  send_sms: (ctx) => { open('Send SMS', SmsModal, ctx); },
  call_contact: (ctx) => { open('Call client', CallModal, ctx); },
};
