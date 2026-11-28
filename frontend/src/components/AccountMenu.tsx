import { NavLink } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth'

/** Right side of the nav: "Sign in", or the user's email + sign out. */
export function AccountMenu({ linkClass }: { linkClass: (s: { isActive: boolean }) => string }) {
  const { session, signOut } = useAuth()
  if (!session)
    return (
      <NavLink to="/login" className={(s) => `${linkClass(s)} ml-auto`}>
        Sign in
      </NavLink>
    )
  const email = session.user.email ?? 'Account'
  return (
    <div className="ml-auto flex min-w-0 items-center gap-1">
      <span className="hidden max-w-48 truncate text-sm text-text md:inline" title={email}>
        {email}
      </span>
      <button
        type="button"
        onClick={() => void signOut()}
        className="btn flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-text hover:bg-surface-2 hover:text-text-strong"
      >
        <LogOut className="size-4" aria-hidden />
        Sign out
      </button>
    </div>
  )
}
