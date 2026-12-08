import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api.js';
import AdminNav from './AdminNav.jsx';

const transitions = {
  REQUESTED: [
    { action: 'approve', label: 'Approve' },
    { action: 'reject', label: 'Reject' },
  ],
  APPROVED: [{ action: 'borrow', label: 'Check out' }],
  BORROWED: [{ action: 'return', label: 'Mark returned' }],
};

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : '—';
}

export default function AdminBorrowRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRequests(await apiRequest('/borrow-requests'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load borrow requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function transition(request, action) {
    setBusyId(request.id);
    setError('');
    try {
      const body = action === 'borrow' ? { loanDays: 14 } : undefined;
      await apiRequest(`/borrow-requests/${request.id}/${action}`, {
        method: 'PATCH',
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      await loadRequests();
    } catch (requestError) {
      setError(requestError.message || `Could not ${action} this request.`);
    } finally {
      setBusyId(null);
    }
  }

  const visibleRequests = statusFilter === 'all'
    ? requests
    : requests.filter((request) => request.status === statusFilter);

  return (
    <main className="page-shell management-page">
      <AdminNav />
      <p className="eyebrow">Library operations</p>
      <div className="management-heading">
        <div>
          <h1>Borrow requests</h1>
          <p>Review member requests and record checkouts, returns, and late fees.</p>
        </div>
        <label className="management-filter">
          <span>Filter status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All requests</option>
            {['REQUESTED', 'APPROVED', 'BORROWED', 'RETURNED', 'REJECTED', 'CANCELLED'].map((status) => (
              <option key={status} value={status}>{status.toLowerCase()}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="loading-message">Loading borrow requests...</p>
      ) : visibleRequests.length === 0 ? (
        <div className="empty-state"><h3>No matching requests</h3><p>New borrow requests will appear here.</p></div>
      ) : (
        <div className="management-list">
          {visibleRequests.map((request) => (
            <article className="management-card" key={request.id}>
              <div className="management-card-heading">
                <div>
                  <p className="eyebrow">Request #{request.id} · Member #{request.userId}</p>
                  <h2>{request.book?.title || `Book #${request.bookId}`}</h2>
                  <p className="muted">
                    {request.book?.author ? `by ${request.book.author}` : 'Book details unavailable'}
                    {request.user?.email ? ` · ${request.user.email}` : ''}
                  </p>
                </div>
                <span className={`status-badge status-${request.status.toLowerCase()}`}>
                  {request.status.toLowerCase()}
                </span>
              </div>
              <dl className="management-facts">
                <div><dt>Requested</dt><dd>{formatDate(request.requestedAt)}</dd></div>
                <div><dt>Approved</dt><dd>{formatDate(request.approvedAt)}</dd></div>
                <div><dt>Due date</dt><dd>{formatDate(request.dueDate)}</dd></div>
                <div><dt>Fine</dt><dd>${Number(request.accruedFine || 0).toFixed(2)}</dd></div>
              </dl>
              {request.notes && <p className="management-note">{request.notes}</p>}
              {request.isOverdue && <p className="form-error" role="status">This loan is overdue.</p>}
              {transitions[request.status] && (
                <div className="management-actions">
                  {transitions[request.status].map(({ action, label }) => (
                    <button
                      className={action === 'reject' ? 'button button-outline' : 'button button-primary'}
                      disabled={busyId === request.id}
                      key={action}
                      onClick={() => transition(request, action)}
                    >
                      {busyId === request.id ? 'Saving...' : label}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
