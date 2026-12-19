'use client';
// The form for adding or editing one payment setting.
import { useSearchParams } from 'next/navigation';
import DynamicFormPro from '../../moduleControl/UiControl/Dynamicformpro';
import { useEntityFormController } from '../../moduleControl/dataControl/useEntityFormController';
import { mosyGetSchemaTitle } from '../../../MosyUtils/hiveUtils';
import { PaymentsettingsSchema as schema } from '../PaymentsettingsSchema';
import PaymentsettingsActions from '../logicControl/actionsRegistry';

export default function PaymentsettingsProfile() {
  const recordToken = useSearchParams().get(`${schema.entity}_dataNode`);
  const form = useEntityFormController(schema, PaymentsettingsActions, { id: recordToken, redirectOnDelete: './list' });

  return (
    <DynamicFormPro
      controller={form}
      eyebrow={schema.singular}
      title={form.isEditing ? mosyGetSchemaTitle(schema, form.values, '') : `New ${schema.singular}`}
    />
  );
}
