'use client';
// The table of payment settings. Columns and buttons come from PaymentsettingsSchema.js.
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import { PaymentsettingsSchema } from '../PaymentsettingsSchema';
import PaymentsettingsActions from '../logicControl/actionsRegistry';

export default function PaymentsettingsList() {
  return (
    <SmartGridClean
      moduleActions={PaymentsettingsActions}
      schema={PaymentsettingsSchema}
      title={PaymentsettingsSchema.label}
      description="The paybill and till numbers that receive your payments"
      customProfilePath="./profile"
    />
  );
}
