import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const Context = createContext(null);
export const useApp = () => useContext(Context);
export function AppProvider({ children }) {
  const [session, setSessionState] = useState(null);
  const sessionRef = useRef(null);
  const [startupError, setStartupError] = useState('');
  const [flash, setFlash] = useState(null);
  const [revision, setRevision] = useState(0);
  const [jobTab, setJobTab] = useState('Available');
  const setSession = useCallback(value => { sessionRef.current = value; setSessionState(value); }, []);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  const api = useCallback(async (url, method = 'GET', body) => {
    const headers = { 'Content-Type': 'application/json' };
    if (method !== 'GET') headers['X-CSRF-Token'] = sessionRef.current?.csrfToken || '';
    const response = await fetch(`/api${url}`, { method, headers, credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'The request could not be completed.');
    return data;
  }, []);
  useEffect(() => { api('/session').then(setSession).catch(error => setStartupError(error.message)); }, [api, setSession]);
  const notify = useCallback((message, error = false) => {
    setFlash({ message, error }); window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const navigate = useCallback(hash => {
    if (location.hash === hash) refresh(); else location.hash = hash;
  }, [refresh]);
  return <Context.Provider value={{ session, setSession, startupError, api, flash, setFlash, notify,
    revision, refresh, navigate, jobTab, setJobTab }}>{children}</Context.Provider>;
}

export function useLoad(paths) {
  const { api, revision } = useApp();
  const key = JSON.stringify(paths);
  const [result, setResult] = useState({});
  useEffect(() => {
    let active = true;
    Promise.all(JSON.parse(key).map(url => api(url)))
      .then(data => { if (active) setResult({ key, revision, data }); })
      .catch(error => { if (active) setResult({ key, revision, error: error.message }); });
    return () => { active = false; };
  }, [key, api, revision]);
  return result.key === key && result.revision === revision ? result : {};
}

export function useSubmit(operation) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setError('');
    try { await operation(values); } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return { busy, error, submit };
}
