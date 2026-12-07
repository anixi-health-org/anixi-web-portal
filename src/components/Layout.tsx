import {
  Bars3Icon,
  ChevronDownIcon,
  CalendarDaysIcon,
  ArrowTrendingUpIcon,
  BeakerIcon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentListIcon,
  ShieldCheckIcon,
  CurrencyDollarIcon,
  HeartIcon,
  HomeIcon,
  LifebuoyIcon,
  SparklesIcon,
  MicrophoneIcon,
  WrenchScrewdriverIcon,
  QueueListIcon,
  MapPinIcon,
  DocumentTextIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import {
  practiceMemberHeaderLabel,
  practiceMemberSubtitle,
  resolvePracticeMemberDisplayName,
  workspaceRoleSubtitle,
} from '../lib/practiceMemberDisplay';
import { setAdherenceRulesPracticeContext } from '../services/adherenceRulesService';
import { useIncomingRecordShares } from '../hooks/useIncomingRecordShares';
import { useIncomingSharingRequests } from '../hooks/useIncomingSharingRequests';
import { usePendingAppointmentsCount } from '../hooks/usePendingAppointments';
import { appointmentsPageHref } from '../lib/pendingConfirmations';
import {
  getUnreadPingCount,
  listenToDoctorConversations,
} from '../services/conversationService';
import { NotificationBell } from './notifications/NotificationBell';
import { GlobalPatientSearch } from './ui/GlobalPatientSearch';
import { UserProfileMenu } from './page-layout/UserProfileMenu';
import { moduleScreenVisible } from '../lib/enabledModules';
import { AnixiLogo } from './brand/AnixiLogo';
import { OfflineStatusBanner } from './OfflineStatusBanner';
import { AskAnixiProvider } from '../context/AskAnixiContext';
import { AyahChatProvider } from '../context/AyahChatContext';

/** Pinned rows stay visible. The other two fold into menus so the sidebar stays short. */
type NavPlacement = 'pinned' | 'clinical' | 'practice';

type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  placement: NavPlacement;
  badge?: number;
  badgeTone?: 'teal' | 'red';
  module?: string;
};

const NAV_MENUS: ReadonlyArray<{ id: Exclude<NavPlacement, 'pinned'>; label: string }> = [
  { id: 'clinical', label: 'Clinical work' },
  { id: 'practice', label: 'Practice admin' },
];

