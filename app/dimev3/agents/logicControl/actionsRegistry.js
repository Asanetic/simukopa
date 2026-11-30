/**
 * Register real behavior here, once per action key. Both grid rowLinks
 * AND profile-level buttons (schema.profileActions) route through this
 * SAME registry — one place to add new behavior, works everywhere.
 *
 * Every registered function receives ONE ctx object instead of a fixed
 * list of positional args — see actionRegistryDocs.md (same folder) for
 * the full ctx field list and worked examples for every action shape
 * used elsewhere in this app (cross-module popups, preset create forms,
 * quick-edit modals, grid-toolbar smart filters, sending messages, etc).
 * Copy the block that matches what you're building from there.
 *
 * NOTE: "delete" and "clone" are intercepted directly by
 * useEntityFormController before they ever reach this registry — don't
 * register functions under those two keys, they will never fire.
 */

import { MosyNotify } from '../../../MosyUtils/ActionModals';
import SetPasswordForm from "./SetPasswordForm";
// <auto-relations:imports>
import React from 'react';
import { MosyCard } from "../../../components/MosyCard";
import { openSmartTagFilter } from "../../moduleControl/UiControl/smartFilterActions";
import { openSmartDateFilter } from "../../moduleControl/UiControl/smartFilterActions";
// </auto-relations:imports>


const AgentsActions = {
  view_agents_clients: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.user_no) return;
    const { default: ClientsList } = await import('../../clients/uiControl/ClientsList');
    const fixedQuery = { registeredBy: btoa(row.user_no) };
    const table = 'clients';
    const href = `/dimev3/clients/list?${new URLSearchParams({ [`${table}_mosyfilter`]: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', <>
      <ClientsList customProfilePath="../clients/profile" title={`Clients — ${row.name}`} fixedQuery={fixedQuery} hiddenActions={['new']} />
      <button type="button" className="btn btn-link" onClick={() => router?.push(href)}>View more</button>
    </>, true, 'modal4', 'mosycard_wide');
  },
  view_agents_devicesallocations: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.user_no) return;
    const { default: DevicesallocationsList } = await import('../../devicesallocations/uiControl/DevicesallocationsList');
    const fixedQuery = { allocatedBy: btoa(row.user_no) };
    const table = 'devices_allocations';
    const href = `/dimev3/devicesallocations/list?${new URLSearchParams({ [`${table}_mosyfilter`]: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', <>
      <DevicesallocationsList customProfilePath="../devicesallocations/profile" title={`Issued devices — ${row.name}`} fixedQuery={fixedQuery} hiddenActions={['new']} />
      <button type="button" className="btn btn-link" onClick={() => router?.push(href)}>View more</button>
    </>, true, 'modal4', 'mosycard_wide');
  },
  set_agent_password: ({ rows }) => {
    const agent = rows?.[0];
    if (agent?.record_id) MosyCard("Change password / PIN", <SetPasswordForm agent={agent} />);
  },

  // Bound by gridOptions.checkFunction in schema.js. Fires with every row
  // the user ticked in the grid's checkbox column. Swap the display-name
  // fallback chain for whatever field this module's rows actually have.
  gridCheckBoxAction: async ({ rows }) => {
    const displayName = (row) => row?.title || row?.name || row?.record_id || 'record';
    MosyNotify({ message: `${rows.length} record(s) selected: ${rows.map(displayName).join(', ')}` });
  },

  // Add more as needed — see actionRegistryDocs.md for patterns to copy.
  // Every one of them gets whatever's on ctx: { rows, schema, router,
  // refresh, create, update, remove, filter, setFilterValue,
  // setAdvancedQuery, setDateRange, applyFilter, clearFilterValue }.

  // <auto-relations:actions>
  filter_agents_account_status: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by account status',
    columnKey: 'account_status',
    combine: true,
  }),

  filter_agents_last_seen: (ctx) => openSmartDateFilter(ctx, {
    title: 'Filter by last seen',
    columnKey: 'last_seen',
    inputType: 'datetime-local',
    combine: true,
  }),


  filter_agents_token_status: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by token status',
    columnKey: 'token_status',
    combine: true,
  }),

  filter_agents_user_gender: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by user gender',
    columnKey: 'user_gender',
    combine: true,
  }),

  filter_agents_user_role: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by user role',
    columnKey: 'user_role',
    combine: true,
  }),
  // </auto-relations:actions>
};


export default AgentsActions
