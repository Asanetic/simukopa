import { dimeUserMessage } from '../../../integrations/dime/client';
import { agentRoute, AgentError } from '../agentDb';
import { dime } from '../dime';

// Dime loan products, searched by part of the name
export const GET = agentRoute(async (request) => {
  const term = (new URL(request.url).searchParams.get('term') || '').trim();
  const result = await dime().products({ name: term });
  if (!result.ok) throw new AgentError(`Could not load loan products. ${dimeUserMessage(result)}`, 502);

  const list = result.data?.results || (Array.isArray(result.data) ? result.data : []);
  return { products: list.map((p) => ({ id: p.id, name: p.name, settings: p.settings })) };
});
