'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BadgeCheck,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Hash,
  Layers,
  LayoutDashboard,
  MessageSquare,
  ShieldAlert,
  Sliders,
  Sparkles,
  Split,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ANALYTICS_SUB_ITEMS = [
  { title: 'Overview', href: '/admin/analytics', icon: BarChart3, exact: true },
  { title: 'Users & Retention', href: '/admin/analytics/users', icon: UserCheck },
  { title: 'Content & Engagements', href: '/admin/analytics/content', icon: FileText },
  { title: 'Chat & Voice', href: '/admin/analytics/chat', icon: MessageSquare },
  { title: 'Moderation', href: '/admin/analytics/moderation', icon: ShieldAlert },
  { title: 'Features', href: '/admin/analytics/features', icon: Layers },
  { title: 'Growth & Cohorts', href: '/admin/analytics/growth', icon: TrendingUp },
  { title: 'Bulk Export', href: '/admin/analytics/export', icon: Download },
];

const RECOMMENDATION_SUB_ITEMS = [
  { title: 'Config', href: '/admin/recommendations/config', icon: Sliders },
  { title: 'Experiments', href: '/admin/recommendations/experiments', icon: Split },
  { title: 'Stats & Jobs', href: '/admin/recommendations/stats', icon: BarChart3 },
  { title: 'Debug Feed', href: '/admin/recommendations/test', icon: FlaskConical },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const inAnalytics = pathname.startsWith('/admin/analytics');
  const inRecommendations = pathname.startsWith('/admin/recommendations');
  const [analyticsExpanded, setAnalyticsExpanded] = React.useState(true);
  const [recsExpanded, setRecsExpanded] = React.useState(true);

  React.useEffect(() => {
    if (inAnalytics) setAnalyticsExpanded(true);
    if (inRecommendations) setRecsExpanded(true);
  }, [inAnalytics, inRecommendations]);

  const navItems = [
    {
      title: 'Overview',
      href: '/admin',
      icon: LayoutDashboard,
      active: pathname === '/admin',
    },
    {
      title: 'Report Queue',
      href: '/admin/reports',
      icon: ShieldAlert,
      active: pathname.startsWith('/admin/reports'),
    },
    {
      title: 'User Management',
      href: '/admin/users',
      icon: Users,
      active: pathname.startsWith('/admin/users'),
    },
    {
      title: 'Verification',
      href: '/admin/verification',
      icon: BadgeCheck,
      active: pathname.startsWith('/admin/verification'),
    },
    {
      title: 'Hashtag Moderation',
      href: '/admin/hashtags',
      icon: Hash,
      active: pathname.startsWith('/admin/hashtags'),
    },
  ];

  return (
    <aside className="w-64 shrink-0 border-r bg-muted/20 flex flex-col min-h-screen print:hidden">
      <div className="p-6 border-b">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-primary text-primary-foreground">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight leading-none">Nebron</h1>
            <p className="text-xs text-muted-foreground font-medium mt-1">Admin Control</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1.5" aria-label="Admin navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                item.active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
              {item.title}
            </Link>
          );
        })}

        <div className="pt-2">
          <div
            className={cn(
              'flex items-center justify-between rounded-lg text-sm font-medium transition-colors',
              inAnalytics
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <Link
              href="/admin/analytics"
              data-testid="admin-nav-analytics"
              className="flex-1 flex items-center gap-3 px-3 py-2.5"
            >
              <Activity className="h-4 w-4" />
              <span>Analytics</span>
            </Link>
            <button
              type="button"
              onClick={() => setAnalyticsExpanded((prev) => !prev)}
              aria-label="Toggle analytics submenu"
              className="p-2 mr-1 rounded-md hover:bg-muted/60"
            >
              {analyticsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {analyticsExpanded && (
            <div className="mt-1 ml-3 pl-3 border-l space-y-1">
              {ANALYTICS_SUB_ITEMS.map((sub) => {
                const SubIcon = sub.icon;
                const active = sub.exact
                  ? pathname === sub.href
                  : pathname.startsWith(sub.href);
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <SubIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{sub.title}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2">
          <div
            className={cn(
              'flex items-center justify-between rounded-lg text-sm font-medium transition-colors',
              inRecommendations
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <Link
              href="/admin/recommendations/config"
              data-testid="admin-nav-recommendations"
              className="flex-1 flex items-center gap-3 px-3 py-2.5"
            >
              <Sparkles className="h-4 w-4" />
              <span>Recommendation</span>
            </Link>
            <button
              type="button"
              onClick={() => setRecsExpanded((prev) => !prev)}
              aria-label="Toggle recommendation submenu"
              className="p-2 mr-1 rounded-md hover:bg-muted/60"
            >
              {recsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {recsExpanded && (
            <div className="mt-1 ml-3 pl-3 border-l space-y-1">
              {RECOMMENDATION_SUB_ITEMS.map((sub) => {
                const SubIcon = sub.icon;
                const active = pathname.startsWith(sub.href);
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <SubIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{sub.title}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="p-4 border-t space-y-2">
        {/* Link to main home feed '/' rather than non-existent '/feed' */}
        <Link
          href="/"
          className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <span>Back to App</span>
          <ExternalLink className="h-4 w-4" />
        </Link>
      </div>
    </aside>
  );
}
