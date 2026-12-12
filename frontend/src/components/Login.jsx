import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Brand, { HawkMark } from './Brand';
import Icon from './Icon';
import './Login.css';

function rememberedEmail() {
  try { return localStorage.getItem('hawk:last-email') || ''; }
  catch { return ''; }
}

function PostalIllustration() {
  return (
    <aside className="postal-scene" aria-hidden="true">
      <div className="postal-stack">
        <div className="postal-back-envelope"><span /></div>
        <div className="postal-letter">
          <div className="letter-crest"><HawkMark /></div>
          <div className="letter-lines"><i /><i /><i /></div>
        </div>
        <div className="postal-envelope">
          <div className="postal-stamp"><div><HawkMark /></div></div>
          <div className="postmark"><span>MAIL</span><i /></div>
          <div className="postmark-trails"><i /><i /><i /></div>
          <div className="recipient-lines"><i /><i /><i /></div>
          <div className="postal-stripes" />
        </div>
      </div>
    </aside>
  );
}

export function AuthScreen({ onLogin, register = false }) {
  const [email, setEmail] = useState(register ? '' : rememberedEmail);
  const [needsCode, setNeedsCode] = useState(register);
  const [requested, setRequested] = useState(false);
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const codeRef = useRef(null);

  useEffect(() => {
    document.title = (register ? 'Create account' : 'Sign in') + ' · Mail';
    return () => { document.title = 'Mail'; };
  }, [register]);

  useEffect(() => {
    if (requested) codeRef.current?.focus();
  }, [requested]);

  function updateEmail(value) {
    setEmail(value);
    setNeedsCode(register);
    setRequested(false);
    setCode('');
    setNotice('');
    setError('');
  }

  async function requestCode(address) {
    const { data } = await axios.post('/api/auth/verification', { email: address });
    setRequested(true);
    setCode('');
    setNotice(data.manual
      ? 'Manual delivery: On the host laptop, the workspace owner opens verify-email.cmd, enters your email address, then sends the prepared email. Enter its six-digit code here within 10 minutes.'
      : data.message || 'Check your email for a six-digit code.');
    codeRef.current?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const address = String(data.get('email')).trim().toLowerCase();
    const resend = event.nativeEvent.submitter?.value === 'resend';
    setError('');
    setBusy(true);
    try {
      if (needsCode && (!requested || resend)) {
        await requestCode(address);
        return;
      }
      const payload = { email: address, password: data.get('password') };
      if (register) payload.username = String(data.get('username')).trim();
      if (needsCode) payload.code = code;
      const route = register ? 'register' : 'login';
      const response = await axios.post('/api/auth/' + route, payload);
      try { localStorage.setItem('hawk:last-email', address); } catch { /* Autofill still works through the browser. */ }
      onLogin(response.data.user);
    } catch (failure) {
      if (failure.response?.status === 403 && failure.response.data?.verificationRequired) {
        setNeedsCode(true);
      }
      setError(failure.response?.data?.message || 'Mail could not connect. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const submitLabel = needsCode && !requested
    ? 'Request verification code'
    : register ? 'Create account' : 'Sign in';

  return (
    <main className="auth-layout">
      <div className="auth-workspace">
        <header className="auth-brandbar"><Brand /></header>
        <div className="auth-center">
          <section className="auth-sheet" aria-labelledby="auth-title">
            <h1 id="auth-title">{register ? 'Create your account' : 'Welcome back'}</h1>
            <p className="auth-description">{register ? 'Use an email address you can verify.' : 'Sign in to your Mail inbox.'}</p>
            <form className="hawk-auth-form" onSubmit={submit} autoComplete="on" aria-busy={busy}>
              {register && <label htmlFor="hawk-name">Username
                <input id="hawk-name" name="username" type="text" autoComplete="nickname" placeholder="Your name" required maxLength={80} readOnly={busy} />
              </label>}
              <label htmlFor="hawk-email">Email address
                <input id="hawk-email" name="email" type="email" value={email} onChange={e => updateEmail(e.target.value)}
                  autoComplete="username" autoCapitalize="none" spellCheck={false}
                  placeholder="you@example.com" required maxLength={254} readOnly={busy} />
              </label>
              <div className="auth-password">
                <label htmlFor="hawk-password">Password</label>
                <div className="auth-password-input">
                  <input id="hawk-password" name="password" type={showPassword ? 'text' : 'password'}
                    autoComplete={register ? 'new-password' : 'current-password'} required readOnly={busy}
                    minLength={register ? 8 : undefined} placeholder={register ? 'At least 8 characters' : 'Enter your password'} />
                  <button type="button" className="auth-show-password"
                    aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                    onClick={() => setShowPassword(current => !current)}>
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} />
                  </button>
                </div>
              </div>
              {requested && <label htmlFor="hawk-code">Verification code
                <input id="hawk-code" ref={codeRef} name="code" type="text" inputMode="numeric" autoComplete="one-time-code"
                  value={code} onChange={e => setCode(e.target.value)} placeholder="6-digit code"
                  pattern="[0-9]{6}" maxLength={6} required readOnly={busy} />
              </label>}
              {notice && <p role="status" className="auth-notice">{notice}</p>}
              {error && <p role="alert" className="auth-error">{error}</p>}
              <button type="submit" className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : submitLabel}</button>
              {requested && <button type="submit" value="resend" formNoValidate disabled={busy}
                className="auth-resend">Request a new code</button>}
            </form>
            <p className="auth-switch">{register ? 'Already have an account?' : 'New to Mail?'}{' '}
              <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link>
            </p>
          </section>
        </div>
        <footer className="auth-foot"><Icon name="clock" size={15} /> Sessions expire after 30 minutes.</footer>
      </div>
      <PostalIllustration />
    </main>
  );
}

export default function Login({ onLogin }) {
  return <AuthScreen onLogin={onLogin} />;
}
