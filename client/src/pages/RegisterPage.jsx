import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

function RegisterPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await signIn('/auth/register', form)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Could not create the account.')
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="auth-mark" aria-hidden="true">L</span>
        <p className="eyebrow">Make room for a new story</p>
        <h1>Join the library.</h1>
        <p className="auth-description">Create an account to save books and book your favorite study space.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span>Your name</span>
            <input name="name" autoComplete="name" placeholder="Full name" value={form.name} onChange={handleChange} />
          </label>
          <label>
            <span>Email address</span>
            <input name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={handleChange} required />
          </label>
          <label>
            <span>Password</span>
            <input name="password" type="password" autoComplete="new-password" minLength="6" placeholder="At least 6 characters" value={form.password} onChange={handleChange} required />
          </label>
          <button className="button button-primary button-wide" type="submit">Create account</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  )
}

export default RegisterPage
