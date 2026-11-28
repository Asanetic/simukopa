'use client';
import { useEffect, useState } from 'react';
import DynamicFormPro from '../moduleControl/UiControl/Dynamicformpro';
import { useEntityFormController } from '../moduleControl/dataControl/useEntityFormController';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { saveCompanyTheme } from '../../MosyUtils/companyTheme';
import saAuthConfigs from '../../auth/featureConfig/saAuthConfigs';
import { BrandingSchema } from './BrandingSchema';

const ownCompany = async () => (await mosyGetData({ endpoint: BrandingSchema.apiBase }))?.data?.[0] || null;

// after a save, show the new branding straight away
const applySaved = async () => {
  const company = await ownCompany();
  if (company) saveCompanyTheme(saAuthConfigs.sessionPrefix, company);
};

function BrandingForm({ id }) {
  const form = useEntityFormController(BrandingSchema, {}, { id, syncUrl: false, onDone: applySaved });
  return <DynamicFormPro controller={form} eyebrow="Settings" title="Business Profile" />;
}

export default function BrandingProfile() {
  const [id, setId] = useState(); // undefined = loading, '' = no profile yet

  useEffect(() => {
    ownCompany().then((company) => setId(company ? window.btoa(String(company.primkey)) : ''));
  }, []);

  if (id === undefined) return <div className="p-5 text-center">Loading…</div>;
  return <BrandingForm id={id || undefined} />;
}
