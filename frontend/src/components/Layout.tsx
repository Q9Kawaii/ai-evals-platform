import { Link, NavLink, Outlet } from 'react-router-dom'
import { useServerWake } from '../hooks/useServerWake'
import { Logo } from './Logo'
import { AccountMenu } from './AccountMenu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `btn rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-surface-2 text-text-strong' : 'text-text hover:text-text-strong'
  }`

export function Layout() {
  const wake = useServerWake()
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-3 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      {wake === 'waking' && (
        <div role="status" className="animate-fade fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-md bg-warn px-4 py-2 text-center text-sm font-medium text-black shadow-lg">
          Waking up the server (~30–60 s on free hosting)…
        </div>
      )}
      {wake === 'down' && (
        <div role="alert" className="animate-fade fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-md bg-bad px-4 py-2 text-center text-sm font-medium text-black shadow-lg">
          Can't reach the server right now. Please try again in a minute.
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
          <Link to="/" className="mr-3 flex items-center gap-2 text-lg font-bold text-text-strong" aria-label="EvalLens home">
            <Logo />
            <span className="hidden sm:inline" translate="no">
              Eval<span className="text-accent">Lens</span>
            </span>
          </Link>
          <NavLink to="/demo" className={navClass}>Demo</NavLink>
          <NavLink to="/new" className={navClass}>New run</NavLink>
          <NavLink to="/history" className={navClass}>History</NavLink>
          <AccountMenu linkClass={navClass} />
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-text">
          <p>EvalLens · evals for chatbots and document Q&amp;A apps</p>
          <a
            className="underline decoration-border underline-offset-4 hover:text-text-strong hover:decoration-accent"
            href="https://github.com/Q9Kawaii/ai-evals-platform"
          >
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}

/** Centred column for app pages (the landing page is full-width). */
export function Contained() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:py-10">
      <Outlet />
    </div>
  )
}
