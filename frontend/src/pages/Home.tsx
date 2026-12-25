import { Link } from "react-router-dom";

export default function Home() {
  return (
    <section className="hero">
      <h1>Find your medicine, fast.</h1>
      <p>Search Lebanese pharmacies, check stock, and reserve for pickup.</p>
      <Link to="/search" className="btn">Search medicines</Link>
    </section>
  );
}