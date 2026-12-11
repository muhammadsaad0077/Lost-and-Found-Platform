import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { formatDate } from '../constants';
import { useToast } from '../context/ToastContext';
import { ScoreRing } from '../components/Pieces';

export function Admin() {
  const push = useToast();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [users, setUsers] = useState([]);
  const [audit, setAudit] = useState([]);
  const [lostOptions, setLostOptions] = useState([]);
  const [foundOptions, setFoundOptions] = useState([]);
  const [manual, setManual] = useState({ lostId: '', foundId: '', note: '' });
  const [error, setError] = useState('');

  async function load() {
    try {
      const [statsRes, reviewRes, userRes, auditRes, openRes, reviewLostRes, foundRes] = await Promise.all([
        api.get('/api/admin/stats'),
        api.get('/api/admin/reviews'),
        api.get('/api/admin/users'),
        api.get('/api/admin/audit'),
        api.get('/api/items?type=lost&status=open&limit=30'),
        api.get('/api/items?type=lost&status=under_review&limit=30'),
        api.get('/api/items?type=found&status=unclaimed&limit=30'),
      ]);
      setStats(statsRes.data);
      setReviews(reviewRes.data.reviews || []);
      setUsers(userRes.data.users || []);
      setAudit(auditRes.data.entries || []);
      setLostOptions([...(openRes.data.items || []), ...(reviewLostRes.data.items || [])]);
      setFoundOptions(foundRes.data.items || []);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Moderation data could not be loaded.'));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(id, action) {
    try {
      await api.post(`/api/admin/reviews/${id}/${action}`, {});
      push(action === 'approve' ? 'Match confirmed. Both people have been told.' : 'Suggestion rejected.');
      await load();
    } catch (err) {
      push(errorMessage(err));
    }
  }

  async function link(event) {
    event.preventDefault();
    try {
      await api.post('/api/admin/matches', manual);
      push('Reports linked. The owner and the finder have been told.');
      setManual({ lostId: '', foundId: '', note: '' });
      await load();
    } catch (err) {
      push(errorMessage(err));
    }
  }

  async function rematch(id) {
    try {
      await api.post(`/api/admin/items/${id}/rematch`);
      push('Comparison queued.');
    } catch (err) {
      push(errorMessage(err));
    }
  }

  async function changeUser(id, changes) {
    try {
      await api.patch(`/api/admin/users/${id}`, changes);
      await load();
    } catch (err) {
      push(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Moderation</h1>
        <p>Confirm a possible match, or leave the report alone. Automatic reunion has already happened when a single score was above 8.</p>
      </header>
      {error && <p className="note">{error}</p>}
      {stats && !stats.integrations?.gemini && (
        <p className="note">Gemini is not configured. Reports are saved, but no score is invented and nothing is reunited automatically. Add GEMINI_API_KEY and compare a report again.</p>
      )}
      <div className="tabs" role="tablist">
        {['overview', 'reviews', 'people', 'audit'].map((name) => (
          <button key={name} className={tab === name ? 'tab current' : 'tab'} type="button" onClick={() => setTab(name)}>{name}</button>
        ))}
      </div>

      {tab === 'overview' && stats && (
        <div className="stat-grid">
          {[
            ['Missing', stats.openLost],
            ['With a moderator', stats.underReview],
            ['Found items waiting', stats.unclaimedFound],
            ['Suggestions', stats.pendingReviews],
            ['Reunited reports', stats.matched],
            ['Returned', stats.returned],
            ['Accounts', stats.users],
          ].map(([label, value]) => (
            <article className="card stat" key={label}><span>{label}</span><strong>{value}</strong></article>
          ))}
          <article className="card stat">
            <span>Connections</span>
            <strong className="small">{stats.integrations?.gemini ? 'Gemini ready' : 'Gemini missing'} · {stats.integrations?.cloudinary ? 'Cloudinary ready' : 'Local photos'} · {stats.integrations?.email ? 'Email ready' : 'In-app notices'}</strong>
          </article>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="stack">
          {reviews.length === 0 && <p className="quiet">No suggestion is waiting.</p>}
          {reviews.map((review) => (
            <article className="card review-card" key={review.id}>
              <ScoreRing score={review.score} />
              <div className="pair">
                <ReportSide label="Missing" item={review.lost} />
                <ReportSide label="Found" item={review.found} />
              </div>
              <div>
                <p>{review.reasoning}</p>
                <p className="quiet">{review.source}{review.imageUsed ? ' · one photo was included' : ' · text only'}</p>
                <div className="form-actions">
                  <button className="btn btn-primary" type="button" onClick={() => decide(review.id, 'approve')}>Confirm match</button>
                  <button className="btn btn-ghost" type="button" onClick={() => decide(review.id, 'reject')}>Reject</button>
                  {review.lost?._id && <button className="btn btn-text" type="button" onClick={() => rematch(review.lost._id)}>Compare again</button>}
                </div>
              </div>
            </article>
          ))}
          <form className="card form" onSubmit={link}>
            <h2>Link two reports yourself</h2>
            <p className="quiet">Use this when the model is unavailable, or when you already know they are the same object. Both people are notified.</p>
            <label>Missing report
              <select value={manual.lostId} onChange={(event) => setManual({ ...manual, lostId: event.target.value })} required>
                <option value="">Choose</option>
                {lostOptions.map((item) => <option key={item.id} value={item.id}>{item.title} — {item.location}</option>)}
              </select>
            </label>
            <label>Found report
              <select value={manual.foundId} onChange={(event) => setManual({ ...manual, foundId: event.target.value })} required>
                <option value="">Choose</option>
                {foundOptions.map((item) => <option key={item.id} value={item.id}>{item.title} — {item.location}</option>)}
              </select>
            </label>
            <label>Note<input value={manual.note} onChange={(event) => setManual({ ...manual, note: event.target.value })} maxLength={500} /></label>
            <button className="btn btn-primary" type="submit">Link and notify</button>
          </form>
        </div>
      )}

      {tab === 'people' && (
        <div className="stack">
          {users.map((person) => (
            <article className="card notice" key={person.id}>
              <div>
                <h2>{person.name}</h2>
                <p className="quiet">{person.email} · {person.phone || 'No phone'} · joined {formatDate(person.createdAt)}</p>
              </div>
              <div className="form-actions">
                <select value={person.role} onChange={(event) => changeUser(person.id, { role: event.target.value })}>
                  <option value="user">Member</option>
                  <option value="admin">Moderator</option>
                </select>
                <button className="btn btn-ghost" type="button" onClick={() => changeUser(person.id, { active: !person.active })}>
                  {person.active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="stack">
          {audit.map((entry) => (
            <article className="card notice" key={entry.id}>
              <div>
                <h2>{entry.action}</h2>
                <p className="quiet">{entry.actor ? `${entry.actor.name} · ${entry.actor.email}` : 'System'} · {formatDate(entry.createdAt)}</p>
                <p className="quiet">{entry.entityType} {entry.entityId}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ReportSide({ label, item }) {
  if (!item) return <div><h3>{label}</h3><p>Missing from the board.</p></div>;
  const photo = item.images && item.images[0] && item.images[0].url;
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <h3><Link to={`/items/${item._id}`}>{item.title}</Link></h3>
      {photo && <img className="mini" src={photo} alt="" />}
      <p>{item.location}</p>
      <p className="quiet">{item.category} · {item.color || 'no color'} · {formatDate(item.eventDate)}</p>
    </div>
  );
}
