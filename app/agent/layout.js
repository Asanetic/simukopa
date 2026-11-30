import { AgentProvider } from './store';
import DynamicModalProvider from '../components/DynamicModalProvider';

export const metadata = { title: 'Agent Portal' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function AgentLayout({ children }) {
  return (
    <AgentProvider>
      {children}
      <DynamicModalProvider /> {/* popups */}
    </AgentProvider>
  );
}
