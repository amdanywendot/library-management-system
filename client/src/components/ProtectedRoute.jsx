import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children, requiredRole }) {
  const { user, loading, error, retrySession } = useAuth();

  if (loading) {
    return <main className="page-shell"><p className="loading-message">Checking your account...</p></main>;
  }

  if (error) {
    return (
      <main className="page-shell">
        <p className="form-error" role="alert">{error}</p>
        <button className="button button-outline" onClick={retrySession}>Try again</button>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}
