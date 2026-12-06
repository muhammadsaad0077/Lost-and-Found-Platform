import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ItemCard, ScoreBands } from '../components/Pieces';

export function Home() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/api/stats'), api.get('/api/items?limit=6')])
      .then(([statsRes, itemsRes]) => {
        if (!active) return;
        setStats(statsRes.data);
        setItems(itemsRes.data.items || []);
      })
        .catch(() => {
          if (active) setOffline(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="page">
      <section className="hero">
        <p className="eyebrow">Community lost and found</p>
        <h1>Something went missing. Someone may already be holding it.</h1>
        <p className="lede">
          File what you lost, or what you found. lumen asks a language model to score the pair.
          Only one photo is sent with the written details. The score, not a guess in the interface, decides what happens next.
        </p>
        <form
          className="search"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(`/browse?q=${encodeURIComponent(query.trim())}`);
          }}
        >
          <label className="sr-only" htmlFor="home-search">Search reports</label>
          <input
            id="home-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a wallet, keys, a place…"
          />
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
        <div className="hero-actions">
          <Link className="btn btn-clay" to="/report/lost">I lost something</Link>
          <Link className="btn btn-ghost" to="/report/found">I found something</Link>
        </div>
        {offline && <p className="note">The board could not be loaded. Start the API and refresh this page.</p>}
        {stats && (
          <dl className="stats">
            <div><dt>Still missing</dt><dd>{stats.openLost}</dd></div>
            <div><dt>Waiting to be claimed</dt><dd>{stats.unclaimedFound}</dd></div>
            <div><dt>Reunited</dt><dd>{stats.reunited}</dd></div>
          </dl>
        )}
      </section>
      <section className="panel">
        <div className="section-head">
          <h2>What a score does</h2>
          <Link to="/how-it-works">Read the full rule</Link>
        </div>
        <ScoreBands />
      </section>
      <section>
        <div className="section-head">
          <h2>Latest reports</h2>
          <Link to="/browse">Browse all</Link>
        </div>
        {loading && <p className="quiet">Loading the latest reports…</p>}
        {!loading && items.length === 0 && !offline ? <p className="quiet">No reports yet. Be the first to file one.</p> : null}
        <div className="card-grid">
          {items.map((item) => <ItemCard key={item.id} item={item} />)}
        </div>
      </section>
    </div>
  );
}
