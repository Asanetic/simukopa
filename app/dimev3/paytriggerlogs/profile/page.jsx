import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import PaytriggerlogsProfile from '../uiControl/PaytriggerlogsProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = 'Lock Log Profile';

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Lock Log Profile`,
    description: 'Lock Log details',
    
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
                 <PaytriggerlogsProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

