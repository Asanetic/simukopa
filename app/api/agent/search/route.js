import { query, agentRoute, ALL_ISSUES } from '../agentDb';

// Own customers match partially. Anyone else in the site only matches a full ID or phone number,
// so agents can find an existing customer without being able to browse everybody's details.
export const GET = agentRoute(async (request, { agentId, siteId }) => {
  const q = (new URL(request.url).searchParams.get('q') || '').trim();
  if (q.length < 3) return { results: [] };

  const like = `%${q}%`;
  const digits = q.replace(/\D/g, '');
  const phone = digits.length >= 9 ? digits.slice(-9) : null;
  const rows = await query(
    `SELECT c.client_id AS id, c.name, c.phone, c.national_id_number AS idNumber,
       (SELECT COALESCE(a.status, '') FROM ${ALL_ISSUES} a WHERE a.client_id = c.client_id ORDER BY a.allocation_date DESC LIMIT 1) AS allocation
     FROM clients c
     WHERE (? IS NULL OR c.hive_site_id = ?)
       AND ((c.registered_by = ? AND (c.name LIKE ? OR c.phone LIKE ? OR c.national_id_number LIKE ?))
         OR c.national_id_number = ?
         OR RIGHT(REPLACE(c.phone, ' ', ''), 9) = ?)
     ORDER BY c.name LIMIT 20`,
    [siteId, siteId, agentId, like, like, like, q, phone]
  );

  return {
    results: rows.map(({ allocation, ...c }) => ({
      ...c,
      status: allocation === null ? 'Needs device' : String(allocation).toLowerCase() === 'returned' ? 'Returned' : 'Issued',
    })),
  };
});
