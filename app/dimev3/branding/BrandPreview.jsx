'use client';
import { textOn } from '../../MosyUtils/companyTheme';

const HEX = /^#[0-9a-fA-F]{6}$/;

// How the chosen colours will look (blank = the app's own).
export default function BrandPreview({ values = {} }) {
  const first = HEX.test(values.primary_color || '') ? values.primary_color : '#00b6e1';
  const second = HEX.test(values.secondary_color || '') ? values.secondary_color : (values.primary_color ? first : '#000000');
  return (
    <>
      <div className="small mb-1">Preview</div>
      <div className="p-3 rounded d-flex align-items-center justify-content-between" style={{ background: `linear-gradient(225deg, ${first}, ${second})`, color: textOn(first, second) }}>
        <b>Menu and headers</b>
        <span className="px-3 py-1 rounded-pill" style={{ border: '1px solid currentColor' }}>Button</span>
      </div>
    </>
  );
}
