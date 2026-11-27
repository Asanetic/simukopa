import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import ReminderstemplatesProfile from '../uiControl/ReminderstemplatesProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = 'Reminder Template Profile';

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Reminder Template Profile`,
    description: 'Reminder Template details',
    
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
                 <ReminderstemplatesProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

