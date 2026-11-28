'use client';

import React from 'react';
import MainLoginInputs from './MainLoginInputs';
import './login-split.css';

const TAGLINE = 'Phone financing, made simple';
const SUBLINE = 'Devices, loans and payments in one place';

export default function SplitCardLoginForm({
  loginBgImg = '',
  appLogo = '',
  appName = 'App',
  showResetLink = false,
  changePasswordUrl = '#',
  showCreateAccount = false,
  registerUrl = '#',
}) {
  return (
    <div className="lg-page">
      <div className="lg-card">
        <div className="lg-art" style={loginBgImg ? { backgroundImage: `url('${loginBgImg}')` } : undefined} aria-hidden="true">
          <div className="lg-art-caption">
            <strong>{TAGLINE}</strong>
            <span>{SUBLINE}</span>
          </div>
        </div>

        <div className="lg-panel">
          <div className="lg-form-wrap">
            <MainLoginInputs
              fancy
              showCreateAccount={showCreateAccount}
              appName={appName}
              appLogo={appLogo}
              showResetLink={showResetLink}
              changePasswordUrl={changePasswordUrl}
              registerUrl={registerUrl}
            />
            <div id="alert_box" />

            {/* the image panel is hidden on tablets / phones, so the tagline moves under the form */}
            <div className="lg-tagline">
              <strong>{TAGLINE}</strong>
              <span>{SUBLINE}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
