import { useAuthStore } from '@/stores/auth-store'
import { useThemeStore, THEMES } from '@/stores/theme-store'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,

} from '@/components/ui/dropdown-menu'
import { User, Palette, LogOut, Archive, Home, Check, NotepadTextDashed, Trash2 } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { disconnectSocket } from '@/lib/socket'

export function Header() {
  const { user, isGuest, logout } = useAuthStore()
  const { theme, setTheme } = useThemeStore()
  const location = useLocation()

  const handleLogout = () => {
    disconnectSocket()
    logout()
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <NotepadTextDashed className="h-6 w-6 text-primary" />
            <span className="text-lg">Noted</span>
          </Link>
          
          <nav className="hidden md:flex items-center gap-4">
            <Link to="/">
              <Button
                variant={location.pathname === '/' ? 'secondary' : 'ghost'}
                size="sm"
                className="gap-2"
              >
                <Home className="h-4 w-4" />
                Notes
              </Button>
            </Link>
            <Link to="/archived">
              <Button
                variant={location.pathname === '/archived' ? 'secondary' : 'ghost'}
                size="sm"
                className="gap-2"
              >
                <Archive className="h-4 w-4" />
                Archive
              </Button>
            </Link>
            <Link to="/trash">
              <Button variant={location.pathname === '/trash' ? 'secondary' : 'ghost'} size="sm" className="gap-2">
                <Trash2 className="h-4 w-4" />Recycle bin
              </Button>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <Palette className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Theme</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {THEMES.map((t) => (
                <DropdownMenuItem
                  key={t.value}
                  onClick={() => setTheme(t.value)}
                  className="flex items-center justify-between"
                >
                  {t.label}
                  {theme === t.value && <Check className="h-4 w-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2">
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">{isGuest ? 'Guest' : user?.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{isGuest ? 'Guest Mode' : 'My Account'}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {isGuest && (
                <>
                  <DropdownMenuItem asChild>
                    <Link to="/register">Register & Sync Notes</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/login">Sign In & Sync Notes</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                <LogOut className="h-4 w-4 mr-2" />
                {isGuest ? 'Exit Guest Mode' : 'Sign Out'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
