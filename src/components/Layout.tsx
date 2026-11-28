import {
  Bars3Icon,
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
  UserGroupIcon,
  SparklesIcon,
  MicrophoneIcon,
  BookOpenIcon,
  WrenchScrewdriverIcon,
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
import { AnixiLogo } from './brand/AnixiLogo';
import { AskAnixiProvider } from '../context/AskAnixiContext';
import { AyahChatProvider } from '../context/AyahChatContext';

type NavSectionId = 'copilot' | 'clinical' | 'communication' | 'practice';

type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  section: NavSectionId;
  badge?: number;
  badgeTone?: 'teal' | 'red';
};

const DOCTOR_NAV_SECTION_LABELS: Record<NavSectionId, string> = {
  copilot: '',
  clinical: 'Clinical work',
  communication: 'Communication',
  practice: 'Practice admin',
};

const DOCTOR_NAV_SECTION_ORDER: NavSectionId[] = [
  'copilot',
  'clinical',
  'communication',
  'practice',
];

function NavLink({
  item,
  isActive,
  onNavigate,
}: {
  item: NavItem;
  isActive: (path: string) => boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const active = isActive(item.href);

  return (
    <Link
      to={item.href}
      onClick={onNavigate}
      className={clsx(
        'group flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-[14px] font-medium leading-snug transition-all duration-200',
        active
          ? 'portal-nav-active text-white'
          : 'text-white/90 hover:bg-white/15 hover:text-white hover:shadow-sm'
      )}
    >
      <Icon
        className={clsx(
          'h-5 w-5 shrink-0 transition-colors duration-200',
          active ? 'text-anixi-green' : 'text-white/80 group-hover:text-white'
        )}
      />
      <span className="line-clamp-2 min-w-0 flex-1 leading-snug" title={item.name}>
        {item.name}
      </span>
      {typeof item.badge === 'number' && item.badge > 0 && (
        <span
          className={clsx(
            'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
            item.badgeTone === 'red'
              ? 'bg-[#ef4343] text-white'
              : 'bg-[#2a9d8f] text-white'
          )}
        >
          {item.badge > 99 ? '99+' : item.badge}
        </span>
      )}
    </Link>
  );
}

const DoctorShell: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { user, practiceSession } = useAuth();
  const { isClinicEmployedClinician, roles } = usePermissions();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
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

  const practiceName =
    practiceSession?.practice?.tradingName?.trim() ||
    practiceSession?.practice?.name?.trim() ||
    (user && 'practiceName' in user ? String(user.practiceName || '').trim() : '') ||
    'Your practice';

  const navBySection = React.useMemo(() => {
    const items: NavItem[] = [
      { section: 'copilot', name: 'Ayah', href: '/ayah', icon: SparklesIcon },
      { section: 'copilot', name: 'Scribe', href: '/scribe', icon: MicrophoneIcon },
      { section: 'copilot', name: 'Evidence', href: '/evidence', icon: BookOpenIcon },
      { section: 'copilot', name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
      {
        section: 'clinical',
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
        section: 'clinical',
        name: 'Medical Records',
        href: '/medical-records',
        icon: ClipboardDocumentListIcon,
        badge: pendingRecordShares || undefined,
        badgeTone: 'teal',
      },
      { section: 'clinical', name: 'Analytics', href: '/analytics', icon: ChartBarIcon },
      { section: 'clinical', name: 'Outcomes', href: '/outcomes', icon: ArrowTrendingUpIcon },
      { section: 'clinical', name: 'Lab results', href: '/labs', icon: BeakerIcon },
      { section: 'clinical', name: 'Agency nurses', href: '/nursing', icon: UserGroupIcon },
      { section: 'clinical', name: 'Occupational health', href: '/occupational-health', icon: ShieldCheckIcon },
      {
        section: 'communication',
        name: 'Messages',
        href: '/messages',
        icon: ChatBubbleLeftRightIcon,
        badge: unreadMessages || undefined,
        badgeTone: 'red',
      },
      {
        section: 'communication',
        name: 'Health Monitor',
        href: '/health-monitor',
        icon: HeartIcon,
      },
      {
        section: 'practice',
        name: 'Invoices & Referrals',
        href: '/invoices',
        icon: CurrencyDollarIcon,
      },
      {
        section: 'practice',
        name: isClinicEmployedClinician ? 'My calendar' : 'Practice Calendar',
        href: '/practice-calendar',
        icon: CalendarDaysIcon,
      },
      {
        section: 'practice',
        name: isClinicEmployedClinician ? 'My schedule' : 'Settings',
        href: '/practice-settings',
        icon: WrenchScrewdriverIcon,
      },
    ];
    const grouped = new Map<NavSectionId, NavItem[]>();
    for (const section of DOCTOR_NAV_SECTION_ORDER) {
      grouped.set(section, []);
    }
    for (const item of items) {
      grouped.get(item.section)?.push(item);
    }
    return DOCTOR_NAV_SECTION_ORDER.map((section) => ({
      section,
      label: DOCTOR_NAV_SECTION_LABELS[section],
      items: grouped.get(section) ?? [],
    })).filter((block) => block.items.length > 0);
  }, [
    pendingAppointments,
    pendingRecordShares,
    pendingRequests,
    unreadMessages,
    isClinicEmployedClinician,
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
    <nav className="flex flex-1 flex-col overflow-hidden px-3 pb-5 pt-2">
      <div className="flex-1 space-y-4 overflow-y-auto">
        {navBySection.map((block) => (
          <div key={block.section}>
            {block.label ? (
              <p className="mb-1.5 px-3.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">
                {block.label}
              </p>
            ) : null}
            <div className="space-y-1">
              {block.items.map((item) => (
                <NavLink key={item.href} item={item} isActive={isActive} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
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
          <div className="flex h-[4.25rem] items-center gap-4 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e1e7ef] text-[#65758b] md:hidden"
              aria-label="Open navigation"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1 md:max-w-[min(320px,30vw)] md:flex-none">
              <h1 className="truncate font-heading text-2xl font-bold tracking-tight text-[var(--portal-heading)] sm:text-[1.75rem]">
                {practiceName}
              </h1>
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
              'portal-canvas relative z-10 min-w-0 flex-1 scroll-pt-[4.25rem]',
              location.pathname === '/ayah' ||
                location.pathname === '/dashboard' ||
                location.pathname === '/evidence' ||
                location.pathname === '/scribe' ||
                location.pathname.startsWith('/scribe/')
                ? 'flex min-h-0 flex-col overflow-hidden'
                : 'overflow-x-hidden overflow-y-auto overscroll-y-contain',
            )}
          >
            <div
              className={clsx(
                'min-w-0',
                location.pathname === '/ayah' ||
                  location.pathname === '/dashboard' ||
                  location.pathname === '/evidence' ||
                  location.pathname === '/scribe' ||
                  location.pathname.startsWith('/scribe/')
                  ? 'flex min-h-0 flex-1 flex-col'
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
