import { Link, NavLink, Outlet } from 'react-router-dom'
import { useServerWake } from '../hooks/useServerWake'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${
    isActive ? 'bg-surface-2 text-text-strong' : 'text-muted hover:text-text-strong'
  }`

export function Layout() {
  const wake = useServerWake()
  return (
    <div className="min-h-screen">
      {wake === 'waking' && (
        <div role="status" className="bg-warn px-4 py-2 text-center text-sm font-medium text-black">
          Waking up the server (~30–60 s on free hosting)…
        </div>
      )}
      {wake === 'down' && (
        <div role="alert" className="bg-bad px-4 py-2 text-center text-sm font-medium text-black">
          Can't reach the server right now. Please try again in a minute.
        </div>
      )}
      <header className="border-b border-border">
        <nav className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
          <Link to="/" className="mr-4 text-lg font-bold text-text-strong">
            Eval<span className="text-accent">Lens</span>
          </Link>
          <NavLink to="/demo" className={navClass}>Demo</NavLink>
          <NavLink to="/new" className={navClass}>New run</NavLink>
          <NavLink to="/history" className={navClass}>History</NavLink>
          <NavLink to="/login" className={`${navClass({ isActive: false })} ml-auto`}>Sign in</NavLink>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10">
        <Outlet />
      </main>
    </div>
  )
}
