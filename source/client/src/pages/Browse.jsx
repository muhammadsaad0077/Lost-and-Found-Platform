import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { CATEGORIES } from '../constants';
import { EmptyState, ItemCard } from '../components/Pieces';

export function Browse() {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const q = params.get('q') || '';
  const type = params.get('type') || '';
  const category = params.get('category') || '';
  const page = Number(params.get('page') || 1);

  useEffect(() => {
    const handle = setTimeout(() => {
      setLoading(true);
      const query = new URLSearchParams();
      if (q) query.set('q', q);
      if (type) query.set('type', type);
      if (category) query.set('category', category);
      query.set('page', String(page));
      api.get(`/api/items?${query.toString()}`)
        .then(({ data }) => {
          setItems(data.items || []);
          setPages(data.pages || 1);
          setError('');
        })
        .catch((err) => setError(errorMessage(err, 'The board could not be loaded.')))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(handle);
  }, [q, type, category, page]);

  function update(next) {
    const merged = { q, type, category, page: '1', ...next };
    const clean = {};
    for (const [key, value] of Object.entries(merged)) {
      if (value) clean[key] = value;
    }
    if (clean.page === '1') delete clean.page;
    setParams(clean);
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Browse reports</h1>
        <p>Contact details stay hidden until a match is confirmed.</p>
      </header>
      <div className="filters">
        <label>
          Search
          <input value={q} onChange={(event) => update({ q: event.target.value, page: '1' })} placeholder="Title, place, brand" />
        </label>
        <label>
          Kind
          <select value={type} onChange={(event) => update({ type: event.target.value, page: '1' })}>
            <option value="">Either</option>
            <option value="lost">Missing</option>
            <option value="found">Found</option>
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => update({ category: event.target.value, page: '1' })}>
            <option value="">All</option>
            {CATEGORIES.map((entry) => <option key={entry}>{entry}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="note">{error}</p>}
      {loading && <p className="quiet">Loading reports…</p>}
      {!loading && items.length === 0 && (
        <EmptyState title="Nothing matches" body="Try another word, or file the report yourself if it is not here yet." />
      )}
      <div className="card-grid">
        {items.map((item) => <ItemCard key={item.id} item={item} />)}
      </div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" type="button" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="btn btn-ghost" type="button" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Next</button>
        </div>
      )}
    </div>
  );
}
