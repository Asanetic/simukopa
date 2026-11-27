import { Suspense } from 'react';
import SystemsettingsList from '../uiControl/SystemsettingsList';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = 'System Settings';

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `System Settings`,
    description: 'System Settings list',
    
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
                 <SystemsettingsList />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}
