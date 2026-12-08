import { Link } from 'react-router-dom'
import { useReadingList } from '../context/ReadingListContext.jsx'

function ReadingListPage() {
  const { readingList, dispatch } = useReadingList()

  if (readingList.length === 0) {
    return (
      <main className="page-shell reading-list-page">
        <p className="eyebrow">Your saved stories</p>
        <h1>My reading list</h1>
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">✦</span>
          <h3>A shelf of your own</h3>
          <p>Your reading list is empty. Save a book from the catalog and it will be waiting here.</p>
          <Link className="button button-primary" to="/">Browse the catalog</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="page-shell reading-list-page">
      <p className="eyebrow">Your saved stories</p>
      <div className="reading-list-heading">
        <div><h1>My reading list</h1><p>{readingList.length} {readingList.length === 1 ? 'book' : 'books'} saved for later</p></div>
        <button className="button button-outline" onClick={() => dispatch({ type: 'CLEAR_LIST' })}>Clear list</button>
      </div>
      <ul className="saved-book-list">
        {readingList.map((book) => (
          <li className="saved-book-row" key={book.id}>
            <span className="saved-book-mark" aria-hidden="true">✳</span>
            <div className="saved-book-copy"><Link to={`/books/${book.id}`}>{book.title}</Link><span>by {book.author}</span></div>
            <button className="button button-outline" onClick={() => dispatch({ type: 'REMOVE_BOOK', payload: book.id })}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}

export default ReadingListPage
