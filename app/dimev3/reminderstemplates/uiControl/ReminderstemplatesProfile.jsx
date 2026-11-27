'use client';
import { useSearchParams } from 'next/navigation';
import DynamicForm from '../../moduleControl/UiControl/DynamicForm';
import { ReminderstemplatesSchema } from '../ReminderstemplatesSchema';
import { useEntityFormController } from '../../moduleControl/dataControl/useEntityFormController';
import { mosyGetSchemaTitle } from '../../../MosyUtils/hiveUtils';
import ReminderstemplatesActions from '../logicControl/actionsRegistry';
import DynamicFormPro from '../../moduleControl/UiControl/Dynamicformpro';

// ReminderstemplatesProfile — pure shell. It resolves the id, wires up the
// controller, and hands DynamicForm the two strings that make this page
// look like a Company profile: `eyebrow` and `title`. DynamicForm owns
// every pixel of how those get laid out and styled (including the
// profileActions toolbar) — this file has no markup of its own. Point
// the same pattern at a different schema and both the fields AND the
// header/button set change with zero edits here.
export default function ReminderstemplatesProfile({ id: idProp, onDone, hiddenActions = [], presetValues, schemaOverride }) {
  const searchParams = useSearchParams();
  const schema = schemaOverride || ReminderstemplatesSchema;
  const id = idProp ?? searchParams.get(`${ReminderstemplatesSchema.entity}_dataNode`);
  const form = useEntityFormController(schema, ReminderstemplatesActions, {
    id,
    onDone,
    redirectOnDelete: './list',
    initialValues: presetValues,
  });

  return (
    <DynamicFormPro
      controller={form}
      eyebrow={form.isEditing ? `${schema.singular || schema.label} Profile` : schema.label}
      title={form.isEditing ? mosyGetSchemaTitle(schema, form.values, '') : `New ${schema.singular || schema.label}`}
      hiddenActions={hiddenActions}
    />
  );
}


 