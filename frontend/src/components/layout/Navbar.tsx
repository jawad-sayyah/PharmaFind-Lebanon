import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { getStoredUser, logout } from "../../api/auth";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const user = getStoredUser();
  const isManager = user?.role === "PHARMACY_MANAGER";
   const isAdmin = user?.role === "ADMIN";
  async function handleLogout() {
    await logout();
    window.location.assign("/login");
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={close}>
           PharmaFind
        </Link>
        <button
          className="menu-btn"
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
        >
          ☰
        </button>
        <nav className={`nav-links ${open ? "open" : ""}`}>
          <NavLink to="/" end onClick={close}>Home</NavLink>
          <NavLink to="/search" onClick={close}>Search</NavLink>
          {isManager && (
            <>
              <NavLink to="/register-pharmacy" onClick={close}>
                Register Pharmacy
              </NavLink>
              <NavLink to="/manage/profile" onClick={close}>My Pharmacy</NavLink>
              <NavLink to="/manage/inventory" onClick={close}>Stock</NavLink>
              <NavLink to="/manage/logs" onClick={close}>History</NavLink>
              {isAdmin && (
               <NavLink to="/manage/catalog" onClick={close}>
            Medicine Catalog
          </NavLink>
)}
            </>
          )}
          {user ? (
            <button className="nav-btn" onClick={handleLogout}>
              Log out
            </button>
          ) : (
            <NavLink to="/login" onClick={close}>Log in</NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}