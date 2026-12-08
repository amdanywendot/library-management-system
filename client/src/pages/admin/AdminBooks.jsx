import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api.js';
import AdminNav from './AdminNav.jsx';

const emptyBook = {
  title: '',
  author: '',
  isbn: '',
  description: '',
  publishedYear: '',
  genreId: '',
  totalCopies: '1',
  availableCopies: '1',
};

function toBookForm(book) {
  return {
    title: book.title,
    author: book.author,
    isbn: book.isbn,
    description: book.description || '',
    publishedYear: book.publishedYear ?? '',
    genreId: String(book.genreId),
    totalCopies: String(book.totalCopies),
    availableCopies: String(book.availableCopies),
  };
}

export default function AdminBooks() {
  const [books, setBooks] = useState([]);
  const [genres, setGenres] = useState([]);
  const [form, setForm] = useState(emptyBook);
  const [genreName, setGenreName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catalog, genreList] = await Promise.all([
        apiRequest('/books'),
        apiRequest('/genres'),
      ]);
      setBooks(catalog);
      setGenres(genreList);
    } catch (requestError) {
      setError(requestError.message || 'Could not load catalog management data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function startEditing(book) {
    setEditingId(book.id);
    setForm(toBookForm(book));
    setMessage('');
    setError('');
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyBook);
  }

  async function saveBook(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const payload = {
      ...form,
      genreId: Number(form.genreId),
      totalCopies: Number(form.totalCopies),
      availableCopies: Number(form.availableCopies),
      publishedYear: form.publishedYear ? Number(form.publishedYear) : undefined,
    };

    try {
      await apiRequest(editingId ? `/books/${editingId}` : '/books', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? 'Book details updated.' : 'Book added to the catalog.');
      resetForm();
      await loadCatalog();
    } catch (requestError) {
      setError(requestError.message || 'Could not save this book.');
    } finally {
      setSaving(false);
    }
  }

  async function addGenre(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const genre = await apiRequest('/genres', {
        method: 'POST',
        body: JSON.stringify({ name: genreName }),
      });
      setGenres((current) => [...current, genre]);
      setForm((current) => ({ ...current, genreId: String(genre.id) }));
      setGenreName('');
      setMessage(`Genre "${genre.name}" added.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not add this genre.');
    }
  }

  async function deleteBook(book) {
    if (!window.confirm(`Remove "${book.title}" from the catalog?`)) return;
    setError('');
    setMessage('');
    try {
      await apiRequest(`/books/${book.id}`, { method: 'DELETE' });
      setMessage('Book removed from the catalog.');
      if (editingId === book.id) resetForm();
      await loadCatalog();
    } catch (requestError) {
      setError(requestError.message || 'Could not remove this book.');
    }
  }

  return (
    <main className="page-shell management-page">
      <AdminNav />
      <p className="eyebrow">Library operations</p>
      <div className="management-heading">
        <div><h1>Catalog management</h1><p>Add books and genres, update details, and manage copy counts.</p></div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-success" role="status">{message}</p>}

      <div className="management-layout">
        <section className="management-panel">
          <h2>{editingId ? 'Edit book' : 'Add a book'}</h2>
          <form className="management-form" onSubmit={saveBook}>
            <label><span>Title</span><input name="title" value={form.title} onChange={updateForm} required maxLength="255" /></label>
            <label><span>Author</span><input name="author" value={form.author} onChange={updateForm} required maxLength="255" /></label>
            <label><span>ISBN</span><input name="isbn" value={form.isbn} onChange={updateForm} required maxLength="32" /></label>
            <label>
              <span>Genre</span>
              <select name="genreId" value={form.genreId} onChange={updateForm} required>
                <option value="">Select a genre</option>
                {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
              </select>
            </label>
            <div className="management-form-row">
              <label><span>Published year</span><input name="publishedYear" type="number" min="0" max="2100" value={form.publishedYear} onChange={updateForm} /></label>
              <label><span>Total copies</span><input name="totalCopies" type="number" min="1" value={form.totalCopies} onChange={updateForm} required /></label>
              <label><span>Available</span><input name="availableCopies" type="number" min="0" value={form.availableCopies} onChange={updateForm} required /></label>
            </div>
            <label><span>Description</span><textarea name="description" rows="3" maxLength="2000" value={form.description} onChange={updateForm} /></label>
            <div className="management-actions">
              <button className="button button-primary" type="submit" disabled={saving || genres.length === 0}>
                {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add book'}
              </button>
              {editingId && <button className="button button-outline" type="button" onClick={resetForm}>Cancel edit</button>}
            </div>
          </form>

          <form className="genre-create-form" onSubmit={addGenre}>
            <label><span>Add a genre</span><input value={genreName} onChange={(event) => setGenreName(event.target.value)} required maxLength="100" /></label>
            <button className="button button-outline" type="submit">Add genre</button>
          </form>
        </section>

        <section className="management-panel">
          <h2>Books in the catalog <span className="count-badge">{books.length}</span></h2>
          {loading ? <p className="muted">Loading catalog...</p> : books.length === 0 ? (
            <p className="muted">No books have been added yet.</p>
          ) : (
            <div className="management-table-wrap">
              <table className="management-table">
                <thead><tr><th>Book</th><th>Genre</th><th>Copies</th><th>Actions</th></tr></thead>
                <tbody>
                  {books.map((book) => (
                    <tr key={book.id}>
                      <td><strong>{book.title}</strong><span>by {book.author}</span><small>{book.isbn}</small></td>
                      <td>{book.genre?.name || '—'}</td>
                      <td>{book.availableCopies} / {book.totalCopies}</td>
                      <td className="table-actions">
                        <button className="text-button" type="button" onClick={() => startEditing(book)}>Edit</button>
                        <button className="text-button danger-text" type="button" onClick={() => deleteBook(book)}>Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
