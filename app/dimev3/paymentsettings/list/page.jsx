import { Suspense } from 'react';
import PaymentsettingsList from '../uiControl/PaymentsettingsList';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';

export const metadata = { title: 'Payment Settings', icons: { icon: `${hiveRoutes.hiveBaseRoute}/logo.png` } };

export default function Page() {
  return (
    <div className="main-wrapper">
      <div className="page-wrapper">
        <div className="content container-fluid p-0 m-0">
          <Suspense fallback={<div className="col-md-12 p-5 text-center h3">Loading...</div>}>
            <PaymentsettingsList />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
