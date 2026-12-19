'use client';
// The table of m-pesa transactions. Columns and buttons come from TransactionsSchema.js.
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import { TransactionsSchema } from '../TransactionsSchema';
import TransactionsActions from '../logicControl/actionsRegistry';

export default function TransactionsList() {
  return (
    <SmartGridClean
      moduleActions={TransactionsActions}
      schema={TransactionsSchema}
      title={TransactionsSchema.label}
      description="Payments received on your paybill and till numbers"
      customProfilePath="./profile"
    />
  );
}
