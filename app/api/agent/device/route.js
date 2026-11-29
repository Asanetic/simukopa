import { agentRoute } from '../agentDb';
import { findDevice } from '../terms';

export const GET = agentRoute(async (request, { siteId }) => {
  const { product } = await findDevice(new URL(request.url).searchParams.get('imei'), siteId);
  return { product };
});
