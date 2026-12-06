import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useLive } from '../context/LiveContext';
import { EmptyState, ItemCard } from '../components/Pieces';

export function Dashboard() {
  const { tick } = useLive();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/items/mine')
      .then(({ data }) => setItems(data.items || []))
      .catch((err) => setError(errorMessage(err, 'Your reports could not be loaded.')));
  }, [tick]);

  const groups = [
    { title: 'Needs attention', items: items.filter((item) => ['under_review', 'matched'].includes(item.status)) },
    { title: 'Active', items: items.filter((item) => ['open', 'unclaimed'].includes(item.status)) },
    { title: 'Finished', items: items.filter((item) => ['returned', 'closed'].includes(item.status)) },
  ];

  return (
    <div className="page">
      <header className="page-head row-head">
        <div>
          <h1>My reports</h1>
          <p>A report marked Found has already been reunited. A report with a moderator is not final.</p>
        </div>
        <div className="hero-actions">
          <Link className="btn btn-clay" to="/report/lost">Report lost</Link>
          <Link className="btn btn-ghost" to="/report/found">Report found</Link>
        </div>
      </header>
      {error && <p className="note">{error}</p>}
      {items.length === 0 && !error && (
        <EmptyState title="You have not filed a report" body="Start with the thing that went missing, or the thing you picked up." action={<Link className="btn btn-primary" to="/report/lost">File a missing report</Link>} />
      )}
      {groups.map((group) => group.items.length > 0 && (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <div className="card-grid">
            {group.items.map((item) => <ItemCard key={item.id} item={item} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
