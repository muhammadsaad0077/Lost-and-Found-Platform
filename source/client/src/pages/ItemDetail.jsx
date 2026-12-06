import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { formatDate } from '../constants';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import { useToast } from '../context/ToastContext';
import { Modal, ScoreRing, StatusBadge } from '../components/Pieces';

export function ItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { tick } = useLive();
  const push = useToast();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/items/${id}`);
      setItem(data.item);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'That report could not be opened.'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, tick]);

  useEffect(() => {
    if (!item || !['queued', 'running'].includes(item.matching?.status)) return undefined;
    const timer = setInterval(load, 2500);
    return () => clearInterval(timer);
  }, [item, load]);

  async function act(path) {
    try {
      await api.post(path, { note });
      setConfirm(null);
      setNote('');
      push('Saved.');
      await load();
    } catch (err) {
      push(errorMessage(err));
    }
  }

  if (error) return <div className="page narrow"><p className="note">{error}</p></div>;
  if (!item) return <div className="page narrow"><p className="quiet">Loading the report…</p></div>;

  const running = ['queued', 'running'].includes(item.matching?.status);
  const party = Boolean(item.counterpart && (item.mine || item.counterpart.mine || user?.role === 'admin'));

  return (
    <div className="page detail">
      <article className="card detail-card">
        <div className="detail-top">
          <div>
            <p className="eyebrow">{item.type === 'lost' ? 'Missing report' : 'Found report'}</p>
            <h1>{item.title}</h1>
            <StatusBadge item={item} />
          </div>
          {typeof item.matchScore === 'number' && <ScoreRing score={item.matchScore} />}
        </div>
        {item.images?.length > 0 && (
          <div className="gallery">
            {item.images.map((image) => <img key={image.url} src={image.url} alt="" />)}
          </div>
        )}
        <dl className="facts">
          <div><dt>Category</dt><dd>{item.category}</dd></div>
          <div><dt>Place</dt><dd>{item.location}</dd></div>
          <div><dt>Date</dt><dd>{formatDate(item.eventDate)}</dd></div>
          <div><dt>Color</dt><dd>{item.color || 'Not given'}</dd></div>
          <div><dt>Brand</dt><dd>{item.brand || 'Not given'}</dd></div>
          <div><dt>Marks</dt><dd>{item.distinctiveMarks || 'Not given'}</dd></div>
        </dl>
        <p>{item.description}</p>
        {item.privateHint && <p className="hint"><strong>Private hint.</strong> {item.privateHint}</p>}
        {running && <p className="progress">{item.matching?.message || 'Comparing this report…'}</p>}
        {!running && item.matching?.message && <p className="quiet">{item.matching.message}</p>}
        {item.reporter && <p className="quiet">Filed by {item.reporter.name}{item.reporter.email ? ` · ${item.reporter.email}` : ''}{item.reporter.phone ? ` · ${item.reporter.phone}` : ''}</p>}
      </article>

      {item.counterpart && (
        <section className="card">
          <h2>{item.type === 'lost' ? 'The found report' : 'The missing report'}</h2>
          <p><Link to={`/items/${item.counterpart.id}`}>{item.counterpart.title}</Link></p>
          <p className="quiet">{item.counterpart.location} · {formatDate(item.counterpart.eventDate)}</p>
          {party && item.counterpart.reporter && (
            <p>Contact {item.counterpart.reporter.name}{item.counterpart.reporter.email ? ` at ${item.counterpart.reporter.email}` : ''}{item.counterpart.reporter.phone ? ` or ${item.counterpart.reporter.phone}` : ''}.</p>
          )}
        </section>
      )}

      {item.suggestions?.length > 0 && (
        <section className="stack">
          <h2>Waiting for a moderator</h2>
          {item.suggestions.map((suggestion) => (
            <article className="card suggestion" key={suggestion.id}>
              <ScoreRing score={suggestion.score} />
              <div>
                <h3>{suggestion.other?.title || 'Related report'}</h3>
                <p>{suggestion.reasoning}</p>
                {suggestion.matchedAttributes?.length > 0 && <p className="quiet">Agrees: {suggestion.matchedAttributes.join(', ')}</p>}
                {suggestion.conflictingAttributes?.length > 0 && <p className="quiet">Conflicts: {suggestion.conflictingAttributes.join(', ')}</p>}
              </div>
            </article>
          ))}
        </section>
      )}

      {(item.mine || user?.role === 'admin') && (
        <div className="form-actions">
          {['open', 'under_review', 'unclaimed'].includes(item.status) && item.mine && (
            <Link className="btn btn-ghost" to={`/report/${item.type}/${item.id}`}>Edit</Link>
          )}
          {['open', 'under_review', 'unclaimed'].includes(item.status) && (
            <button className="btn btn-ghost" type="button" onClick={() => setConfirm('close')}>Close report</button>
          )}
          {['open', 'unclaimed', 'under_review', 'closed'].includes(item.status) && item.mine && (
            <button className="btn btn-text" type="button" onClick={() => setConfirm('delete')}>Delete</button>
          )}
          {item.status === 'matched' && (item.mine || party || user?.role === 'admin') && (
            <button className="btn btn-primary" type="button" onClick={() => setConfirm('returned')}>Mark returned</button>
          )}
        </div>
      )}

      {confirm && (
        <Modal title={confirm === 'delete' ? 'Delete this report?' : confirm === 'close' ? 'Close this report?' : 'Mark this as returned?'} onClose={() => setConfirm(null)}>
          <p>
            {confirm === 'delete' && 'The report and its photos will be removed. A reunited report cannot be deleted.'}
            {confirm === 'close' && 'It will leave the active board. Pending suggestions for it will be withdrawn.'}
            {confirm === 'returned' && 'Both people in the match will see it as returned.'}
          </p>
          {confirm !== 'delete' && (
            <label>Note, optional<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={400} /></label>
          )}
          <div className="form-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setConfirm(null)}>Keep it</button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                if (confirm === 'delete') {
                  api.delete(`/api/items/${item.id}`)
                    .then(() => { push('Report deleted.'); window.location.assign('/dashboard'); })
                    .catch((err) => push(errorMessage(err)));
                  return;
                }
                act(confirm === 'close' ? `/api/items/${item.id}/close` : `/api/items/${item.id}/returned`);
              }}
            >
              Confirm
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
