import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes';
import { useSwReload } from './useSwReload';
import { useTheme } from './useTheme';

export function App() {
  useTheme();
  useSwReload();
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
