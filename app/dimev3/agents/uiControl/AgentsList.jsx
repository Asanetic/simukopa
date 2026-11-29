'use client';
import { AgentsSchema } from '../AgentsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import AgentsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function AgentsList() {
//   return <SmartGrid moduleActions={AgentsActions} schema={AgentsSchema} title="Agents" />;
// }PaidInvoicesSchema.label
export default function AgentsList({
  fixedQuery = {},
  dataOut = {},
  title = AgentsSchema.label,
  description = `${AgentsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = AgentsActions,
  schema = AgentsSchema,
  hiddenActions=[],

}) {
  return (
    <GridViewSwitcher
      table={SmartGridClean}
      sheet={ExcelSheetGrid}
      start="table"
      moduleActions={moduleActions}
      schema={schema}
      title={title}
      description={description}
      customProfilePath={customProfilePath}
      fixedQuery={fixedQuery}
      dataOut={dataOut}
      hiddenActions={hiddenActions}
    />
  );
}