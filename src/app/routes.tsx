import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { LibraryPage } from '../features/library/LibraryPage';
import { ReaderPage } from '../features/reader/ReaderPage';
import { SettingsPage } from '../features/settings/SettingsPage';

const spikeEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_SPIKE === '1';
const SpikePage = lazy(() => import('../features/player/SpikePage').then((m) => ({ default: m.SpikePage })));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<LibraryPage />} />
        <Route path="/read/:paperId" element={<ReaderPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        {spikeEnabled && (
          <Route
            path="/dev/spike"
            element={
              <Suspense fallback={null}>
                <SpikePage />
              </Suspense>
            }
          />
        )}
      </Route>
    </Routes>
  );
}
