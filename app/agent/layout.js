import { AgentProvider } from './store';

export const metadata = { title: 'Agent Portal' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function AgentLayout({ children }) {
  return <AgentProvider>{children}</AgentProvider>;
}
