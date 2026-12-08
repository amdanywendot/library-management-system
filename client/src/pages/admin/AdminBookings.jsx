import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api.js';
import AdminNav from './AdminNav.jsx';

function formatDateTime(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function AdminBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setBookings(await apiRequest('/bookings'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load space bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function cancelBooking(id) {
    setBusyId(id);
    setError('');
    try {
      await apiRequest(`/bookings/${id}/cancel`, { method: 'PATCH' });
      await loadBookings();
    } catch (requestError) {
      setError(requestError.message || 'Could not cancel this booking.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="page-shell management-page">
      <AdminNav />
      <p className="eyebrow">Library operations</p>
      <div className="management-heading">
        <div><h1>Study space bookings</h1><p>Review upcoming space reservations and manage cancellations.</p></div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="loading-message">Loading bookings...</p>
      ) : bookings.length === 0 ? (
        <div className="empty-state"><h3>No space bookings</h3><p>Member reservations will appear here.</p></div>
      ) : (
        <div className="management-list">
          {bookings.map((booking) => (
            <article className="management-card booking-admin-card" key={booking.id}>
              <div className="management-card-heading">
                <div>
                  <p className="eyebrow">Booking #{booking.id} · Member #{booking.userId}</p>
                  <h2>{booking.space?.name || `Space #${booking.spaceId}`}</h2>
                  <p className="muted">{booking.space?.location || 'Location unavailable'}</p>
                </div>
                <span className={`status-badge status-${booking.status}`}>{booking.status}</span>
              </div>
              <dl className="management-facts">
                <div><dt>Starts</dt><dd>{formatDateTime(booking.startTime)}</dd></div>
                <div><dt>Ends</dt><dd>{formatDateTime(booking.endTime)}</dd></div>
                <div><dt>Capacity</dt><dd>{booking.space?.capacity ?? '—'}</dd></div>
              </dl>
              {booking.status === 'confirmed' && (
                <button
                  className="button button-outline"
                  disabled={busyId === booking.id}
                  onClick={() => cancelBooking(booking.id)}
                >
                  {busyId === booking.id ? 'Cancelling...' : 'Cancel booking'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
