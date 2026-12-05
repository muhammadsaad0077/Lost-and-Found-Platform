import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatDate, statusLabel, statusTone } from '../constants';
import { CategoryMark } from './Marks';

export function StatusBadge({ item }) {
  return <span className={`badge tone-${statusTone(item)}`}>{statusLabel(item)}</span>;
}

export function ItemCard({ item }) {
  const photo = item.images && item.images[0] && item.images[0].url;
  return (
    <Link className="item-card" to={`/items/${item.id}`}>
      <div className="item-photo">
        {photo ? <img src={photo} alt="" /> : <CategoryMark category={item.category} />}
      </div>
      <div className="item-copy">
        <div className="item-top">
          <StatusBadge item={item} />
          <span className="quiet">{item.type === 'lost' ? 'Missing' : 'Found'}</span>
        </div>
        <h3>{item.title}</h3>
        <p>{item.location}</p>
        <p className="quiet">{item.category} · {formatDate(item.eventDate)}</p>
      </div>
    </Link>
  );
}

export function EmptyState({ title, body, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function ScoreRing({ score }) {
  const value = Number(score);
  const shown = Number.isFinite(value) ? value : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const portion = Math.max(0, Math.min(10, shown)) / 10;
  const tone = shown > 8 ? 'good' : shown >= 5 ? 'warn' : 'alert';
  return (
    <svg className={`score-ring tone-${tone}`} viewBox="0 0 88 88" role="img" aria-label={`Score ${shown.toFixed(1)} out of 10`}>
      <circle className="ring-track" cx="44" cy="44" r={radius} />
      <circle
        className="ring-value"
        cx="44"
        cy="44"
        r={radius}
        style={{ strokeDasharray: `${circumference * portion} ${circumference}` }}
      />
      <text x="44" y="49" textAnchor="middle">{shown.toFixed(1)}</text>
    </svg>
  );
}

export function ScoreBands() {
  return (
    <ol className="bands">
      <li>
        <strong>Above 8</strong>
        <span>The missing report is marked Found. The owner is notified, and the finder receives a thank-you.</span>
      </li>
      <li>
        <strong>5 to 8</strong>
        <span>The missing report moves to a moderator. It is not called found until a person agrees.</span>
      </li>
      <li>
        <strong>Below 5</strong>
        <span>Nothing changes. The report stays missing, or the found item stays unclaimed.</span>
      </li>
    </ol>
  );
}

export function Modal({ title, children, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
