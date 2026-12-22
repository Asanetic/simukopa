// What the M-Pesa Transactions screen shows. Payments arrive from Safaricom, so nothing here can be edited.
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';

const text = (key, label) => ({ key, label, type: 'text', editable: false });

export const TransactionsSchema = {
  entity: 'transactions',
  label: 'M-Pesa Transactions',
  singular: 'M-Pesa Transaction',
  apiBase: getApiRoutes().transactions.base,
  moduleRole: 'view_transactions',
  gridOptions: { checkBoxes: false },
  rowLinks: [],
  customBlocks: [],
  fieldGroups: [],
  actions: [],
  profileActions: [
    // payments have no profile page, so the default "View more" is hidden
    { key: 'view', label: 'View', rowAction: false },
    // row menu on the grid: the client whose ID number is the account number
    { key: 'view_client', label: 'View client', icon: 'user', type: 'action', grid: false, form: false, rowAction: true, role: 'view_clients' },
  ],
  showInList: ['row_count', 'trx_date', 'trx_id', 'amount', 'BusinessShortCode', 'BillRefNumber', 'FirstName', 'LastName'],
  exportColumns: ['trx_date', 'trx_id', 'amount', 'BusinessShortCode', 'BillRefNumber', 'FirstName', 'LastName'],
  sections: [],
  fields: [
    { key: 'primkey', label: 'Primkey', type: 'number', system: true, editable: false },
    { key: 'record_id', label: 'Record Id', type: 'text', system: true, editable: false },
    text('trx_date', 'Paid On'),
    text('trx_id', 'M-Pesa Receipt'),
    { key: 'amount', label: 'Amount (KES)', type: 'money', editable: false },
    text('BusinessShortCode', 'Paybill / Till'),
    text('BillRefNumber', 'Account Number'),
    text('FirstName', 'First Name'),
    text('LastName', 'Last Name'),
    { key: 'row_count', label: '#', type: 'number', computed: true, editable: false },
    text('MSISDN', 'Phone'),
  ],
  filters: [{ key: 'all', label: 'All', query: {} }],
};
