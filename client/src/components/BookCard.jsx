import { Link } from 'react-router-dom'

const coverColors = ['#d29a70', '#607b67', '#a76552', '#7b8296']

export default function BookCard({ book }) {
  const coverColor = coverColors[(book.id - 1) % coverColors.length]
  const isAvailable = book.availableCopies > 0

  return (
    <article className="book-card">
      <Link className="book-card-link" to={`/books/${book.id}`} aria-label={`View ${book.title}`}>
        <div className="book-cover" style={{ '--cover-color': coverColor }}>
          <span className="cover-emblem" aria-hidden="true">✳</span>
          <span className="cover-title">{book.title}</span>
          <span className="cover-author">{book.author}</span>
        </div>
        <div className="book-card-info">
          <div className="book-card-meta">
            <span className="genre-label">{book.genre?.name || 'Library pick'}</span>
            <span className={`availability${isAvailable ? '' : ' unavailable'}`}>
              {isAvailable ? 'Available' : 'On loan'}
            </span>
          </div>
          <h3>{book.title}</h3>
          <p className="book-author">by {book.author}</p>
          {book.description && <p className="book-description">{book.description}</p>}
          <span className="book-card-cta">View book <span aria-hidden="true">→</span></span>
        </div>
      </Link>
    </article>
  )
}
