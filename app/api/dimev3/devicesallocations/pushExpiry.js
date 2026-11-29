// Sends a changed Next Expiration Date to the phone: PayTrigger has no update call, so it is enrolled again with the new date.
import { mosyQddata, mosySqlUpdate } from '../../apiUtils/dataControl/dataUtils';
import { enrollDevice } from '../../agent/dime';

const day = (value) => (value ? String(value).slice(0, 10) : '');

// returns a note for the save message, or '' when the date did not change
export async function pushExpiry(previous, body) {
  const next = day(body.next_expiration_date);
  if (!next || next === day(previous?.next_expiration_date)) return '';

  const device = await mosyQddata('devices_list', 'device_id', String(body.device_id || previous.device_id).replace(/[^\w-]/g, ''));
  const imei = String(device?.imei1 || device?.imei2 || '').replace(/\D/g, '');
  const epoch = Math.floor(Date.parse(`${next}T23:59:59+03:00`) / 1000);

  let problem = '';
  if (!/^\d{15,18}$/.test(imei)) problem = 'the device has no valid IMEI';
  else if (!(epoch > Date.now() / 1000)) problem = 'the date is in the past';
  else if (!(await enrollDevice(device, imei, epoch))) problem = 'PayTrigger refused or could not be reached';
  if (!problem) return ' Expiry updated on PayTrigger.';

  // keep the old date, so the record matches the phone and saving again retries
  await mosySqlUpdate('devices_allocations', { next_expiration_date: day(previous.next_expiration_date) || null }, {}, `primkey='${Number(previous.primkey)}'`);
  return ` Expiry NOT changed: ${problem}.`;
}
