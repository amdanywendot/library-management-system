import { Link } from 'react-router-dom'
import { useReadingList } from '../context/ReadingListContext.jsx'

function ReadingListPage() {
  const { readingList, dispatch } = useReadingList()

  if (readingList.length === 0) {
    return (
      <div>
        <h1>My Reading List</h1>
        <p>Your reading list is empty.</p>
        <Link to="/">Browse the catalog</Link>
      </div>
    )
  }

  return (
    <div>
      <h1>My Reading List</h1>
      <p>{readingList.length} book(s)</p>

      <ul>
        {readingList.map((book) => (
          <li key={book.id}>
            <Link to={`/books/${book.id}`}>{book.title}</Link> by {book.author}{' '}
            <button onClick={() => dispatch({ type: 'REMOVE_BOOK', payload: book.id })}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      <button onClick={() => dispatch({ type: 'CLEAR_LIST' })}>Clear list</button>
    </div>
  )
}

export default ReadingListPage
