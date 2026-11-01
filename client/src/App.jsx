import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context.jsx';
import { Empty, ActionButton } from './components/Common.jsx';
import { Marketplace, FarmerPage } from './pages/Marketplace.jsx';
import { AuthPage, ProfilePage } from './pages/Accounts.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { CropDetails, CropForm } from './pages/Crops.jsx';
import { OrdersPage, DeliveriesPage } from './pages/Transactions.jsx';

function Header({ path }) {
  const { session, api, setSession, setFlash, navigate, setJobTab } = useApp();
  const [expanded, setExpanded] = useState(false);
  const user = session?.user;
  useEffect(() => setExpanded(false), [path, user]);
  const link = (route, label) => <a href={`#${route}`} className={path === route ? 'active' : undefined} aria-current={path === route ? 'page' : undefined}>{label}</a>;
  return <header className="site-header"><div className="container header-inner">
    <a className="brand" href="#market" aria-label="CropHub home"><img src="/logo.svg" width="36" height="36" alt="" /><span>Crop<span className="brand-light">Hub</span></span></a>
    <button className="menu-toggle" type="button" aria-label="Toggle navigation" aria-expanded={expanded} aria-controls="nav-links" onClick={() => setExpanded(!expanded)}>☰</button>
    <nav id="nav-links" className={expanded ? 'show' : undefined} aria-label="Main navigation">
      {link('market', 'Marketplace')}{user ? <>{link('dashboard', 'Dashboard')}{user.role === 'transporter' ? link('deliveries', 'Delivery jobs') : link('orders', 'Orders')}
        <div className="nav-account"><a href="#profile">{user.name}<small>{user.role}</small></a>
          <ActionButton className="text-button" onAction={async () => { await api('/auth/logout', 'POST', {}); setSession(await api('/session')); setFlash(null); setJobTab('Available'); navigate('#market'); }}>Log out</ActionButton></div>
      </> : <>{link('login', 'Log in')}<a className="nav-signup" href="#register">Join CropHub</a></>}
    </nav>
  </div></header>;
}
function Shell() {
  const { session, startupError, flash, navigate } = useApp();
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const change = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const [path = 'market', query = ''] = (hash.slice(1) || 'market').split('?');
  const parts = path.split('/');
  const protectedPage = ['dashboard', 'orders', 'deliveries', 'profile'].includes(parts[0]) || (parts[0] === 'crops' && (parts[1] === 'new' || parts[2] === 'edit'));
  const user = session?.user;
  useEffect(() => {
    const classes = {
      'market-page': path === 'market' || (parts[0] === 'crops' && /^\d+$/.test(parts[1]) && parts.length === 2),
      'auth-page': path === 'login' || path === 'register',
      'farmer-page': protectedPage && user?.role === 'farmer',
      'buyer-page': protectedPage && user?.role === 'buyer',
      'transporter-page': protectedPage && user?.role === 'transporter'
    };
    Object.entries(classes).forEach(([name, active]) => document.body.classList.toggle(name, Boolean(active)));
  }, [path, protectedPage, user]);
  useEffect(() => {
    if (!session) return;
    if (protectedPage && !user) navigate('#login');
    else if (user && ['login', 'register'].includes(path)) navigate('#dashboard');
  }, [path, protectedPage, session, user, navigate]);
  let page;
  if (startupError) page = <Empty title="CropHub could not connect" message="Check that the server is running, then refresh this page." />;
  else if (!session) page = <p className="loading">Loading CropHub…</p>;
  else if (protectedPage && !user) page = <p className="loading">Opening login…</p>;
  else if (path === 'market') page = <Marketplace query={query} />;
  else if (['login', 'register'].includes(path) && !user) page = <AuthPage key={path} register={path === 'register'} />;
  else if (path === 'dashboard') page = <Dashboard />;
  else if (path === 'profile') page = <ProfilePage />;
  else if (path === 'orders' && user.role !== 'transporter') page = <OrdersPage />;
  else if (path === 'deliveries' && user.role === 'transporter') page = <DeliveriesPage />;
  else if (parts[0] === 'farmers' && /^\d+$/.test(parts[1]) && parts.length === 2) page = <FarmerPage id={parts[1]} />;
  else if (parts[0] === 'crops' && parts[1] === 'new' && user?.role === 'farmer') page = <CropForm key="new" />;
  else if (parts[0] === 'crops' && /^\d+$/.test(parts[1])) {
    if (parts.length === 3 && parts[2] === 'edit' && user?.role === 'farmer') page = <CropForm key={parts[1]} id={parts[1]} />;
    else if (parts.length === 2) page = <CropDetails key={parts[1]} id={parts[1]} />;
  }
  return <>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content').focus(); }}>Skip to content</a>
    <Header path={path} />
    {flash && <div className="container"><div id="notice" className={`notice ${flash.error ? 'error' : ''}`} role="status">{flash.message}</div></div>}
    <main id="main-content" className="container main-content" tabIndex="-1"><div id="app" aria-live="polite">{page || <Empty title="This page is not available" message="Check the link or return to the marketplace." />}</div></main>
    <footer className="site-footer"><div className="container footer-inner"><span><strong>CropHub</strong> · From farm to market.</span><span>Farmers. Buyers. Transporters. Connected.</span></div></footer>
  </>;
}
export function App() { return <AppProvider><Shell /></AppProvider>; }
