import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Navbar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, signOut } = useAuth()

  function handleSignOut() {
    signOut()
    navigate('/login')
  }

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="brand" to="/" aria-label="Library home">
          <span className="brand-mark" aria-hidden="true">L</span>
          <span>Gather<span className="brand-accent"> &amp; Read</span></span>
        </Link>

        <nav className="site-nav" aria-label="Main navigation">
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/">
            Catalog
          </NavLink>
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/reading-list">
            Reading list
          </NavLink>
          <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/booking">
            Study spaces
          </NavLink>
          {user && (
            <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/my-borrows">
              My loans
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} to="/admin/books">
              Admin
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          {user ? (
            <button className="button button-outline nav-auth-button" type="button" onClick={handleSignOut}>
              Sign out
            </button>
          ) : pathname === '/register' ? (
            <Link className="button button-outline nav-auth-button" to="/login">Sign in</Link>
          ) : (
            <Link className="button button-outline nav-auth-button" to="/register">Join the library</Link>
          )}
        </div>
      </div>
    </header>
  )
}
