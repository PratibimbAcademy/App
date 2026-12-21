import { useEffect, useState } from 'react';
import { AdminPortal } from './components/admin/AdminPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudentPortal } from './components/student/StudentPortal';
import { AuthProvider } from './context/AuthContext';

function useIsAdminRoute() {
  const check = () => window.location.hash.startsWith('#/admin');
  const [isAdminRoute, setIsAdminRoute] = useState(check);

  useEffect(() => {
    const handleHashChange = () => setIsAdminRoute(check());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return isAdminRoute;
}

function AppRouter() {
  const isAdminRoute = useIsAdminRoute();
  return isAdminRoute ? <AdminPortal /> : <StudentPortal />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
