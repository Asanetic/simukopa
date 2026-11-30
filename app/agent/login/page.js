'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Support } from '../ui';
import { useAgent } from '../store';
import { agentFetch, saveSession } from '../session';
import { Btn, usePopError } from '../feedback';
import s from '../agent.module.css';

export default function Login() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { setAgent } = useAgent();

  usePopError(error);

  const signIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, agent } = await agentFetch('login', { method: 'POST', body: { phone, pin } });
      saveSession({ token, agent });
      setAgent(agent);
      router.push('/agent');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className={`${s.app} ${s.login}`}>
      <h1>Agent Portal</h1>
      <p>Sign in to continue</p>
      <form className={s.loginCard} onSubmit={signIn}>
        <label className={s.field}>Phone number
          <input className={s.input} type="tel" placeholder="07XX XXX XXX" required value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className={s.field}>PIN / password
          <input className={s.input} type={show ? 'text' : 'password'} autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        <label className={s.consent}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          <span>Show PIN</span>
        </label>
        {error && <p className={s.error}>{error}</p>}
        <Btn type="submit" busy={busy} why={!phone ? 'Enter your phone number.' : pin.length < 4 && 'Enter your PIN or password (at least 4 characters).'}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
        <a href="https://wa.me/254700000000">Forgot PIN? Chat with support</a>
      </form>
      <Support className={s.loginFabs} />
    </div>
  );
}
