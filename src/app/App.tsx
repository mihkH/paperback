import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes';
import { useTheme } from './useTheme';

export function App() {
  useTheme();
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
