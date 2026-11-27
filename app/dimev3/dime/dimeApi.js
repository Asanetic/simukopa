// Browser side of /api/dimev3/dime. No secrets here.
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { hiveRoutes } from '../../appConfigs/hiveRoutes';

const url = `${hiveRoutes.hiveBaseRoute}/api/dimev3/dime`;
const offline = (err) => ({ status: 'error', message: err.message });

export const dimeGet = (params) => mosyGetData({ endpoint: url, params });
export const dimePost = (data) => mosyPostData({ url, data }).catch(offline);
