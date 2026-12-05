import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import { Lantern } from './Marks';

export function Layout() {
  const location = useLocation();
  const reduce = useReducedMotion();
  return (
    <div className="shell">
      <a className="skip" href="#content">Skip to content</a>
      <Navbar />
      <main id="content">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  );
}

function Navbar() {
  const { user, logout } = useAuth();
  const { unread } = useLive();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  function close() {
    setOpen(false);
  }

  return (
    <header className="nav">
      <Link to="/" className="brand" onClick={close}>
        <Lantern />
        <span>lumen</span>
      </Link>
      <button className="nav-toggle" type="button" aria-expanded={open} aria-label="Menu" onClick={() => setOpen((value) => !value)}>
        <span />
        <span />
      </button>
      <nav className={open ? 'nav-links open' : 'nav-links'} key={location.pathname}>
        <NavLink to="/browse" onClick={close}>Browse</NavLink>
        <NavLink to="/how-it-works" onClick={close}>How scoring works</NavLink>
        {user && <NavLink to="/dashboard" onClick={close}>My reports</NavLink>}
        {user && (
          <NavLink to="/notifications" onClick={close}>
            Notices{unread > 0 ? <em className="count">{unread}</em> : null}
          </NavLink>
        )}
        {user?.role === 'admin' && <NavLink to="/admin" onClick={close}>Moderation</NavLink>}
        <span className="nav-gap" />
        {user ? (
          <>
            <Link className="btn btn-clay" to="/report/lost" onClick={close}>I lost something</Link>
            <Link className="btn btn-ghost" to="/report/found" onClick={close}>I found something</Link>
            <button className="btn btn-text" type="button" onClick={() => { close(); logout(); }}>Sign out</button>
          </>
        ) : (
          <>
            <Link to="/login" onClick={close}>Sign in</Link>
            <Link className="btn btn-primary" to="/register" onClick={close}>Create account</Link>
          </>
        )}
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div>
        <strong>lumen</strong>
        <p>A lost-and-found board that compares a new report with the ones already filed.</p>
      </div>
      <p className="quiet">A score above 8 reunites. A score from 5 to 8 waits. Anything lower changes nothing.</p>
    </footer>
  );
}
