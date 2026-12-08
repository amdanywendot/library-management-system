import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : 'Not set';
}

export default function MyBorrowRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRequests(await apiRequest('/borrow-requests/me'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load your loans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function cancelRequest(id) {
    setCancellingId(id);
    setError('');
    try {
      await apiRequest(`/borrow-requests/${id}/cancel`, { method: 'PATCH' });
      await loadRequests();
    } catch (requestError) {
      setError(requestError.message || 'Could not cancel this request.');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="page-shell management-page">
      <p className="eyebrow">Your library account</p>
      <div className="management-heading">
        <div>
          <h1>My borrow requests</h1>
          <p>Track request decisions, checkout dates, due dates, and any accrued fines.</p>
        </div>
        <Link className="button button-primary" to="/">Browse books</Link>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="loading-message">Loading your borrow requests...</p>
      ) : requests.length === 0 ? (
        <div className="empty-state">
          <h3>No borrow requests yet</h3>
          <p>Find a book in the catalog and request a copy to see its status here.</p>
          <Link className="button button-primary" to="/">Browse the catalog</Link>
        </div>
      ) : (
        <div className="management-list">
          {requests.map((request) => (
            <article className="management-card" key={request.id}>
              <div className="management-card-heading">
                <div>
                  <p className="eyebrow">Request #{request.id}</p>
                  <h2>{request.book?.title || `Book #${request.bookId}`}</h2>
                  {request.book?.author && <p className="muted">by {request.book.author}</p>}
                </div>
                <span className={`status-badge status-${request.status.toLowerCase()}`}>
                  {request.status.toLowerCase()}
                </span>
              </div>
              <dl className="management-facts">
                <div><dt>Requested</dt><dd>{formatDate(request.requestedAt)}</dd></div>
                <div><dt>Borrowed</dt><dd>{formatDate(request.borrowedAt)}</dd></div>
                <div><dt>Due date</dt><dd>{formatDate(request.dueDate)}</dd></div>
                <div><dt>Fine</dt><dd>${Number(request.accruedFine || 0).toFixed(2)}</dd></div>
              </dl>
              {request.notes && <p className="management-note">{request.notes}</p>}
              {request.isOverdue && <p className="form-error" role="status">This loan is overdue.</p>}
              {['REQUESTED', 'APPROVED'].includes(request.status) && (
                <button
                  className="button button-outline"
                  disabled={cancellingId === request.id}
                  onClick={() => cancelRequest(request.id)}
                >
                  {cancellingId === request.id ? 'Cancelling...' : 'Cancel request'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
