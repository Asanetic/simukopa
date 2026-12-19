// What the Payment Settings screens show: the paybill / till numbers whose payments belong to this business.
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';

export const PaymentsettingsSchema = {
  entity: 'payment_settings',
  label: 'Payment Settings',
  singular: 'Payment Setting',
  apiBase: getApiRoutes().paymentsettings.base,
  moduleRole: 'view_payment_settings',
  gridOptions: { checkBoxes: false },
  rowLinks: [],
  customBlocks: [],
  fieldGroups: [],
  actions: [],
  profileActions: [
    { key: 'back', label: 'Back to list', icon: 'arrow-left', variant: 'outline-secondary', navigateTo: '/dimev3/paymentsettings/list', grid: false, form: true },
    { key: 'save', label: 'Save', icon: 'save', variant: 'primary', grid: false, form: true, rowAction: false },
    { key: 'delete', label: 'Delete', icon: 'trash', variant: 'outline-danger', confirm: 'Delete this short code? New payments to it will no longer show under your business.', editOnly: true, grid: false, form: true, rowAction: true },
    { key: 'view', label: 'Edit', icon: 'edit', rowAction: true },
    { key: 'new', label: 'New Short Code', icon: 'plus', variant: 'outline-primary', navigateTo: '/dimev3/paymentsettings/profile', grid: true, form: false, rowAction: false },
  ],
  showInList: ['row_count', 'mpesa_short_code', 'settings_name', 'created_at'],
  exportColumns: ['mpesa_short_code', 'settings_name'],
  sections: [{ key: 'short_code', label: 'M-Pesa Short Code', columns: 2, fields: ['mpesa_short_code', 'settings_name'] }],
  fields: [
    { key: 'primkey', label: 'Primkey', type: 'number', system: true, editable: false },
    { key: 'record_id', label: 'Record Id', type: 'text', system: true, editable: false },
    { key: 'mpesa_short_code', label: 'Paybill or Till Number', type: 'text', title: true, required: true },
    { key: 'settings_name', label: 'Name', type: 'text', required: true },
    { key: 'created_at', label: 'Added On', type: 'datetime', editable: false },
    { key: 'row_count', label: '#', type: 'number', computed: true, editable: false },
  ],
  filters: [{ key: 'all', label: 'All', query: {} }],
};
