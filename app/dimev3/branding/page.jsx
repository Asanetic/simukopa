import BrandingProfile from './BrandingProfile';

export const metadata = { title: 'Business Profile', description: 'Business details and colours' };

export default function Page() {
  return (
    <div className="main-wrapper">
      <div className="page-wrapper">
        <div className="content container-fluid p-0 m-0">
          <BrandingProfile />
        </div>
      </div>
    </div>
  );
}
