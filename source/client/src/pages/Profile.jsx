import { useState } from 'react';
import { api, errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function Profile() {
  const { user, refresh } = useAuth();
  const push = useToast();
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [password, setPassword] = useState({ currentPassword: '', nextPassword: '' });
  const [error, setError] = useState('');

  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    try {
      await api.put('/api/auth/profile', profile);
      await refresh();
      push('Profile saved.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setError('');
    try {
      await api.put('/api/auth/password', password);
      setPassword({ currentPassword: '', nextPassword: '' });
      push('Password updated.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page narrow">
      <h1>Your account</h1>
      <p className="quiet">{user?.email} · {user?.role === 'admin' ? 'Moderator' : 'Member'}</p>
      {error && <p className="note">{error}</p>}
      <form className="card form" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <label>Name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required minLength={2} /></label>
        <label>Phone<input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} /></label>
        <button className="btn btn-primary" type="submit">Save profile</button>
      </form>
      <form className="card form" onSubmit={savePassword}>
        <h2>Password</h2>
        <label>Current password<input type="password" value={password.currentPassword} onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })} required /></label>
        <label>New password<input type="password" value={password.nextPassword} onChange={(event) => setPassword({ ...password, nextPassword: event.target.value })} required /></label>
        <button className="btn btn-ghost" type="submit">Change password</button>
      </form>
    </div>
  );
}
