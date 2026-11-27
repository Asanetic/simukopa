import { Suspense } from 'react';
import ReminderstemplatesList from '../uiControl/ReminderstemplatesList';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = 'Reminder Templates';

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Reminder Templates`,
    description: 'Reminder Templates list',
    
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
                 <ReminderstemplatesList />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}
