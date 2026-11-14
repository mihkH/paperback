import { Link, Outlet, useMatch } from 'react-router-dom';
import { BackToLibrary, TopBar, topBarStyles } from '../components/ui/TopBar';
import { CogIcon, LogoMark } from '../components/ui/icons';
import styles from './Layout.module.css';

export function Layout() {
  const inReader = useMatch('/read/:paperId') !== null;
  const inSettings = useMatch('/settings') !== null;

  return (
    <div className={styles.layout}>
      {!inReader &&
        (inSettings ? (
          <TopBar leading={<BackToLibrary />} />
        ) : (
          <TopBar
            leading={
              <Link to="/" className={topBarStyles.brand}>
                <LogoMark />
                <span>Paperback</span>
              </Link>
            }
            trailing={
              <Link to="/settings" className={`${topBarStyles.action} ${topBarStyles.chip}`}>
                <CogIcon size={18} />
                <span>Settings</span>
              </Link>
            }
          />
        ))}
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
