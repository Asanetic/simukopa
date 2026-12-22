// Browser side of /api/dimev3/dime. No secrets here.
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { hiveRoutes } from '../../appConfigs/hiveRoutes';

const url = `${hiveRoutes.hiveBaseRoute}/api/dimev3/dime`;
const offline = (err) => ({ status: 'error', message: err.message });

export const dimeGet = (params) => mosyGetData({ endpoint: url, params });
// The Add repayment screen has its own route (partner payments, not the Dime lock/enroll one).
const repaymentUrl = `${hiveRoutes.hiveBaseRoute}/api/dimev3/addrepayment`;
export const repaymentGet = (params) => mosyGetData({ endpoint: repaymentUrl, params });
export const repaymentPost = (data) => mosyPostData({ url: repaymentUrl, data }).catch(offline);
export const dimePost = (data) => mosyPostData({ url, data }).catch(offline);
