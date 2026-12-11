import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { formatDate } from '../constants';
import { useLive } from '../context/LiveContext';
import { EmptyState } from '../components/Pieces';

export function Notifications() {
  const { refresh, tick } = useLive();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/notifications')
      .then(({ data }) => setRows(data.notifications || []))
      .catch((err) => setError(errorMessage(err, 'Notices could not be loaded.')));
  }, [tick]);

  async function readOne(id) {
    await api.post(`/api/notifications/${id}/read`);
    setRows((current) => current.map((row) => (row.id === id ? { ...row, readAt: new Date().toISOString() } : row)));
    refresh();
  }

  async function readAll() {
    await api.post('/api/notifications/read-all');
    setRows((current) => current.map((row) => ({ ...row, readAt: row.readAt || new Date().toISOString() })));
    refresh();
  }

  return (
    <div className="page narrow">
      <header className="page-head row-head">
        <div>
          <h1>Notices</h1>
          <p>A reunion, a thank-you, and a moderator decision all land here.</p>
        </div>
        {rows.some((row) => !row.readAt) && <button className="btn btn-ghost" type="button" onClick={readAll}>Mark all read</button>}
      </header>
      {error && <p className="note">{error}</p>}
      {rows.length === 0 && !error && <EmptyState title="No notices yet" body="When a report is compared, the result shows up here." />}
      <div className="stack">
        {rows.map((row) => (
          <article className={row.readAt ? 'card notice' : 'card notice unread'} key={row.id}>
            <div>
              <h2>{row.title}</h2>
              <p>{row.body}</p>
              <p className="quiet">{formatDate(row.createdAt)}</p>
            </div>
            <div className="form-actions">
              {row.item && <Link to={`/items/${row.item}`}>Open report</Link>}
              {!row.readAt && <button className="btn btn-text" type="button" onClick={() => readOne(row.id)}>Mark read</button>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
