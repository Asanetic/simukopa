// The "Install Security Plugin" popup, used by both the back office and the agent portal.
// It shows a QR code to scan with the phone being enrolled, plus the same download page as a link.
'use client';
import { MosyCard } from './MosyCard';
import pluginQrCode from './security-plugin-qr.png';

const pluginDownloadUrl = 'https://paytrigger.shalltry.com/pay-trigger/#/download';

function SecurityPluginCard() {
  return (
    <div className="text-center p-4">
      <p className="mb-3">Scan this code with the phone you are enrolling.</p>
      <img src={pluginQrCode.src} alt="QR code to install the security plugin" style={{ width: '100%', maxWidth: 260 }} />
      <p className="mt-3 mb-1 text-muted small">Cannot scan? Open this link on the phone instead:</p>
      <a href={pluginDownloadUrl} target="_blank" rel="noopener noreferrer" className="small" style={{ wordBreak: 'break-all' }}>
        {pluginDownloadUrl}
      </a>
    </div>
  );
}

// Opens above any popup already on screen, so the device form underneath stays as it was.
export function openSecurityPluginCard() {
  MosyCard('Install Security Plugin', <SecurityPluginCard />, true, 'topmost');
}
