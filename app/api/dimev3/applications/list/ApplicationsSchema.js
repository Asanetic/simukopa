// BACKEND schema for agent applications. UI lives in app/dimev3/applications/ApplicationsSchema.js
import { resolveJoin } from '../../dimev3Schema';

export const ApplicationsSchema = {
  entity: 'device_applications',

  fields: [
    { key: 'primkey', type: 'number', system: true, editable: false },
    { key: 'location_id', type: 'text', system: true, editable: false },
    { key: 'device_id', type: 'text', searchable: true },
    { key: 'loan_id', type: 'text', searchable: true },
    { key: 'client_id', type: 'text', searchable: true },
    { key: 'allocated_by', type: 'text', searchable: true },
    { key: 'allocation_date', type: 'datetime' },
    { key: 'box_photo', type: 'image' },
    { key: 'customer_photo', type: 'image' },
    { key: 'review_status', type: 'groupedSelect', endpoint: '/api/dimev3/applications/list', groupByField: 'review_status', searchable: true },
    { key: 'review_remark', type: 'textarea', searchable: true },
    { key: 'reviewed_by', type: 'text' },
    { key: 'reviewed_at', type: 'datetime' },
    { key: 'hive_site_id', type: 'text', searchable: true },
    { key: 'hive_site_name', type: 'text', searchable: true },
    { key: 'next_of_kin_provided', type: 'text' },
    { key: 'mpesa_statement_provided', type: 'text' },
    { key: 'rate_per_month', type: 'number' },
    { key: 'term_months', type: 'number' },
    { key: 'processing_fee', type: 'number' },
    { key: 'payday_note', type: 'text' },
    { key: 'row_count', type: 'number', computed: true, editable: false },
  ],

  batchMutations: {
    ...resolveJoin('device_id', { as: 'model_name' }),
    ...resolveJoin('client_id', { as: 'name' }),
    ...resolveJoin('allocated_by', { as: 'agent_name' }),
    loan_totals: { type: 'loan_totals', link: 'loan_id:loan_id' },
    client_details: { type: 'join', table: 'clients', link: 'client_id:client_id', select: { phone: 'phone', id_number: 'national_id_number', passport: 'photo', id_front: 'id_front', id_back: 'id_back' } },
    loan_deposit: { type: 'join', table: 'loans', link: 'loan_id:loan_id', select: { deposit: 'deposit' } },
    device_imei: { type: 'join', table: 'devices_list', link: 'device_id:device_id', select: { imei: 'imei1' } },
  },

  // same access as Issued Devices
  roles: { view: 'view_devicesallocations', manage: 'manage_devicesallocations' },
};
