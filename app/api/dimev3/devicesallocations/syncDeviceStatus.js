import { mosySqlUpdate, mosyFlexQuickSel, mmres } from '../../apiUtils/dataControl/dataUtils';

// A device is 'issued' while it has any allocation that is not 'returned' (or an open application), otherwise 'available'.
// A failure here is logged, never fails the allocation change that was already saved.
export async function syncDeviceStatus(...deviceIds) {
  for (const deviceId of new Set(deviceIds.filter(Boolean).map(String))) {
    try {
      const where = `device_id='${mmres(deviceId)}'`;
      const active = await mosyFlexQuickSel('devices_allocations', 'primkey', `WHERE ${where} AND LOWER(COALESCE(status,'')) <> 'returned' LIMIT 1`);
      // an application awaiting a decision also holds the device
      const held = active.length ? active : await mosyFlexQuickSel('device_applications', 'primkey', `WHERE ${where} AND review_status <> 'Approved' LIMIT 1`);
      await mosySqlUpdate('devices_list', { status: held.length ? 'issued' : 'available' }, {}, where);
    } catch (err) {
      console.error(`Could not update status of device ${deviceId}:`, err.message);
    }
  }
}
