'use client';

import { usePathname } from 'next/navigation';
import { Moon, Sun, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useThemeStore } from '@/lib/store/themeStore';
import { useAuthStore } from '@/lib/store/authStore';

const routeLabels: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/sessions': 'Contexts',
  '/integrations': 'Integrations',
  '/credits': 'Credits',
  '/users': 'Users',
  '/fraud': 'Fraud Detection',
  '/support': 'Support Tickets',
  '/announcements': 'Announcements',
  '/settings': 'Settings',
  '/realtime': 'Real-time Monitor',
  '/audit-log': 'Audit Log',
  '/deployments': 'Deployments',
};

function getBreadcrumb(pathname: string): string {
  // Direct match
  if (routeLabels[pathname]) return routeLabels[pathname];

  // Partial match for nested routes like /users/[userId]
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 1) {
    const parent = `/${segments[0]}`;
    if (routeLabels[parent]) return `${routeLabels[parent]} / Detail`;
  }

  return 'Dashboard';
}

export function AdminHeader() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useThemeStore();
  const { user, logout } = useAuthStore();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-whisper bg-paper px-6">
      {/* Breadcrumb */}
      <div>
        <h2 className="text-sm font-semibold text-ink">
          {getBreadcrumb(pathname)}
        </h2>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2">
        {/* Theme toggle */}
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-stone hover:text-ink"
          onClick={toggleTheme}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </Button>

        {/* Admin avatar */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-accent-dim text-accent-primary text-xs font-semibold">
                  {user?.name?.[0]?.toUpperCase() || 'A'}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <div className="px-2 py-1.5">
              <p className="text-sm font-medium text-ink">{user?.name || 'Admin'}</p>
              <p className="text-xs text-stone">{user?.email || 'admin@emotix.ai'}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-stone">
              <User size={14} className="mr-2" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-error focus:text-error"
              onClick={() => logout()}
            >
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
