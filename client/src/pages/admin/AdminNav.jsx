import { NavLink } from 'react-router-dom';

export default function AdminNav() {
  return (
    <nav className="admin-nav" aria-label="Administration">
      <NavLink to="/admin/books">Catalog</NavLink>
      <NavLink to="/admin/borrow-requests">Borrow requests</NavLink>
      <NavLink to="/admin/bookings">Space bookings</NavLink>
    </nav>
  );
}
