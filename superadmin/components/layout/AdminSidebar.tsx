'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Plug,
  Coins,
  Shield,
  Headphones,
  Megaphone,
  Settings,
  Radio,
  ClipboardList,
  Rocket,
  Mail,
  Sprout,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  BookOpen,
  FileText,
  FolderOpen,
  Tag,
  Ticket,
  User,
  Lightbulb,
  Flame,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAuthStore } from '@/lib/store/authStore';
import { useState } from 'react';

const mainNav = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Contexts', href: '/sessions', icon: MessageSquare },
  { name: 'Integrations', href: '/integrations', icon: Plug },
  { name: 'Credits', href: '/credits', icon: Coins },
  { name: 'Users', href: '/users', icon: Users },
  { name: 'Invitations', href: '/invitations', icon: Mail },
  { name: 'Applications', href: '/applications', icon: Sprout },
  { name: 'Insights', href: '/insights', icon: Lightbulb },
];

const operationsNav = [
  { name: 'Fraud Detection', href: '/fraud', icon: Shield },
  { name: 'Support Tickets', href: '/support', icon: Headphones },
  { name: 'Announcements', href: '/announcements', icon: Megaphone },
  { name: 'Promos', href: '/promos', icon: Ticket },
  { name: 'Roast Tool', href: '/roasts', icon: Flame },
  { name: 'Real-time Monitor', href: '/realtime', icon: Radio },
  { name: 'Audit Log', href: '/audit-log', icon: ClipboardList },
  { name: 'Deployments', href: '/deployments', icon: Rocket },
];

const blogSubNav = [
  { name: 'Posts', href: '/blog', icon: FileText },
  { name: 'Categories', href: '/blog/categories', icon: FolderOpen },
  { name: 'Tags', href: '/blog/tags', icon: Tag },
  { name: 'Authors', href: '/blog/authors', icon: User },
];

const settingsNav = [
  { name: 'Settings', href: '/settings', icon: Settings },
];

interface NavItemProps {
  item: { name: string; href: string; icon: React.ElementType };
  isActive: boolean;
  collapsed: boolean;
}

function NavItem({ item, isActive, collapsed }: NavItemProps) {
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
        isActive
          ? 'bg-accent-dim text-accent-primary'
          : 'text-stone hover:bg-accent-dim/50 hover:text-ink',
        collapsed && 'justify-center px-2'
      )}
    >
      <Icon size={20} className="shrink-0" />
      {!collapsed && <span>{item.name}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {item.name}
        </TooltipContent>
      </Tooltip>
    );
  }

  return link;
}

function NavSection({
  label,
  items,
  pathname,
  collapsed,
}: {
  label: string;
  items: typeof mainNav;
  pathname: string;
  collapsed: boolean;
}) {
  return (
    <div className="space-y-1">
      {!collapsed && (
        <p className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-stone/60">
          {label}
        </p>
      )}
      {items.map((item) => (
        <NavItem
          key={item.href}
          item={item}
          isActive={pathname === item.href || pathname.startsWith(item.href + '/')}
          collapsed={collapsed}
        />
      ))}
    </div>
  );
}

function BlogNavGroup({
  pathname,
  collapsed,
}: {
  pathname: string;
  collapsed: boolean;
}) {
  const isBlogActive = pathname === '/blog' || pathname.startsWith('/blog/');
  const [open, setOpen] = useState(isBlogActive);

  // When collapsed, render a single icon with tooltip pointing to /blog
  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>
          <Link
            href="/blog"
            className={cn(
              'flex items-center justify-center rounded-lg px-2 py-2 text-sm font-medium transition-colors',
              isBlogActive
                ? 'bg-accent-dim text-accent-primary'
                : 'text-stone hover:bg-accent-dim/50 hover:text-ink'
            )}
          >
            <BookOpen size={20} className="shrink-0" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          Blog
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div>
      {/* Parent toggle row */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          isBlogActive
            ? 'bg-accent-dim text-accent-primary'
            : 'text-stone hover:bg-accent-dim/50 hover:text-ink'
        )}
      >
        <BookOpen size={20} className="shrink-0" />
        <span className="flex-1 text-left">Blog</span>
        <ChevronDown
          size={14}
          className={cn('shrink-0 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>

      {/* Sub-items */}
      {open && (
        <div className="mt-0.5 ml-3 pl-3 border-l border-whisper space-y-0.5">
          {blogSubNav.map((item) => {
            const Icon = item.icon;
            // Posts is active only when exactly on /blog (not on sub-pages)
            const isActive =
              item.href === '/blog'
                ? pathname === '/blog'
                : pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
                  isActive
                    ? 'text-accent-primary font-medium'
                    : 'text-stone hover:bg-accent-dim/50 hover:text-ink'
                )}
              >
                <Icon size={16} className="shrink-0" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminSidebar() {
  const pathname = usePathname();
  const logout = useAuthStore((s) => s.logout);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <TooltipProvider>
      <aside
        className={cn(
          'sticky top-0 flex h-screen flex-col border-r border-whisper bg-paper transition-all duration-300',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        {/* Logo */}
        <div className={cn(
          'flex h-14 items-center border-b border-whisper',
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}>
          {!collapsed && (
            <h1 className="text-lg font-bold text-ink">
              Emotix <span className="text-accent-primary">Admin</span>
            </h1>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-stone hover:text-ink"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </Button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          <NavSection label="Main" items={mainNav} pathname={pathname} collapsed={collapsed} />
          <Separator className="bg-whisper" />

          {/* Operations section — Blog group is inlined to support sub-navigation */}
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-stone/60">
                Operations
              </p>
            )}
            {operationsNav.slice(0, 4).map((item) => (
              <NavItem
                key={item.href}
                item={item}
                isActive={pathname === item.href || pathname.startsWith(item.href + '/')}
                collapsed={collapsed}
              />
            ))}
            <BlogNavGroup pathname={pathname} collapsed={collapsed} />
            {operationsNav.slice(4).map((item) => (
              <NavItem
                key={item.href}
                item={item}
                isActive={pathname === item.href || pathname.startsWith(item.href + '/')}
                collapsed={collapsed}
              />
            ))}
          </div>

          <Separator className="bg-whisper" />
          <NavSection label="System" items={settingsNav} pathname={pathname} collapsed={collapsed} />
        </nav>

        {/* Logout */}
        <div className="border-t border-whisper p-2">
          {collapsed ? (
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-full h-9 text-stone hover:text-error"
                  onClick={() => logout()}
                >
                  <LogOut size={20} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                Logout
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="ghost"
              className="w-full justify-start gap-3 px-3 py-2 text-sm font-medium text-stone hover:text-error"
              onClick={() => logout()}
            >
              <LogOut size={20} />
              Logout
            </Button>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
