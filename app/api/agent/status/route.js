import { dimeUserMessage } from '../../../integrations/dime/client';
// PayTrigger state of a device this agent issued.
import { query, agentRoute, AgentError, ALL_ISSUES } from '../agentDb';
import { dime } from '../dime';
import { interpretDeviceState } from '../../../integrations/dime/interpret';

export const GET = agentRoute(async (request, { agentId }) => {
  const id = new URL(request.url).searchParams.get('allocation') || '';
  const [row] = await query(
    `SELECT d.device_id, d.imei1, d.imei2 FROM ${ALL_ISSUES} a JOIN devices_list d ON d.device_id = a.device_id
     WHERE a.location_id = ? AND a.allocated_by = ?`,
    [id, agentId]
  );
  if (!row) throw new AgentError('Device not found.', 404);

  const imei = String(row.imei1 || row.imei2 || '').replace(/[^0-9]/g, '');
  const result = await dime().deviceState({ imei });
  if (!result.ok) throw new AgentError(`Could not get the device status. ${dimeUserMessage(result)}`, 502);

  const verdict = interpretDeviceState(result.data);
  if (!result.sample && verdict.state !== 'UNKNOWN') {
    await query('UPDATE devices_list SET lock_status = ? WHERE device_id = ?', [verdict.state.toLowerCase(), row.device_id]);
  }
  return { headline: verdict.headline, details: verdict.details, reasons: verdict.reasons, sample: !!result.sample };
});
