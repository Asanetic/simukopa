'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { agentFetch } from './session';

export const ksh = (n) => `KSh ${Number(n || 0).toLocaleString('en-KE')}`;

const EMPTY = { customers: [], allocations: [] };
const Ctx = createContext(null);
export const useAgent = () => useContext(Ctx);

export function AgentProvider({ children }) {
  const [agent, setAgent] = useState(null);
  const [data, setData] = useState(EMPTY);
  const [selectedId, select] = useState(null);
  const [filter, setFilter] = useState('All');
  const [error, setError] = useState('');

  // reload from the server after sign-in and after every change
  const refresh = useCallback(async () => {
    try {
      const { customers, allocations } = await agentFetch('customers');
      setData({ customers, allocations });
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (agent?.code) refresh();
    else { setData(EMPTY); select(null); setFilter('All'); }
  }, [agent?.code, refresh]);

  return (
    <Ctx.Provider value={{ ...data, agent, setAgent, selectedId, select, filter, setFilter, refresh, error }}>
      {children}
    </Ctx.Provider>
  );
}
