import { useState } from "react";
import { NavLink, Link } from "react-router-dom";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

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
          <NavLink to="/register-pharmacy" onClick={close}>
            Register Pharmacy
          </NavLink>
          <NavLink to="/manage/profile" onClick={close}>My Pharmacy</NavLink>
            <NavLink to="/manage/logs" onClick={close}>History</NavLink>
        </nav>
      </div>
    </header>
  );
}
