// File: Components/Auth/LoginForm.js
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ProcessUserLogin } from '../../AuthUtils';
import { closeMosyModal, MosyAlertCard, MosyNotify } from '../../../MosyUtils/ActionModals';

import DynamicModalProvider from '../../../components/DynamicModalProvider';

function MainLoginInputs({
  appLogo,
  appName,
  changePasswordUrl,
  registerUrl,
  showResetLink,
  showCreateAccount,
  fancy = false,
}) {
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  
  
  async function sendLoginRequest(e) {
     MosyNotify({message : "Sending request...", addTimer:false})
      e.preventDefault();
      setBusy(true);
      const loginResult = await ProcessUserLogin(e);
      setBusy(false);

      if (loginResult.success) {
        console.log('Yay, logged in!', loginResult.user);
        closeMosyModal()
        
        // Maybe show a toast or do something UI-wise
      } else {
        console.log('Login failed:', loginResult.message);
        MosyNotify({message : "Invalid username or password. \nPlease try again",icon : "times-circle text-danger", duration:20000})
        // Maybe show custom message
      }
  }
  
  if (fancy) {
    return (
      <div>
        <div className="lg-brand">
          {appLogo && <img src={appLogo} alt="App Logo" />}
          <h4>{appName}</h4>
          <p>Login to proceed</p>
        </div>

        <form method="post" onSubmit={sendLoginRequest} encType="multipart/form-data" id="mosy_form">
          <div className="lg-field">
            <label htmlFor="txt_username">Username</label>
            <input className="form-control" required id="txt_username" name="txt_username" placeholder="Enter your username" type="text" autoComplete="username" autoFocus />
          </div>

          <div className="lg-field">
            <label htmlFor="txt_password">Password</label>
            <div className="lg-pw">
              <input className="form-control" required id="txt_password" name="txt_password" placeholder="Enter password" type={showPw ? 'text' : 'password'} autoComplete="current-password" />
              <button type="button" className="lg-toggle" onClick={() => setShowPw((v) => !v)} tabIndex={-1}>{showPw ? 'Hide' : 'Show'}</button>
            </div>
          </div>

          <button className="btn btn-primary btn-block w-100 lg-submit" name="btn_login" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Login'}
          </button>

          <input type="hidden" id="auth_mosy_action" name="auth_mosy_action" value="auth_login" />
          <DynamicModalProvider/>
        </form>

        {showResetLink && (
          <div className="lg-links"><Link href={changePasswordUrl}>Reset Password</Link></div>
        )}
        {showCreateAccount && (
          <div className="lg-links"><Link href={registerUrl} className="text-dark"><b>New Here? Join {appName}</b></Link></div>
        )}
      </div>
    );
  }

  return (
    <div className="col-md-12 py-4">
      <div className="col-md-12 py-3 text-center">
        <img src={appLogo} alt="App Logo" style={{ width: '100px' }} />
      </div>

      <h4 className="col-md-12 mb-3 text-center">{appName}</h4>
      <p className="account-subtitle text-center">Login to proceed</p>

      <form method="post" onSubmit={sendLoginRequest} encType="multipart/form-data" id="mosy_form">
        <div className="form-group">
          <label htmlFor="txt_username">Username</label>
          <input
            className="form-control"
            required
            id="txt_username"
            name="txt_username"
            placeholder="Enter your username"
            type="text"
          />
        </div>

        <div className="form-group">
          <label htmlFor="txt_password">Password</label>
          <input
            className="form-control"
            required
            id="txt_password"
            name="txt_password"
            placeholder="Enter password"
            type="password"
          />
        </div>

        <div className="form-group">
          <button className="btn btn-primary btn-block w-100" name="btn_login" type="submit">
            Login
          </button>
        </div>

        <input type="hidden" id="auth_mosy_action" name="auth_mosy_action" value="auth_login" />
        <DynamicModalProvider/>
      </form>

      {showResetLink && (
        <div className="text-center pt-3">
          <Link href={changePasswordUrl}>Reset Password</Link>
        </div>
      )}

      {showCreateAccount && (
        <div className="text-center pt-4 text-dark">
          <Link href={registerUrl} className="text-dark">
            <b>New Here? Join {appName}</b>
          </Link>
        </div>
      )}
    </div>
  );
}

export default MainLoginInputs;
