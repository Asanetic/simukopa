import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import LoansrepaymentsProfile from '../uiControl/LoansrepaymentsProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = 'Payment Profile';

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Payment Profile`,
    description: 'Payment details',
    
    icons: {
      icon: `${hiveRoutes.hiveBaseRoute}/logo.png`
    },    
  };
}
export default function Page() {

return (
     <>
        <div className="main-wrapper">
          <div className="page-wrapper">
            <div className="content container-fluid p-0 m-0 ">
               <Suspense fallback={<div className="col-md-12 p-5 text-center h3">Loading...</div>}>
                 <LoansrepaymentsProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

