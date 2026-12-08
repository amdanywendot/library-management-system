import { useEffect, useState } from 'react'
import BookCard from './BookCard.jsx'
import { apiRequest } from '../api.js'

export default function BookGrid({ search, genreId }) {
  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const params = new URLSearchParams()
    if (search?.trim()) params.set('search', search.trim())
    if (genreId) params.set('genreId', genreId)

    setLoading(true)
    setError('')
    apiRequest(`/books${params.size ? `?${params}` : ''}`)
      .then((data) => {
        if (active) setBooks(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'We could not load the catalog. Please try again in a moment.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, genreId])

  if (loading) {
    return (
      <div className="book-grid" aria-label="Loading books" aria-busy="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="book-skeleton" key={index}>
            <div className="skeleton-cover" />
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return <div className="empty-state" role="alert"><h3>Catalog unavailable</h3><p>{error}</p></div>
  }

  if (books.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-state-icon" aria-hidden="true">✦</span>
        <h3>Your next read is waiting</h3>
        <p>No books match this search just yet. Try another title or check back soon.</p>
      </div>
    )
  }

  return (
    <div className="book-grid">
      {books.map((book) => <BookCard key={book.id} book={book} />)}
    </div>
  )
}
