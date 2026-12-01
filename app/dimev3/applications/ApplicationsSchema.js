// FRONTEND schema for agent applications (same shape as Issued Devices).
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';
import { resolveField } from '../DataControl/dimev3Schema';

const moduleApi = getApiRoutes().applications.base;
const open = (record) => record?.review_status !== 'Approved';
const act = (key, label, icon, variant, showIf = open) =>
  ({ key, label, icon, variant, type: 'action', editOnly: true, grid: false, form: true, rowAction: true, role: 'manage_devicesallocations', showIf });
const filter = (key, label, icon, role) =>
  ({ key, label, icon, variant: 'outline-primary', type: 'action', grid: true, form: false, rowAction: false, role });
const read = (key, label, type = 'text') => ({ key, label, type, computed: true });

export const ApplicationsSchema = {
  entity: 'device_applications',
  label: 'Applications',
  singular: 'Application',
  apiBase: moduleApi,
  moduleRole: 'view_devicesallocations',
  gridOptions: { checkBoxes: false },
  multiGridRows: [],
  rowLinks: [],
  customBlocks: [],
  fieldGroups: [],

  profileActions: [
    { key: 'back', label: 'Back to list', icon: 'arrow-left', variant: 'outline-secondary', navigateTo: '/dimev3/applications/list', grid: false, form: true },
    { key: 'view', label: 'Open application', icon: 'folder-open', rowAction: true },
    act('approve_application', 'Approve', 'check', 'outline-success'),
    act('reject_application', 'Reject', 'times', 'outline-danger', (record) => record?.review_status === 'Pending'),
    act('remark_application', 'Remark', 'comment', 'outline-secondary'),
    filter('filter_applications_review_status', 'Filter by review status', 'check-square'),
    filter('filter_applications_allocation_date', 'Filter by date applied', 'calendar'),
    filter('filter_applications_clients', 'Filter by Client', 'filter', 'view_clients'),
    filter('filter_applications_deviceslist', 'Filter by Device', 'filter', 'view_deviceslist'),
  ],

  showInList: ['row_count', 'name', 'phone', 'model_name', 'allocation_date', 'review_status', 'next_of_kin_provided', 'mpesa_statement_provided', 'review_remark', 'agent_name', 'deposit', 'loan_principal', 'loan_paid'],
  exportColumns: ['location_id', 'client_id', 'device_id', 'loan_id', 'allocation_date', 'allocated_by', 'review_status', 'review_remark'],

  sections: [
    { key: 'application', label: 'Application', columns: 3, fields: ['client_id', 'phone', 'id_number', 'device_id', 'imei', 'loan_id', 'allocated_by', 'allocation_date'] },
    { key: 'checks', label: 'Checks', columns: 2, fields: ['next_of_kin_provided', 'mpesa_statement_provided'] },
    { key: 'loan', label: 'Loan', columns: 4, fields: ['rate_per_month', 'term_months', 'processing_fee', 'payday_note', 'deposit', 'loan_principal', 'loan_interest', 'loan_paid', 'loan_balance'] },
    { key: 'photos', label: 'Photos', columns: 3, fields: ['passport', 'id_front', 'id_back', 'box_photo', 'customer_photo'] },
    { key: 'review', label: 'Application Review', columns: 3, fields: ['review_status', 'review_remark', 'reviewed_by', 'reviewed_at'] },
  ],

  // everything is read-only: changes happen through Approve / Reject / Remark
  fields: [
    { key: 'primkey', primkey: true, label: 'Primkey', type: 'number', system: true },
    { key: 'location_id', label: 'Application Id', type: 'text', system: true },
    ...resolveField('client_id', { as: 'name', colSpan: 4 }),
    read('phone', 'Phone'),
    read('id_number', 'ID Number'),
    ...resolveField('device_id', { as: 'model_name', colSpan: 4 }),
    read('imei', 'IMEI'),
    ...resolveField('loan_id', { colSpan: 4 }),
    ...resolveField('allocated_by', { as: 'agent_name', label: 'Agent', colSpan: 4 }, { label: 'Agent' }),
    { key: 'allocation_date', label: 'Date Applied', type: 'datetime' },
    read('deposit', 'Deposit', 'money'),
    read('loan_principal', 'Principal', 'money'),
    read('loan_interest', 'Interest', 'money'),
    read('loan_paid', 'Amount Paid', 'money'),
    read('loan_balance', 'Balance', 'money'),
    read('passport', 'Customer', 'image'),
    read('id_front', 'ID Front', 'image'),
    read('id_back', 'ID Back', 'image'),
    { key: 'box_photo', label: 'Box & IMEI', type: 'image', colSpan: 4 },
    { key: 'customer_photo', label: 'Customer with phone & ID', type: 'image', colSpan: 4 },
    { key: 'review_status', label: 'Review', type: 'text', badges: { Pending: 'amber', Approved: 'green', Rejected: 'red' } },
    { key: 'review_remark', label: 'Review Remark', type: 'textarea' },
    { key: 'reviewed_by', label: 'Reviewed By', type: 'text' },
    { key: 'reviewed_at', label: 'Reviewed At', type: 'datetime' },
    { key: 'next_of_kin_provided', label: 'Next of Kin Provided', type: 'text', editable: false, badges: { Yes: 'green', No: 'red' } },
    { key: 'mpesa_statement_provided', label: 'M-Pesa Statement Provided', type: 'text', editable: false, badges: { Yes: 'green', No: 'red' } },
    { key: 'rate_per_month', label: 'Rate / Month (%)', type: 'number' },
    { key: 'term_months', label: 'Term (Months)', type: 'number' },
    { key: 'processing_fee', label: 'Processing Fee', type: 'money' },
    { key: 'payday_note', label: 'Payday / Notes', type: 'text' },
    { key: 'row_count', label: '#', type: 'number', computed: true },
  ].map((f) => ({ ...f, editable: false })),

  filters: [{ key: 'all', label: 'All', query: {} }],
  actions: [],
};
