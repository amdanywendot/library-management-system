import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import axios from 'axios'

function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/auth/register`, form)
      navigate('/login')
    } catch (err) {
      const message = err.response?.data?.message
      setError(typeof message === 'string' ? message : 'Could not create the account.')
    }
  }

  return (
    <div>
      <h1>Register</h1>
      <form onSubmit={handleSubmit}>
        <input name="name" placeholder="Full name" value={form.name} onChange={handleChange} />
        <input name="email" type="email" placeholder="Email" value={form.email} onChange={handleChange} />
        <input name="password" type="password" placeholder="Password (min 6 characters)" value={form.password} onChange={handleChange} />
        <button type="submit">Create account</button>
      </form>
      {error && <p>{error}</p>}
      <p>Already registered? <Link to="/login">Log in</Link></p>
    </div>
  )
}

export default RegisterPage
