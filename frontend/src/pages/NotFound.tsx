import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <section>
      <h1 className="text-3xl font-bold text-text-strong">Page not found</h1>
      <Link to="/" className="mt-4 inline-block text-accent underline">Go home</Link>
    </section>
  )
}
