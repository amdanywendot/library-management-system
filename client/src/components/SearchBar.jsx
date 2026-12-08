export default function SearchBar({ onSearch }) {
  return (
    <label className="search-field">
      <span className="sr-only">Search by title, author, or ISBN</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="search-icon">
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.5 4.5" />
      </svg>
      <input
        type="search"
        placeholder="Search title, author, or ISBN"
        onChange={(event) => onSearch(event.target.value)}
      />
      <span className="search-hint" aria-hidden="true">⌕</span>
    </label>
  )
}
