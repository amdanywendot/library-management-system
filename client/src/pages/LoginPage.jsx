import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import axios from 'axios'

function LoginPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/auth/login`, form)
      localStorage.setItem('token', res.data.access_token)
      navigate('/')
    } catch {
      setError('Wrong email or password.')
    }
  }

  return (
    <div>
      <h1>Log in</h1>
      <form onSubmit={handleSubmit}>
        <input name="email" type="email" placeholder="Email" value={form.email} onChange={handleChange} />
        <input name="password" type="password" placeholder="Password" value={form.password} onChange={handleChange} />
        <button type="submit">Log In</button>
      </form>
      {error && <p>{error}</p>}
      <p>No account? <Link to="/register">Register</Link></p>
    </div>
  )
}

export default LoginPage
