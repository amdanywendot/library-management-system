import { useState, useEffect } from 'react'
import axios from 'axios'
import SearchBar from '../components/SearchBar.jsx'
import BookGrid from '../components/BookGrid.jsx'

function HomePage() {
  const [search, setSearch] = useState('')
  const [genreId, setGenreId] = useState('')
  const [genres, setGenres] = useState([])

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_API_URL}/genres`)
      .then((res) => setGenres(res.data))
      .catch(() => setGenres([]))
  }, [])

  return (
    <div>
      <h1>Library Catalog</h1>

      <SearchBar onSearch={setSearch} />

      <select value={genreId} onChange={(e) => setGenreId(e.target.value)}>
        <option value="">All genres</option>
        {genres.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>

      <BookGrid search={search} genreId={genreId} />
    </div>
  )
}

export default HomePage