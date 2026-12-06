import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage, fieldErrors } from '../api';
import { useAuth } from '../context/AuthContext';

export function Login() {
  return <AuthForm mode="login" />;
}

export function Register() {
  return <AuthForm mode="register" />;
}

function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { login, register, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (user) {
    return <Navigate to={location.state?.from || '/dashboard'} replace />;
  }

  function set(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      if (isRegister) await register(form);
      else await login({ email: form.email, password: form.password });
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'That did not work. Check the fields and try again.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <form className="card form" onSubmit={onSubmit}>
        <h1>{isRegister ? 'Create an account' : 'Welcome back'}</h1>
        <p className="quiet">
          {isRegister
            ? 'You need an account before a report can be filed in your name.'
            : 'Sign in to file a report, or to see a match that belongs to you.'}
        </p>
        {isRegister && (
          <label>
            Name
            <input value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" />
            {errors.name && <small>{errors.name}</small>}
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
          {errors.email && <small>{errors.email}</small>}
        </label>
        {isRegister && (
          <label>
            Phone <span className="quiet">(optional, shared only after a confirmed match)</span>
            <input value={form.phone} onChange={set('phone')} autoComplete="tel" />
          </label>
        )}
        <label>
          Password
          <input type="password" value={form.password} onChange={set('password')} required autoComplete={isRegister ? 'new-password' : 'current-password'} />
          {isRegister && <small className="quiet">At least 8 characters, with an uppercase letter, a lowercase letter, and a digit.</small>}
          {errors.password && <small>{errors.password}</small>}
        </label>
        {error && <p className="note">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
        <p className="quiet">
          {isRegister ? <Link to="/login">I already have an account</Link> : <Link to="/register">Create an account</Link>}
        </p>
      </form>
    </div>
  );
}
