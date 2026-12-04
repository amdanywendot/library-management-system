import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import axios from 'axios'
import { useReadingList } from '../context/ReadingListContext.jsx'

function BookDetail() {
  const { id } = useParams()
  const [book, setBook] = useState(null)
  const [error, setError] = useState(null)
  const { readingList, dispatch } = useReadingList()

  useEffect(() => {
    setError(null)
    axios
      .get(`${import.meta.env.VITE_API_URL}/books/${id}`)
      .then((res) => setBook(res.data))
      .catch(() => setError('Book not found.'))
  }, [id])

  if (error) return <p>{error}</p>
  if (!book) return <p>Loading book...</p>

  const inList = readingList.some((b) => b.id === book.id)

  return (
    <div>
      <Link to="/">Back to catalog</Link>
      <h1>{book.title}</h1>
      <p>by {book.author}</p>
      <p>Genre: {book.genre?.name}</p>
      <p>ISBN: {book.isbn}</p>
      <p>Available: {book.availableCopies} of {book.totalCopies}</p>

      {inList ? (
        <button onClick={() => dispatch({ type: 'REMOVE_BOOK', payload: book.id })}>
          Remove from reading list
        </button>
      ) : (
        <button onClick={() => dispatch({ type: 'ADD_BOOK', payload: book })}>
          Add to reading list
        </button>
      )}
    </div>
  )
}

export default BookDetail