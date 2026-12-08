import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await signIn('/auth/login', form)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Could not sign in. Please try again.')
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="auth-mark" aria-hidden="true">L</span>
        <p className="eyebrow">Welcome back</p>
        <h1>Good to see you again.</h1>
        <p className="auth-description">Sign in to pick up where your next great read begins.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span>Email address</span>
            <input name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={handleChange} required />
          </label>
          <label>
            <span>Password</span>
            <input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={handleChange} required />
          </label>
          <button className="button button-primary button-wide" type="submit">Sign in</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="auth-switch">New to the library? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  )
}

export default LoginPage
