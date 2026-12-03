import { useCallback, useEffect, useState } from 'react';
import './SpaceBookingPage.css';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000';

// TODO: replace with real auth context once auth module merges
const MOCK_USER = { id: 1, role: 'member' };

function toLocalDateTimeInputValue(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

function getDefaultTimeRange() {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);

  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startTime: toLocalDateTimeInputValue(start),
    endTime: toLocalDateTimeInputValue(end),
  };
}

function formatDateTime(isoString) {
  return new Date(isoString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function SpaceBookingPage() {
  // TODO: pull currentUser from real auth context once auth module merges
  const currentUser = MOCK_USER;

  const defaultRange = getDefaultTimeRange();

  const [spaces, setSpaces] = useState([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState('');
  const [userBookings, setUserBookings] = useState([]);
  const [spaceBookings, setSpaceBookings] = useState([]);

  const [startTime, setStartTime] = useState(defaultRange.startTime);
  const [endTime, setEndTime] = useState(defaultRange.endTime);

  const [loadingSpaces, setLoadingSpaces] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const fetchSpaces = useCallback(async () => {
    setLoadingSpaces(true);
    try {
      const response = await fetch(`${API_BASE_URL}/spaces`);
      if (!response.ok) {
        throw new Error('Failed to load study spaces');
      }
      const data = await response.json();
      setSpaces(data);
      if (data.length > 0) {
        setSelectedSpaceId((prev) => (prev ? prev : String(data[0].id)));
      }
    } catch (err) {
      setError(err.message || 'Unable to load available spaces');
    } finally {
      setLoadingSpaces(false);
    }
  }, []);

  const fetchUserBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/bookings?userId=${currentUser.id}`,
      );
      if (!response.ok) {
        throw new Error('Failed to load your bookings');
      }
      const data = await response.json();
      setUserBookings(data);
    } catch (err) {
      setError(err.message || 'Unable to load your bookings');
    } finally {
      setLoadingBookings(false);
    }
  }, [currentUser.id]);

  const fetchSpaceBookings = useCallback(async (spaceId) => {
    if (!spaceId) {
      setSpaceBookings([]);
      return;
    }
    try {
      const response = await fetch(
        `${API_BASE_URL}/bookings?spaceId=${spaceId}`,
      );
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      setSpaceBookings(data.filter((b) => b.status === 'confirmed'));
    } catch {
      // Non-blocking preview of space schedule
    }
  }, []);

  useEffect(() => {
    fetchSpaces();
    fetchUserBookings();
  }, [fetchSpaces, fetchUserBookings]);

  useEffect(() => {
    fetchSpaceBookings(selectedSpaceId);
  }, [selectedSpaceId, fetchSpaceBookings]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!selectedSpaceId) {
      setError('Please select a study space.');
      return;
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      setError('End time must be after start time.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spaceId: Number(selectedSpaceId),
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = Array.isArray(payload.message)
          ? payload.message.join(', ')
          : payload.message || 'Could not create booking';
        throw new Error(message);
      }

      setSuccessMessage('Space booked successfully.');
      await Promise.all([
        fetchUserBookings(),
        fetchSpaceBookings(selectedSpaceId),
      ]);
    } catch (err) {
      setError(err.message || 'Failed to create booking');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(bookingId) {
    setError('');
    setSuccessMessage('');
    setCancellingId(bookingId);

    try {
      const response = await fetch(
        `${API_BASE_URL}/bookings/${bookingId}/cancel`,
        {
          method: 'PATCH',
        },
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || 'Could not cancel booking');
      }

      setSuccessMessage('Booking cancelled.');
      await Promise.all([
        fetchUserBookings(),
        fetchSpaceBookings(selectedSpaceId),
      ]);
    } catch (err) {
      setError(err.message || 'Failed to cancel booking');
    } finally {
      setCancellingId(null);
    }
  }

  const selectedSpace = spaces.find(
    (space) => String(space.id) === String(selectedSpaceId),
  );

  return (
    <main className="space-booking-page">
      <header className="space-booking-header">
        <div>
          <h1>Study Space Booking</h1>
          <p className="subtitle">
            Browse available library spaces, reserve a time slot, and manage your
            bookings.
          </p>
        </div>
        <div className="user-badge">
          Signed in as Member #{currentUser.id} ({currentUser.role})
        </div>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {successMessage && (
        <div className="alert alert-success" role="status">
          {successMessage}
        </div>
      )}

      <div className="space-booking-grid">
        <section className="card" aria-labelledby="spaces-heading">
          <h2 id="spaces-heading">Available Spaces</h2>
          {loadingSpaces ? (
            <p className="muted">Loading spaces...</p>
          ) : spaces.length === 0 ? (
            <p className="muted">No study spaces available.</p>
          ) : (
            <ul className="space-list">
              {spaces.map((space) => {
                const isSelected =
                  String(space.id) === String(selectedSpaceId);
                return (
                  <li key={space.id}>
                    <button
                      type="button"
                      className={`space-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedSpaceId(String(space.id))}
                    >
                      <div className="space-item-title">{space.name}</div>
                      <div className="space-item-meta">
                        <span>{space.location}</span>
                        <span>Capacity: {space.capacity}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="book-form-heading">
          <h2 id="book-form-heading">Request a Booking</h2>
          <form className="booking-form" onSubmit={handleSubmit}>
            <label className="form-field">
              <span>Space</span>
              <select
                value={selectedSpaceId}
                onChange={(e) => setSelectedSpaceId(e.target.value)}
                disabled={loadingSpaces || spaces.length === 0}
                required
              >
                <option value="" disabled>
                  Select a space
                </option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name} ({space.location} — Cap {space.capacity})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Start Date &amp; Time</span>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </label>

            <label className="form-field">
              <span>End Date &amp; Time</span>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </label>

            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || !selectedSpaceId}
            >
              {submitting ? 'Booking...' : 'Book Space'}
            </button>
          </form>

          {selectedSpace && (
            <div className="space-schedule">
              <h3>Confirmed Slots for {selectedSpace.name}</h3>
              {spaceBookings.length === 0 ? (
                <p className="muted">No confirmed bookings yet.</p>
              ) : (
                <ul className="schedule-list">
                  {spaceBookings.map((booking) => (
                    <li key={booking.id}>
                      {formatDateTime(booking.startTime)} –{' '}
                      {formatDateTime(booking.endTime)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="card bookings-section" aria-labelledby="my-bookings-heading">
        <h2 id="my-bookings-heading">My Bookings</h2>
        {loadingBookings ? (
          <p className="muted">Loading your bookings...</p>
        ) : userBookings.length === 0 ? (
          <p className="muted">You have no bookings yet.</p>
        ) : (
          <ul className="booking-list">
            {userBookings.map((booking) => (
              <li key={booking.id} className="booking-row">
                <div className="booking-info">
                  <div className="booking-space">
                    <strong>
                      {booking.space?.name || `Space #${booking.spaceId}`}
                    </strong>
                    {booking.space?.location && (
                      <span className="muted"> · {booking.space.location}</span>
                    )}
                  </div>
                  <div className="booking-time">
                    {formatDateTime(booking.startTime)} –{' '}
                    {formatDateTime(booking.endTime)}
                  </div>
                </div>
                <div className="booking-actions">
                  <span className={`status-badge status-${booking.status}`}>
                    {booking.status}
                  </span>
                  {booking.status === 'confirmed' && (
                    <button
                      type="button"
                      className="btn-cancel"
                      disabled={cancellingId === booking.id}
                      onClick={() => handleCancel(booking.id)}
                    >
                      {cancellingId === booking.id ? 'Cancelling...' : 'Cancel'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
