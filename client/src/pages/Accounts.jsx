import { useApp, useSubmit } from '../context.jsx';
import { Field, FormError, Options, Submit } from '../components/Common.jsx';

export function AuthPage({ register = false }) {
  const { api, session, setSession, setFlash, setJobTab, navigate } = useApp();
  const { busy, error, submit } = useSubmit(async values => {
    if (register && values.password !== values.confirm) throw new Error('The two passwords do not match.');
    const data = await api(register ? '/auth/register' : '/auth/login', 'POST', values);
    setSession({ ...session, user: data.user, csrfToken: data.csrfToken });
    setFlash(null); setJobTab('Available'); navigate('#dashboard');
  });
  return <div className="auth-layout"><aside className="auth-intro"><span className="eyebrow">Welcome to CropHub</span><h2>A fresh start for<br />farm-to-market trade.</h2><p>One place for farmers, buyers and transporters to connect and grow together.</p></aside>
    <section className="auth-form"><h1>{register ? 'Join the community' : 'Welcome back'}</h1><p>{register ? 'Create your account and choose how you want to connect.' : 'Log in to manage your harvest, orders or deliveries.'}</p>
      <form id={register ? 'register-form' : 'login-form'} onSubmit={submit}><FormError message={error} />
        {register && <><Field label="Full name or business name" id="name"><input className="form-control" id="name" name="name" required minLength="2" maxLength="80" autoComplete="name" /></Field>
          <div className="field-row"><Field label="Account type" id="role"><select className="form-select" id="role" name="role" required defaultValue="buyer"><option value="buyer">Buyer</option><option value="farmer">Farmer</option><option value="transporter">Transporter</option></select></Field>
            <Field label="District" id="district"><select className="form-select" id="district" name="district" required defaultValue=""><Options items={session.districts} /></select></Field></div>
          <Field label="Phone number" id="phone"><input className="form-control" id="phone" name="phone" type="tel" pattern="0[0-9]{9}" maxLength="10" required placeholder="0771234567" autoComplete="tel" /><div className="form-text">10 digits, starting with 0.</div></Field></>}
        <Field label="Email address" id="email"><input className="form-control" id="email" name="email" type="email" maxLength="120" required autoComplete="email" placeholder="you@example.com" /></Field>
        <Field label="Password" id="password"><input className="form-control" id="password" name="password" type="password" minLength={register ? 8 : undefined} maxLength="128" required autoComplete={register ? 'new-password' : 'current-password'} />{register && <div className="form-text">At least 8 characters.</div>}</Field>
        {register && <Field label="Confirm password" id="confirm"><input className="form-control" id="confirm" name="confirm" type="password" minLength="8" maxLength="128" required autoComplete="new-password" /></Field>}
        <Submit busy={busy} className="btn btn-primary w-100">{register ? 'Create account' : 'Log in'}</Submit>
      </form><p className="auth-switch">{register ? <>Already have an account? <a href="#login">Log in</a></> : <>New to CropHub? <a href="#register">Create an account</a></>}</p>
    </section></div>;
}
export function ProfilePage() {
  const { session, api, setSession, notify } = useApp();
  const user = session.user;
  const { busy, error, submit } = useSubmit(async values => {
    const data = await api('/auth/profile', 'PUT', values); setSession({ ...session, user: data.user }); notify(data.message);
  });
  return <div className="form-shell"><a href="#dashboard" className="breadcrumb-link">← Back to dashboard</a>
    <div className="page-heading"><div><span className="eyebrow">Your account</span><h1>Edit profile</h1><p>{user.email} · {user.role} account</p></div></div>
    <form id="profile-form" className="panel" onSubmit={submit}><FormError message={error} />
      <Field label="Name" id="name"><input className="form-control" id="name" name="name" defaultValue={user.name} required minLength="2" maxLength="80" autoComplete="name" /></Field>
      <Field label="Phone number" id="phone"><input className="form-control" id="phone" name="phone" type="tel" defaultValue={user.phone} pattern="0[0-9]{9}" maxLength="10" required autoComplete="tel" /></Field>
      <Field label="District" id="district"><select className="form-select" id="district" name="district" required defaultValue={user.district}><Options items={session.districts} /></select></Field>
      <Submit busy={busy}>Save profile</Submit>
    </form></div>;
}
