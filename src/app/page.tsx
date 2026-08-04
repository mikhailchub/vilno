import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="home-shell">
      <p className="eyebrow">Meeting rooms, without the meeting-room drama</p>
      <h1>Vilno</h1>
      <p>Book a place for the conversation that needs one.</p>
      <div className="home-actions">
        <Link className="primary-link" href="/register">
          Create account
        </Link>
        <Link href="/login">Sign in</Link>
      </div>
    </main>
  );
}
