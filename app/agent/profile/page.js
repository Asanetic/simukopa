'use client';
import { Screen, Rows } from '../ui';
import { useAgent } from '../store';
import { clearSession } from '../session';
import s from '../agent.module.css';

export default function Profile() {
  const { agent, setAgent } = useAgent();
  const signOut = () => { clearSession(); setAgent(null); }; // Screen then redirects to login

  return (
    <Screen title="My profile">
      <div className={s.card}>
        <Rows items={[['Name', agent?.name], ['Phone', agent?.phone], ['Agent ID', agent?.code]]} />
      </div>
      <button type="button" className={s.signOut} onClick={signOut}>Sign out</button>
    </Screen>
  );
}
