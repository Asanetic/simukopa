// Business Profile: one record per site, edited with the module-control form.
import { hiveRoutes } from '../../appConfigs/hiveRoutes';
import BrandPreview from './BrandPreview';

export const BrandingSchema = {
  entity: 'companies',
  label: 'Business Profile',
  singular: 'Business Profile',
  apiBase: `${hiveRoutes.hiveBaseRoute}/api/dimev3/branding`,
  profileActions: [
    { key: 'save', label: 'Save', icon: 'save', variant: 'primary', grid: false, form: true, rowAction: false },
  ],
  customBlocks: [{ key: 'brand_preview', component: BrandPreview, colSpan: 12 }],
  fieldGroups: [],
  filters: [],
  actions: [],
  sections: [
    { key: 'business', label: 'Business', columns: 2, fields: ['company_name', 'phone', 'email', 'address'] },
    { key: 'colours', label: 'Colours', columns: 2, fields: ['primary_color', 'secondary_color', 'brand_preview'] },
  ],
  fields: [
    { key: 'primkey', label: 'Primkey', type: 'number', system: true, editable: false },
    { key: 'company_name', label: 'Business name', type: 'text', title: true },
    { key: 'phone', label: 'Phone', type: 'tel' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'address', label: 'Address', type: 'text' },
    { key: 'primary_color', label: 'Primary colour', type: 'color' },
    { key: 'secondary_color', label: 'Secondary colour', type: 'color' },
  ],
};
