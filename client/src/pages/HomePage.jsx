import { useState, useEffect } from 'react'
import { apiRequest } from '../api.js'
import SearchBar from '../components/SearchBar.jsx'
import BookGrid from '../components/BookGrid.jsx'

function HomePage() {
  const [search, setSearch] = useState('')
  const [genreId, setGenreId] = useState('')
  const [genres, setGenres] = useState([])
  const [genreError, setGenreError] = useState('')

  useEffect(() => {
    apiRequest('/genres')
      .then((data) => {
        setGenres(data)
        setGenreError('')
      })
      .catch((error) => setGenreError(error.message || 'Could not load genres.'))
  }, [])

  return (
    <main className="page-shell catalog-page">
      <section className="catalog-hero">
        <div className="hero-copy">
          <p className="eyebrow">A little more wonder, one page at a time</p>
          <h1>Find a story<br />worth staying up for.</h1>
          <p className="hero-description">
            Explore the shelves, follow a new curiosity, and keep the books you love close.
          </p>
          <a className="hero-link" href="#collection">Explore the collection <span aria-hidden="true">↓</span></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-sun" />
          <div className="hero-book hero-book-back" />
          <div className="hero-book hero-book-front"><span>READ<br />A LITTLE<br />MORE</span></div>
          <span className="hero-sparkle sparkle-one">✳</span>
          <span className="hero-sparkle sparkle-two">✦</span>
        </div>
        <div className="hero-note"><span>✦</span> A quiet place to discover</div>
      </section>

      <section className="collection-section" id="collection">
        <div className="section-intro">
          <p className="eyebrow">The library collection</p>
          <h2>Find your next favorite</h2>
          <p>Search across titles, authors, or ISBNs to find just the right book.</p>
        </div>
        <div className="catalog-filters">
          <SearchBar onSearch={setSearch} />
          <label className="genre-filter">
            <span>Browse by genre</span>
            <select value={genreId} onChange={(event) => setGenreId(event.target.value)}>
              <option value="">All genres</option>
              {genres.map((genre) => (
                <option key={genre.id} value={genre.id}>{genre.name}</option>
              ))}
            </select>
          </label>
        </div>
        {genreError && <p className="form-error" role="alert">{genreError}</p>}
        <BookGrid search={search} genreId={genreId} />
      </section>
    </main>
  )
}

export default HomePage