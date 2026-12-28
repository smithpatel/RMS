import { ArrowUpRight, CheckCircle2, Eye, LockKeyhole, Mail, Send } from 'lucide-react';
import { useState } from 'react';
import type { UserRole } from '../../app/types';
import { roleNavigation } from '../../app/data';

export function LoginScreen({ onLogin }: { onLogin: (role: UserRole) => Promise<void> }) {
  const cognitoLogin = import.meta.env.VITE_AUTH_MODE !== 'local' && import.meta.env.MODE !== 'test';
  const [forgot, setForgot] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('Super Admin');
  const [sent, setSent] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const submitLogin = async () => {
    setSigningIn(true);
    setError('');
    try {
      await onLogin(selectedRole);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to start sign in.');
      setSigningIn(false);
    }
  };
  if (cognitoLogin) return <div className="auth-shell"><div className="auth-card login-card"><div className="brand auth-brand"><span className="brand-mark">H</span><span>HireFlow</span></div><p className="eyebrow">HireFlow workspace</p><h1>Welcome back</h1><p className="auth-copy">Sign in securely with your organization account.</p>{error && <div className="error-message">{error}</div>}<button className="primary-button full-button" onClick={submitLogin} disabled={signingIn}>{signingIn ? 'Redirecting to secure sign in...' : 'Sign in with Cognito'} {!signingIn && <ArrowUpRight size={16} />}</button><p className="security-note"><LockKeyhole size={14} /> Secure, tenant-isolated access</p></div></div>;
  if (forgot) return <div className="auth-shell"><div className="auth-card"><div className="brand auth-brand"><span className="brand-mark">H</span><span>HireFlow</span></div><div className="auth-icon"><Mail size={22} /></div><p className="eyebrow">Account recovery</p><h1>Reset your password</h1><p className="auth-copy">Enter your work email and we’ll send a secure reset link.</p>{sent ? <div className="success-message"><CheckCircle2 size={18} /> Reset link sent. Check your inbox.</div> : <><label className="field-label">Work email<input className="form-input" type="email" placeholder="you@company.com" /></label><button className="primary-button full-button" onClick={() => setSent(true)}>Send reset link <Send size={16} /></button></>}<button className="back-link" onClick={() => { setForgot(false); setSent(false); }}>Back to sign in</button></div></div>;
  return <div className="auth-shell"><div className="auth-card login-card"><div className="brand auth-brand"><span className="brand-mark">H</span><span>HireFlow</span></div><p className="eyebrow">HireFlow workspace</p><h1>Welcome back</h1><p className="auth-copy">Sign in to continue to your hiring workspace.</p><label className="field-label">Work email<input className="form-input" type="email" placeholder="you@company.com" defaultValue="superadmin@example.com" /></label><label className="field-label">Password<div className="password-field"><input className="form-input" type="password" placeholder="Enter your password" defaultValue="superAdmin@123456" /><Eye size={17} /></div></label><div className="form-row"><label className="check-label"><input type="checkbox" defaultChecked /> Remember me</label><button className="back-link" onClick={() => setForgot(true)}>Forgot password?</button></div><label className="field-label">Sign in as<select className="form-input" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value as UserRole)}>{Object.keys(roleNavigation).map((availableRole) => <option key={availableRole}>{availableRole}</option>)}</select></label>{error && <div className="error-message">{error}</div>}<button className="primary-button full-button" onClick={submitLogin} disabled={signingIn}>{signingIn ? 'Redirecting to secure sign in...' : 'Sign in'} {!signingIn && <ArrowUpRight size={16} />}</button><p className="security-note"><LockKeyhole size={14} /> Secure, tenant-isolated access</p></div></div>;
}
