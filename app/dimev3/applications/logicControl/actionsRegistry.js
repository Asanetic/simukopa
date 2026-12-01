import { MosyCard } from '../../../components/MosyCard';
import { openSmartDateFilter, openSmartTagFilter, openSmartMapFilter } from '../../moduleControl/UiControl/smartFilterActions';
import { ClientsSchema } from '../../clients/ClientsSchema';
import { DeviceslistSchema } from '../../deviceslist/DeviceslistSchema';
import ReviewForm from './ReviewForm';

const review = (decision, title) => ({ rows, refresh }) => {
  const row = rows?.[0];
  if (row?.location_id) MosyCard(title, <ReviewForm row={row} decision={decision} onDone={refresh} />);
};

const ApplicationsActions = {
  approve_application: review('Approved', 'Approve application'),
  reject_application: review('Rejected', 'Reject application'),
  remark_application: review('Remark', 'Remark'),

  filter_applications_review_status: (ctx) => openSmartTagFilter(ctx, { title: 'Filter by review status', columnKey: 'review_status', combine: true }),
  filter_applications_allocation_date: (ctx) => openSmartDateFilter(ctx, { title: 'Filter by date applied', columnKey: 'allocation_date', inputType: 'datetime-local', combine: true }),
  filter_applications_clients: (ctx) => openSmartMapFilter(ctx, {
    title: 'Filter by client', searchSchema: ClientsSchema, displayField: 'name', valueField: 'client_id', localColumnKey: 'client_id', combine: true,
  }),
  filter_applications_deviceslist: (ctx) => openSmartMapFilter(ctx, {
    title: 'Filter by device', searchSchema: DeviceslistSchema, displayField: 'model_name', valueField: 'device_id', localColumnKey: 'device_id', combine: true,
  }),
};

export default ApplicationsActions;
