// Custom button actions for the M-Pesa Transactions screen. Save and delete are built in.
import React from 'react';
import { MosyCard } from '../../../components/MosyCard';
import ViewAllLink from '../../../components/ViewAllLink';
import { MosyNotify } from '../../../MosyUtils/ActionModals';

const TransactionsActions = {
  // Opens the clients list, already filtered to the client whose ID number was used as the account number.
  view_client: async ({ rows, router }) => {
    const accountNumber = String(rows?.[0]?.BillRefNumber || '').trim();
    if (!accountNumber) {
      MosyNotify({ message: 'This payment has no account number.', icon: 'info-circle', iconColor: 'text-primary' });
      return;
    }
    const { default: ClientsList } = await import('../../clients/uiControl/ClientsList');
    const fixedQuery = { nationalIdNumber: btoa(accountNumber) };
    // "View more" link: the list page reads <entity>_mosyfilter (base64 of "key=<base64 value>")
    const href = `/dimev3/clients/list?${new URLSearchParams({ clients_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(ClientsList, {
        customProfilePath: '../clients/profile',
        title: `Client — ID ${accountNumber}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },
};

export default TransactionsActions;
