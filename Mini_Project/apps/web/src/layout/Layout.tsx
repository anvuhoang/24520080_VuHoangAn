// apps/web/src/layout/Layout.tsx — the frame of every page: title, navigation, account. The container decides the layout, not the
// viewport: from 48rem of width the links sit in the header, below that they move into the sliding drawer.
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import AvatarUpload from '../account/AvatarUpload.tsx';
import { useSession } from '../session/SessionContext.tsx';
import Drawer from './Drawer.tsx';
import styles from './Layout.module.css';

const LINKS = [
  { to: '/', label: 'Evidence', end: true },
  { to: '/reels', label: 'Reels', end: false },
  { to: '/dossiers', label: 'Dossiers', end: false },
  { to: '/tracker', label: 'Man Dan FC', end: false },
] as const;

function Links({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className={styles.links}>
      {LINKS.map((link) => (
        <li key={link.to}>
          <NavLink to={link.to} end={link.end} className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)} {...(onNavigate ? { onClick: onNavigate } : {})}>
            {link.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Account() {
  const { user, ready, canSignIn, openSignIn, signOut } = useSession();
  if (user) {
    return (
      <section className={styles.account} aria-label="Account">
        <p className={styles.who}>{user.displayName ?? user.email}</p>
        <AvatarUpload user={user} />
        <button type="button" className={styles.button} onClick={signOut}>
          Sign out
        </button>
      </section>
    );
  }
  if (canSignIn && ready) {
    return (
      <button type="button" className={styles.button} onClick={openSignIn}>
        Sign in
      </button>
    );
  }
  return null;
}

export default function Layout() {
  const { pathname } = useLocation();
  // derived: the drawer is open only for the page it was opened on, so following a link closes it with no effect
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#content">
        Skip to content
      </a>
      <header className={styles.header}>
        <p className={styles.brand}>S3T Pulse · #JusticeForHimassTanVuu</p>
        <nav className={styles.nav} aria-label="Main">
          <Links />
        </nav>
        <div className={styles.inlineAccount}>
          <Account />
        </div>
        <button type="button" className={styles.menu} aria-haspopup="dialog" onClick={() => setOpenOn(pathname)}>
          Menu
        </button>
      </header>
      <main id="content" className={styles.main} tabIndex={-1}>
        <Outlet />
      </main>
      {open ? (
        <Drawer title="Menu" onClose={() => setOpenOn(null)}>
          <nav aria-label="Main (menu)">
            <Links onNavigate={() => setOpenOn(null)} />
          </nav>
          <Account />
        </Drawer>
      ) : null}
    </div>
  );
}
