// Agent corrects a rejected application and sends it back for review.
import { query, transaction, agentRoute, AgentError } from '../agentDb';
import { readPhotos, savePhotos, removePhotos } from '../photos';

// form field -> [table alias, column]
const PHOTOS = {
  passport: ['c', 'photo'], idFront: ['c', 'id_front'], idBack: ['c', 'id_back'],
  boxPhoto: ['a', 'box_photo'], customerPhoto: ['a', 'customer_photo'],
};

export const POST = agentRoute(async (request, { agentId }) => {
  const form = await request.formData();
  const text = (key) => String(form.get(key) ?? '').trim();

  const [row] = await query(
    'SELECT primkey, client_id, review_status FROM device_applications WHERE location_id = ? AND allocated_by = ?',
    [text('allocation'), agentId]
  );
  if (!row) throw new AgentError('Application not found.', 404);
  if (row.review_status !== 'Rejected') throw new AgentError('Only rejected applications can be corrected.', 409);
  if (!text('name')) throw new AgentError('Enter the customer name.');

  const answers = [text('nextOfKin'), text('mpesaStatement')];
  if (!answers.every((answer) => ['Yes', 'No'].includes(answer))) throw new AgentError('Answer the next of kin and M-Pesa statement questions.');

  // only the photos that were retaken
  const sent = Object.fromEntries(Object.keys(PHOTOS).filter((key) => form.get(key)?.size).map((key) => [key, 'new photo']));
  const paths = await savePhotos(await readPhotos(form, sent));
  const columns = (alias) => Object.keys(paths).filter((key) => PHOTOS[key][0] === alias);
  const set = (alias) => columns(alias).map((key) => `, ${PHOTOS[key][1]} = ?`).join('');
  const values = (alias) => columns(alias).map((key) => paths[key]);

  await transaction(async (run) => {
    await run(`UPDATE clients SET name = ?, email = ?, town = ?${set('c')} WHERE client_id = ?`,
      [text('name'), text('email'), text('town'), ...values('c'), row.client_id]);
    await run(`UPDATE device_applications SET review_status = 'Pending', next_of_kin_provided = ?, mpesa_statement_provided = ?${set('a')} WHERE primkey = ?`,
      [...answers, ...values('a'), row.primkey]);
  }).catch(async (err) => { await removePhotos(paths); throw err; });

  return { message: 'Sent for review.' };
});
