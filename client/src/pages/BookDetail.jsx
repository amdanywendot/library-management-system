import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useReadingList } from '../context/ReadingListContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { apiRequest } from '../api.js'

function BookDetail() {
  const { id } = useParams()
  const [book, setBook] = useState(null)
  const [error, setError] = useState(null)
  const [borrowError, setBorrowError] = useState('')
  const [borrowMessage, setBorrowMessage] = useState('')
  const [requestingBorrow, setRequestingBorrow] = useState(false)
  const { readingList, dispatch } = useReadingList()
  const { user } = useAuth()

  useEffect(() => {
    let active = true
    setBook(null)
    setError(null)
    apiRequest(`/books/${id}`)
      .then((result) => {
        if (active) setBook(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Book not found.')
      })
    return () => {
      active = false
    }
  }, [id])

  if (error) {
    return (
      <main className="page-shell">
        <div className="empty-state"><h1>We couldn't find that book</h1><p>{error}</p><Link className="text-link" to="/">Back to the catalog</Link></div>
      </main>
    )
  }
  if (!book) return <main className="page-shell"><p className="loading-message">Finding your book...</p></main>

  const inList = readingList.some((b) => b.id === book.id)

  async function requestBorrow() {
    setBorrowError('')
    setBorrowMessage('')
    setRequestingBorrow(true)
    try {
      const request = await apiRequest('/borrow-requests', {
        method: 'POST',
        body: JSON.stringify({ bookId: book.id }),
      })
      setBorrowMessage(`Borrow request submitted (${request.status.toLowerCase()}).`)
    } catch (requestError) {
      setBorrowError(requestError.message || 'Could not request this book.')
    } finally {
      setRequestingBorrow(false)
    }
  }

  return (
    <main className="page-shell detail-page">
      <Link className="back-link" to="/">← Back to the catalog</Link>
      <article className="detail-card">
        <div className="detail-cover" aria-hidden="true"><span>✳</span><strong>{book.title}</strong><small>{book.author}</small></div>
        <div className="detail-copy">
          <p className="eyebrow">{book.genre?.name || 'From the collection'}</p>
          <h1>{book.title}</h1>
          <p className="detail-author">by {book.author}</p>
          {book.description && <p className="detail-description">{book.description}</p>}
          <dl className="book-facts">
            <div><dt>ISBN</dt><dd>{book.isbn}</dd></div>
            <div><dt>Availability</dt><dd>{book.availableCopies} of {book.totalCopies} copies</dd></div>
            {book.publishedYear && <div><dt>Published</dt><dd>{book.publishedYear}</dd></div>}
          </dl>
          {inList ? (
            <button className="button button-outline" onClick={() => dispatch({ type: 'REMOVE_BOOK', payload: book.id })}>
              Remove from reading list
            </button>
          ) : (
            <button className="button button-primary" onClick={() => dispatch({ type: 'ADD_BOOK', payload: book })}>
              Add to reading list
            </button>
          )}
          {user ? (
            <div className="borrow-action">
              <button
                className="button button-outline"
                disabled={requestingBorrow || book.availableCopies < 1}
                onClick={requestBorrow}
              >
                {requestingBorrow ? 'Requesting...' : 'Request to borrow'}
              </button>
              {book.availableCopies < 1 && <p className="form-hint">No copies are currently available.</p>}
              {borrowMessage && <p className="form-success" role="status">{borrowMessage}</p>}
              {borrowError && <p className="form-error" role="alert">{borrowError}</p>}
            </div>
          ) : (
            <p className="form-hint"><Link className="text-link" to="/login">Sign in</Link> to request a loan.</p>
          )}
        </div>
      </article>
    </main>
  )
}

export default BookDetail