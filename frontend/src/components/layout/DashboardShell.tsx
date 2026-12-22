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

interface NavGroup {
  title: string;
  items: readonly {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: readonly NavGroup[] = [
  {
    title: 'Observability',
    items: [
      { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
      { label: 'Live Traces', href: '/dashboard/traces', icon: Activity },
    ],
  },
  {
    title: 'Security & Control',
    items: [
      { label: 'Policies & Guardrails', href: '/dashboard/policies', icon: ShieldCheck },
      { label: 'Red-Team Sandbox', href: '/dashboard/red-team', icon: FlaskConical },
    ],
  },
  {
    title: 'Integration',
    items: [{ label: 'Connect Gateway', href: '/dashboard/connect', icon: Plug }],
  },
];

function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3.5 py-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1.5">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            {group.title}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => {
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
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'border border-emerald-500/25 bg-gradient-to-r from-emerald-500/12 via-emerald-500/5 to-transparent text-zinc-50 shadow-xs'
                      : 'border border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-100',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive
                        ? 'text-emerald-400'
                        : 'text-zinc-500 group-hover:text-zinc-300',
                    )}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, activeWorkspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen w-full bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-r border-[#27272A]/80 bg-[#0C0C0E] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-[#27272A]/80 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_20px_-6px_rgba(16,185,129,0.6)]">
            <Shield className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-zinc-50">
              AegisTrace
            </p>
            <p className="font-mono text-[10px] text-zinc-500">AI Gateway Control Plane</p>
          </div>
        </div>

        <SidebarNav pathname={pathname} />

        <div className="border-t border-[#27272A]/80 p-4">
          {activeWorkspace && (
            <div className="mb-3 rounded-xl border border-[#27272A] bg-[#111113] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-zinc-100">
                  {activeWorkspace.name}
                </p>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                {activeWorkspace.gatewayId}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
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
        <SheetContent side="left" className="flex flex-col bg-[#0C0C0E] p-0">
          <SheetHeader className="flex h-16 flex-row items-center gap-3 border-b border-[#27272A] px-5 space-y-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10">
              <Shield className="h-4 w-4 text-emerald-400" />
            </div>
            <SheetTitle className="text-sm font-semibold tracking-tight">
              AegisTrace
            </SheetTitle>
          </SheetHeader>

          <SidebarNav pathname={pathname} onNavigate={() => setMobileOpen(false)} />

          <div className="mt-auto border-t border-[#27272A] p-4">
            <p className="mb-2.5 truncate text-xs text-zinc-400">{user?.email}</p>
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

      {/* Main Content Area — Full-bleed fluid layout with subtle ambient glow */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-[radial-gradient(ellipse_80%_40%_at_50%_-10%,rgba(16,185,129,0.08),transparent_65%)]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#27272A]/80 bg-[#09090B]/85 px-5 backdrop-blur-md lg:px-10">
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

            <div className="flex items-center gap-2.5 text-xs text-zinc-400">
              <span className="font-semibold text-zinc-100">
                {activeWorkspace?.name ?? 'Workspace'}
              </span>
              {activeWorkspace && (
                <>
                  <span className="text-zinc-600">/</span>
                  <span className="rounded-md border border-[#27272A] bg-[#111113] px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                    {activeWorkspace.gatewayId}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="allow" className="hidden sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Guardrails Enforced
            </Badge>
          </div>
        </header>

        <main className="w-full flex-1 px-5 py-6 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