function NavBadge({ count, tone }: { count: number; tone?: 'teal' | 'red' }) {
  if (count <= 0) return null;
  return (
    <span
      className={clsx(
        'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
        tone === 'red' ? 'bg-[#ef4343] text-white' : 'bg-[#2a9d8f] text-white',
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function NavLink({
  item,
  isActive,
  onNavigate,
  nested,
}: {
  item: NavItem;
  isActive: (path: string) => boolean;
  onNavigate?: () => void;
  nested?: boolean;
}) {
  const Icon = item.icon;
  const active = isActive(item.href);

  return (
    <Link
      to={item.href}
      onClick={onNavigate}
      className={clsx(
        'group flex items-center gap-3 rounded-[10px] text-[14px] font-medium leading-snug transition-all duration-200',
        nested ? 'px-3 py-2' : 'px-3.5 py-2.5',
        active
          ? 'portal-nav-active text-white'
          : 'text-white/90 hover:bg-white/15 hover:text-white hover:shadow-sm'
      )}
    >
      <Icon
        className={clsx(
          'h-5 w-5 shrink-0 transition-colors duration-200',
          active ? 'text-white' : 'text-white/80 group-hover:text-white'
        )}
      />
      <span className="line-clamp-2 min-w-0 flex-1 leading-snug" title={item.name}>
        {item.name}
      </span>
      <NavBadge count={item.badge ?? 0} tone={item.badgeTone} />
    </Link>
  );
}

function NavMenu({
  label,
  items,
  open,
  onToggle,
  isActive,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  open: boolean;
  onToggle: () => void;
  isActive: (path: string) => boolean;
  onNavigate?: () => void;
}) {
  const childActive = items.some((item) => isActive(item.href));
  const badge = items.reduce((sum, item) => sum + (item.badge ?? 0), 0);
  const tone = items.some((item) => item.badge && item.badgeTone === 'red') ? 'red' : 'teal';

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={clsx(
          'flex w-full items-center gap-2 rounded-[10px] px-3.5 py-2 text-left transition-colors',
          childActive ? 'text-white' : 'text-white/55 hover:bg-white/10 hover:text-white/80',
        )}
      >
        <span className="min-w-0 flex-1 text-[10px] font-semibold uppercase tracking-wider">{label}</span>
        {!open ? <NavBadge count={badge} tone={tone} /> : null}
        <ChevronDownIcon
          className={clsx('h-3.5 w-3.5 shrink-0 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <div className="mt-0.5 space-y-0.5 border-l border-white/15 ml-[1.15rem] pl-1.5">
          {items.map((item) => (
            <NavLink key={item.href} item={item} isActive={isActive} onNavigate={onNavigate} nested />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const DoctorShell: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { user, practiceSession } = useAuth();
  const { isClinicEmployedClinician, isClinic, isOwner, canManageMembers, can, roles } =
    usePermissions();
  const canEditBookingPolicies = can('editBookingPolicies');
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [openMenus, setOpenMenus] = React.useState<Partial<Record<Exclude<NavPlacement, 'pinned'>, boolean>>>({
    clinical: true,
  });
  const { requests: sharingRequests } = useIncomingSharingRequests(user?.id);
  const pendingRequests = sharingRequests.filter((r) => r.status === 'pending').length;
  const pendingAppointments = usePendingAppointmentsCount(user?.id);
  const { requests: recordShareRequests } = useIncomingRecordShares(user?.id);
  const pendingRecordShares = recordShareRequests.length;
  const [unreadMessages, setUnreadMessages] = React.useState(0);

  React.useEffect(() => {
    setAdherenceRulesPracticeContext(practiceSession?.practice?.id);
  }, [practiceSession?.practice?.id]);

  React.useEffect(() => {
    if (!user?.id) {
      setUnreadMessages(0);
      return;
    }
    return listenToDoctorConversations(user.id, (conversations) => {
      setUnreadMessages(getUnreadPingCount(conversations, user.id));
    });
  }, [user?.id]);

  const isAccessGate =
    location.pathname === '/onboarding' || location.pathname === '/account-review';
  const isFocusCall = location.pathname.startsWith('/teleconsult/');

  const mainRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    setMobileNavOpen(false);
    mainRef.current?.scrollTo(0, 0);
  }, [location.pathname]);

  const isActive = (path: string) => {
    if (path === '/ayah') return location.pathname === '/ayah';
    if (path === '/dashboard') return location.pathname === '/dashboard';
    if (path === '/patients') {
      return location.pathname === '/patients';
    }
    if (path === '/invoices') {
      return location.pathname === '/invoices' || location.pathname.startsWith('/invoices/');
    }
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const closeMobile = () => setMobileNavOpen(false);

  const fillsViewport =
    location.pathname === '/ayah' ||
    location.pathname === '/dashboard' ||
    location.pathname === '/patients' ||
    location.pathname === '/scribe' ||
    (location.pathname.startsWith('/scribe/') && location.pathname !== '/scribe/templates');

  const practiceName =
    practiceSession?.practice?.tradingName?.trim() ||
    practiceSession?.practice?.name?.trim() ||
    (user && 'practiceName' in user ? String(user.practiceName || '').trim() : '') ||
    'Your practice';

  const nav = React.useMemo(() => {
    const items: NavItem[] = [
      { placement: 'pinned', name: 'Ayah', href: '/ayah', icon: SparklesIcon, module: 'ayah_clinician' },
      { placement: 'pinned', name: 'Scribe', href: '/scribe', icon: MicrophoneIcon, module: 'scribe' },
      { placement: 'pinned', name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
      {
        placement: 'pinned',
        name: 'Patients & Appointments',
        href:
          pendingAppointments > 0 ? appointmentsPageHref(true) : '/patients',
        icon: CalendarDaysIcon,
        badge:
          pendingRequests + pendingAppointments > 0
            ? pendingRequests + pendingAppointments
            : undefined,
        badgeTone: 'teal',
      },
      {
        placement: 'pinned',
        name: 'Messages',
        href: '/messages',
        icon: ChatBubbleLeftRightIcon,
        badge: unreadMessages || undefined,
        badgeTone: 'red',
      },
      {
        placement: 'clinical',
        name: 'Medical Records',
        href: '/medical-records',
        icon: ClipboardDocumentListIcon,
        badge: pendingRecordShares || undefined,
        badgeTone: 'teal',
      },
      { placement: 'clinical', name: 'Lab results', href: '/labs', icon: BeakerIcon, module: 'lab_orders' },
      { placement: 'clinical', name: 'Health Monitor', href: '/health-monitor', icon: HeartIcon },
      { placement: 'clinical', name: 'Analytics', href: '/analytics', icon: ChartBarIcon },
      { placement: 'clinical', name: 'Outcomes', href: '/outcomes', icon: ArrowTrendingUpIcon },
      {
        placement: 'clinical',
        name: 'Invoices & Referrals',
        href: '/invoices',
        icon: CurrencyDollarIcon,
      },
      {
        placement: 'practice',
        name: 'Occupational health',
        href: '/occupational-health',
        icon: ShieldCheckIcon,
        module: 'occupational',
      },
      {
        placement: 'practice',
        name: isClinicEmployedClinician ? 'My calendar' : 'Practice Calendar',
        href: '/practice-calendar',
        icon: CalendarDaysIcon,
      },
      {
        placement: 'practice',
        name: isClinicEmployedClinician ? 'My schedule' : 'Clinic settings',
        href: '/practice-settings',
        icon: WrenchScrewdriverIcon,
      },
    ];
    const soloOwnerAdmin = !isClinic && !isClinicEmployedClinician;
    if (soloOwnerAdmin && (isOwner || canManageMembers)) {
      items.push({
        placement: 'practice',
        name: 'Modules',
        href: '/modules',
        icon: QueueListIcon,
      });
    }
    if (soloOwnerAdmin && (isOwner || canEditBookingPolicies)) {
      items.push({
        placement: 'practice',
        name: 'Facilities',
        href: '/facilities',
        icon: MapPinIcon,
      });
    }
    if (soloOwnerAdmin && (isOwner || canManageMembers)) {
      items.push({
        placement: 'practice',
        name: 'Audit log',
        href: '/audit',
        icon: DocumentTextIcon,
      });
    }
    // Same rule as ModuleRoute: a doctor with no practice session keeps every screen; inside a
    // practice, a module item shows only when that clinic has the module on (fail closed).
    const modules = practiceSession?.practice?.enabledModules;
    const visible = items.filter((item) => moduleScreenVisible(Boolean(practiceSession), modules, item.module));
    return {
      pinned: visible.filter((item) => item.placement === 'pinned'),
      menus: NAV_MENUS.map((menu) => ({
        ...menu,
        items: visible.filter((item) => item.placement === menu.id),
      })).filter((menu) => menu.items.length > 0),
    };
  }, [
    pendingAppointments,
    pendingRecordShares,
    pendingRequests,
    unreadMessages,
    isClinicEmployedClinician,
    isClinic,
    isOwner,
    canManageMembers,
    canEditBookingPolicies,
    practiceSession,
  ]);

  const profileLabel = practiceMemberHeaderLabel(
    resolvePracticeMemberDisplayName({
      userDisplayName: user?.displayName,
      memberDisplayName: practiceSession?.member?.displayName,
      memberEmail: practiceSession?.member?.email,
      userEmail: user?.email,
    }),
    roles,
  );
  const memberSubtitle =
    workspaceRoleSubtitle(roles, 'clinical', practiceSession?.practice?.name) ??
    practiceMemberSubtitle(roles);

  const sidebarNav = (onNavigate?: () => void) => (
    <nav className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-5 pt-2">
      <div className="portal-sidebar-scroll flex-1 space-y-1">
        {nav.pinned.map((item) => (
          <NavLink key={item.href} item={item} isActive={isActive} onNavigate={onNavigate} />
        ))}
        <div className="space-y-1 pt-3">
          {nav.menus.map((menu) => (
            <NavMenu
              key={menu.id}
              label={menu.label}
              items={menu.items}
              open={Boolean(openMenus[menu.id])}
              onToggle={() =>
                setOpenMenus((prev) => ({ ...prev, [menu.id]: !prev[menu.id] }))
              }
              isActive={isActive}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </div>
      <div className="mt-3 border-t border-white/15 pt-3">
        <NavLink
          item={{ placement: 'pinned', name: 'Support', href: '/support', icon: LifebuoyIcon }}
          isActive={isActive}
          onNavigate={onNavigate}
        />
      </div>
    </nav>
  );

  if (isAccessGate || isFocusCall) {
    return <>{children || <Outlet />}</>;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--portal-bg-base)]">
      <aside className="portal-sidebar portal-sidebar--desktop fixed inset-y-0 left-0">
        <div className="border-b border-white/10 px-4 py-5">
          <AnixiLogo variant="sidebar" subtitle="DOCTOR PORTAL" linkTo="/ayah" />
        </div>
        {sidebarNav()}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pl-0 md:pl-64">
          <header className="glass-header sticky top-0 z-30 shrink-0">
          <div className="flex h-16 items-center gap-4 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e1e7ef] text-[#65758b] md:hidden"
              aria-label="Open navigation"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1 md:max-w-[min(320px,30vw)] md:flex-none">
              <h1 className="portal-shell-title">{practiceName}</h1>
            </div>
            <div className="hidden min-w-0 flex-1 justify-center px-2 md:flex">
              <div className="w-full max-w-xl">
                <GlobalPatientSearch variant="expanded" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <div className="md:hidden">
                <GlobalPatientSearch />
              </div>
              <NotificationBell />
              <UserProfileMenu displayLabel={profileLabel} subtitle={memberSubtitle ?? undefined} />
            </div>
          </div>
          <OfflineStatusBanner />
        </header>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
              onClick={closeMobile}
              aria-label="Close navigation"
            />
            <div className="portal-sidebar absolute left-0 top-0 flex h-full w-[min(280px,88vw)] flex-col shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
                <AnixiLogo
                  variant="sidebar"
                  subtitle="DOCTOR PORTAL"
                  linkTo="/ayah"
                  onClick={closeMobile}
                />
                <button
                  type="button"
                  onClick={closeMobile}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
                  aria-label="Close navigation"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="flex flex-1 flex-col overflow-hidden">
                {sidebarNav(closeMobile)}
                <div className="px-3 pb-6">
                  <UserProfileMenu variant="mobile" onNavigate={closeMobile} />
                </div>
              </div>
            </div>
          </div>
        )}

          <main
            ref={mainRef}
            className={clsx(
              'portal-canvas relative z-10 min-h-0 min-w-0 flex-1 scroll-pt-[4.25rem]',
              fillsViewport
                ? 'flex flex-col overflow-hidden'
                : 'overflow-x-hidden overflow-y-auto overscroll-y-contain pb-8',
            )}
          >
            <div
              className={clsx(
                'min-w-0',
                fillsViewport ? 'flex min-h-0 flex-1 flex-col'
                  : undefined,
              )}
            >
              {children || <Outlet />}
            </div>
          </main>
      </div>
    </div>
  );
};

export const Layout: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AskAnixiProvider>
    <AyahChatProvider>
      <DoctorShell>{children}</DoctorShell>
    </AyahChatProvider>
  </AskAnixiProvider>
);
