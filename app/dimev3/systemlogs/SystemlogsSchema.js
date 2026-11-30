import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';

const apiRoutes = getApiRoutes();
const text = (key, label, extra = {}) => ({ key, label, type: 'text', editable: false, ...extra });

export const SystemlogsSchema = {
  entity: 'system_logs',
  label: 'System Logs',
  singular: 'System Log',
  apiBase: apiRoutes.systemlogs.base,
  gridOptions: { checkBoxes: false },
  multiGridRows: [],
  rowLinks: [],
  customBlocks: [],
  fieldGroups: [],
  actions: [],
  filters: [{ key: 'all', label: 'All', query: {} }],
  profileActions: [
    { key: 'view', label: 'View more', rowAction: false },
    { key: 'log_details', label: 'Details', icon: 'eye', type: 'action', grid: false, form: false, rowAction: true },
  ],
  showInList: ['row_count', 'created_at', 'category', 'action', 'status', 'http', 'user_name', 'response'],
  exportColumns: ['created_at', 'category', 'action', 'status', 'http', 'url', 'user_name', 'trace'],
  sections: [],
  fields: [
    { key: 'primkey', label: 'Primkey', type: 'number', system: true, editable: false },
    text('log_id', 'Log Id', { system: true }),
    { key: 'created_at', label: 'When (EAT)', type: 'datetime', editable: false },
    text('category', 'Type', { badges: { dime: 'blue', sms: 'purple', agent: 'green' } }),
    text('action', 'Action'),
    text('status', 'Status', { badges: { success: 'green', failed: 'red', simulated: 'amber' } }),
    text('http', 'HTTP'),
    text('user_name', 'User'),
    text('response', 'Response', { type: 'textarea' }),
    text('url', 'URL'),
    text('trace', 'Trace'),
    { key: 'row_count', label: '#', type: 'number', computed: true, editable: false },
  ],
};
