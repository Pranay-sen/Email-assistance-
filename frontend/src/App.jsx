import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import Login from './components/Login';
import Register from './components/Register';
import MainApp from './components/MainApp';
import Brand from './components/Brand';
import './App.css';

axios.defaults.headers.common['X-Hawk-Client'] = 'browser';
const api = '/api/auth';

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    // Clear sensitive caches created by the older client on this origin.
    try {
      Object.keys(localStorage).filter(key => ['token', 'user'].includes(key) || key.startsWith('hawk:mail-cache:'))
        .forEach(key => localStorage.removeItem(key));
    } catch { /* Private browsing can disable local storage. */ }
    let active = true;
    const cancel = new AbortController();
    const interceptor = axios.interceptors.response.use(response => response, error => {
      if (error.response?.status === 401 && !error.config.url?.endsWith('/login')) setUser(null);
      return Promise.reject(error);
    });
    setProblem('');
    axios.get(api + '/profile', { signal: cancel.signal }).then(response => {
      if (active) setUser(response.data.user);
    }).catch(error => {
      if (active && error.response?.status !== 401) setProblem('Mail could not reach your mailbox.');
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; cancel.abort(); axios.interceptors.response.eject(interceptor); };
  }, [retry]);
  useEffect(() => {
    if (!user) return;
    let timer;
    function schedule(expiry) {
      clearTimeout(timer);
      if (!expiry) return;
      const delay = new Date(expiry).getTime() - Date.now();
      timer = setTimeout(() => setUser(null), Math.max(0, delay));
    }
    schedule(user.sessionExpiresAt);
    return () => clearTimeout(timer);
  }, [user]);
  async function logout() {
    try { await axios.post(api + '/logout'); setUser(null); }
    catch (error) { if (error.response?.status !== 401) setProblem('Sign out failed. Check the connection and try again.'); }
  }
  if (!ready || problem) return <main className="connection-state"><Brand /><p role="status">{problem || 'Opening your mailbox…'}</p>{problem && <button onClick={() => setRetry(value => value + 1)}>Reconnect</button>}</main>;
  return <Routes>
    <Route path="/login" element={user ? <Navigate replace to="/" /> : <Login onLogin={setUser} />} />
    <Route path="/register" element={user ? <Navigate replace to="/" /> : <Register onLogin={setUser} />} />
    <Route path="/" element={user ? <MainApp key={user.id} user={user} onLogout={logout} /> : <Navigate replace to="/login" />} />
    <Route path="*" element={<Navigate replace to="/" />} />
  </Routes>;
}
