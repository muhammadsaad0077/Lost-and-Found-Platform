import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="page narrow">
      <div className="empty">
        <h1>That page is not on the board</h1>
        <p>The link may be old. The reports themselves are still on Browse.</p>
        <Link className="btn btn-primary" to="/browse">Back to reports</Link>
      </div>
    </div>
  );
}
