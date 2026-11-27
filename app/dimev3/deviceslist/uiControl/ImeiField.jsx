'use client';
import { openOcrScanner, extractImeis } from '../../../components/OcrScanner';
import { MosyNotify } from '../../../MosyUtils/ActionModals';

// IMEI input whose label opens the scanner. Used through schema.customBlocks:
// field.target = column to edit, field.label = label text.
export default function ImeiField({ field, values, errors, setValue }) {
  const { target, label } = field;

  const scan = () => openOcrScanner({
    title: 'Scan IMEI photo',
    extract: extractImeis,
    applyLabel: 'Fill IMEI fields',
    labels: ['IMEI1', 'IMEI2'],
    onApply: ([imei1, imei2], text, file) => {
      setValue('imei_photo', file); // the scanned picture doubles as the IMEI photo
      setValue('imei1', imei1);
      if (imei2) setValue('imei2', imei2);
      MosyNotify({ message: 'Kindly confirm the captured IMEI is correct.', icon: 'info-circle', iconColor: 'text-primary', id: 'imei-confirm', addTimer: true, duration: 5000 });
    },
  });

  return (
    <>
      <label className="dyn-label text-left">
        {label} |{' '}
        <span role="button" tabIndex={0} className="text-primary cpointer" onClick={scan} onKeyDown={(e) => { if (e.key === 'Enter') scan(); }}>
          <i className="fa fa-camera"></i> click to scan IMEI
        </span>
      </label>
      <input type="text" className="dyn-input" value={values[target] ?? ''} onChange={(e) => setValue(target, e.target.value)} />
      {errors[target] && <div className="dyn-error text-left">{errors[target]}</div>}
    </>
  );
}
