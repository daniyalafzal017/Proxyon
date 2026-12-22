'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/features/auth/auth.context';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Connect Gateway', href: '/dashboard/connect', icon: Plug },
  { label: 'Live Traces', href: '/dashboard/traces', icon: Activity },
  { label: 'Policies & Guardrails', href: '/dashboard/policies', icon: ShieldCheck },
  { label: 'Red-Team Sandbox', href: '/dashboard/red-team', icon: FlaskConical },
];

function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'border border-[#27272A] bg-zinc-900 text-zinc-50 shadow-xs'
                : 'border border-transparent text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-100',
            )}
          >
            <Icon
              className={cn('h-4 w-4 shrink-0', isActive ? 'text-emerald-400' : 'text-zinc-500')}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, activeWorkspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#27272A] bg-[#111113] lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-[#27272A] px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[#27272A] bg-[#09090B]">
            <Shield className="h-4 w-4 text-emerald-400" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-50">
            AegisTrace
          </span>
          <Badge variant="allow" className="ml-auto font-mono text-[10px]">
            LIVE
          </Badge>
        </div>

        <SidebarNav pathname={pathname} />

        <div className="border-t border-[#27272A] p-4">
          {activeWorkspace && (
            <div className="mb-3 rounded-lg border border-[#27272A] bg-[#09090B] p-2.5">
              <p className="truncate text-xs font-medium text-zinc-200">
                {activeWorkspace.name}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                {activeWorkspace.gatewayId}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs text-zinc-400" title={user?.email}>
              {user?.email}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={logout}
              title="Sign out"
              className="h-8 w-8 shrink-0 text-zinc-400 hover:text-zinc-100"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Collapsible Sidebar Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex flex-col p-0">
          <SheetHeader className="flex h-14 flex-row items-center gap-2.5 border-b border-[#27272A] px-5 space-y-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[#27272A] bg-[#09090B]">
              <Shield className="h-4 w-4 text-emerald-400" />
            </div>
            <SheetTitle className="text-sm font-semibold tracking-tight">
              AegisTrace
            </SheetTitle>
          </SheetHeader>

          <SidebarNav pathname={pathname} onNavigate={() => setMobileOpen(false)} />

          <div className="mt-auto border-t border-[#27272A] p-4">
            <p className="mb-2 truncate text-xs text-zinc-400">{user?.email}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMobileOpen(false);
                logout();
              }}
              className="w-full"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#27272A] bg-[#09090B]/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="font-medium text-zinc-200">
                {activeWorkspace?.name ?? 'Workspace'}
              </span>
              {activeWorkspace && (
                <>
                  <span className="text-zinc-600">/</span>
                  <span className="rounded border border-[#27272A] bg-[#111113] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    {activeWorkspace.gatewayId}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="allow" className="hidden sm:inline-flex">
              Guardrails Active
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
