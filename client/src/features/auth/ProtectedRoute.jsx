import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
export function ProtectedRoute() {
  const { session } = useAuth();
  const location = useLocation();
  if (session.isPending)
    return (
      <main className="auth-message" role="status">
        Checking your session…
      </main>
    );
  if (session.isError && session.error.status !== 401)
    return (
      <main className="auth-message" role="alert">
        <p>Could not check your session. Please check your connection.</p>
        <button className="button secondary" onClick={() => session.refetch()}>
          Try again
        </button>
      </main>
    );
  if (!session.data?.user)
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search + location.hash }}
        replace
      />
    );
  return <Outlet />;
}
