import {
  Bars3Icon,
  BeakerIcon,
  CalendarDaysIcon,
  BanknotesIcon,
  ArrowTrendingUpIcon,
  ChartBarIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  HomeIcon,
  LifebuoyIcon,
  QueueListIcon,
  SparklesIcon,
  UserGroupIcon,
  UsersIcon,
  XMarkIcon,
  BuildingOffice2Icon,
  MapPinIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AskAnixiProvider } from '../context/AskAnixiContext';
import { useAuth } from '../hooks/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { setAdherenceRulesPracticeContext } from '../services/adherenceRulesService';
import { AnixiLogo } from './brand/AnixiLogo';
import { ClinicErrorBoundary } from './clinic/ClinicErrorBoundary';
import {
  practiceMemberHeaderLabel,
  practiceMemberSubtitle,
  resolvePracticeMemberDisplayName,
  workspaceRoleSubtitle,
} from '../lib/practiceMemberDisplay';
import { UserProfileMenu } from './page-layout/UserProfileMenu';

type NavSectionId = 'today' | 'care' | 'business' | 'admin';

type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  section: NavSectionId;
  requires?:
    | 'manageMembers'
    | 'managePatients'
    | 'manageAppointments'
    | 'editBookingPolicies'
    | 'viewBilling'
    | 'manageContent';
  module?: string;
  comingSoon?: boolean;
};

const NAV_SECTION_LABELS: Record<NavSectionId, string> = {
  today: '',
  care: 'People & care',
  business: 'Billing & insights',
  admin: 'Compliance & setup',
};

const NAV_SECTION_ORDER: NavSectionId[] = ['today', 'care', 'business', 'admin'];

/** Daily workflow first, then roster/AI, billing/analytics, compliance last. */
const mainNav: NavItem[] = [
  { section: 'today', name: 'Overview', href: '/clinic', icon: HomeIcon },
  { section: 'today', name: 'Ayah', href: '/clinic/ayah', icon: SparklesIcon, module: 'ayah_clinician' },
  {
    section: 'today',
    name: 'Schedule & Appointments',
    href: '/clinic/schedule',
    icon: CalendarDaysIcon,
    requires: 'manageAppointments',
  },
  {
    section: 'today',
    name: 'Front desk',
    href: '/clinic/queue',
    icon: QueueListIcon,
    requires: 'manageAppointments',
    module: 'front_desk',
  },
  {
    section: 'today',
    name: 'Rooms',
    href: '/clinic/rooms',
    icon: BuildingOffice2Icon,
    requires: 'manageAppointments',
    module: 'front_desk',
  },
  {
    section: 'care',
    name: 'Patients',
    href: '/clinic/patients',
    icon: UsersIcon,
    requires: 'managePatients',
  },
  {
    section: 'care',
    name: 'Team & doctors',
    href: '/clinic/team',
    icon: UserGroupIcon,
    requires: 'manageMembers',
  },
  {
    section: 'care',
    name: 'Lab results',
    href: '/clinic/labs',
    icon: BeakerIcon,
    module: 'lab_orders',
    comingSoon: true,
  },
  {
    section: 'care',
    name: 'Outcomes',
    href: '/clinic/outcomes',
    icon: ArrowTrendingUpIcon,
  },
  {
    section: 'care',
    name: 'Screening & programs',
    href: '/clinic/programs',
    icon: BeakerIcon,
    module: 'screening',
  },
  {
    section: 'business',
    name: 'Invoices & claims',
    href: '/clinic/billing',
    icon: BanknotesIcon,
    requires: 'viewBilling',
  },
  {
    section: 'business',
    name: 'Reports',
    href: '/clinic/reports',
    icon: ChartBarIcon,
    requires: 'viewBilling',
    module: 'reports',
  },
  {
    section: 'business',
    name: 'Debtors',
    href: '/clinic/debtors',
    icon: BanknotesIcon,
    requires: 'viewBilling',
    module: 'debtors',
  },
  { section: 'care', name: 'Beds', href: '/clinic/beds', icon: BuildingOffice2Icon, module: 'adt' },
  { section: 'care', name: 'Wards', href: '/clinic/wards', icon: QueueListIcon, module: 'wards' },
  { section: 'care', name: 'Emergency', href: '/clinic/emergency', icon: QueueListIcon, module: 'emergency' },
  { section: 'care', name: 'Theatre', href: '/clinic/theatre', icon: DocumentTextIcon, module: 'theatre' },
  { section: 'care', name: 'Ward pharmacy', href: '/clinic/inpatient-pharmacy', icon: BeakerIcon, module: 'inpatient_pharmacy' },
  { section: 'care', name: 'Discharge', href: '/clinic/discharge', icon: DocumentTextIcon, module: 'discharge' },
  { section: 'business', name: 'Departments', href: '/clinic/departments', icon: ChartBarIcon, module: 'department_dashboards' },
  { section: 'care', name: 'Immunisation', href: '/clinic/immunisation', icon: BeakerIcon, module: 'immunisation' },
  { section: 'care', name: 'Notifiable', href: '/clinic/notifiable', icon: DocumentTextIcon, module: 'notifiable' },
  { section: 'care', name: 'Registries', href: '/clinic/registries', icon: UsersIcon, module: 'registries' },
  { section: 'business', name: 'DHIS2', href: '/clinic/dhis2', icon: ChartBarIcon, module: 'dhis2' },
  {
    section: 'admin',
    name: 'Facilities',
    href: '/clinic/facilities',
    icon: MapPinIcon,
    requires: 'editBookingPolicies',
  },
  {
    section: 'admin',
    name: 'Clinic settings',
    href: '/clinic/settings',
    icon: Cog6ToothIcon,
    requires: 'editBookingPolicies',
  },
  {
    section: 'admin',
    name: 'Modules',
    href: '/clinic/settings/modules',
    icon: QueueListIcon,
    requires: 'manageMembers',
  },
  {
    section: 'admin',
    name: 'Audit log',
    href: '/clinic/audit',
    icon: DocumentTextIcon,
    requires: 'manageMembers',
  },
];

const supportNav: NavItem = {
  section: 'admin',
  name: 'Support',
  href: '/clinic/support',
  icon: LifebuoyIcon,
};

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
        'group flex w-full items-center gap-3 rounded-[10px] text-[14px] font-medium leading-snug transition-all duration-200',
        nested ? 'px-3 py-2' : 'px-3.5 py-2.5',
        active
          ? 'portal-nav-active text-white'
          : 'text-white/90 hover:bg-white/15 hover:text-white hover:shadow-sm'
      )}
    >
      <Icon
        className={clsx(
          'h-5 w-5 shrink-0',
          active ? 'text-white' : 'text-white/80 group-hover:text-white'
        )}
      />
      <span className="min-w-0 flex-1 truncate leading-snug" title={item.name}>
        {item.name}
      </span>
      {item.comingSoon ? (
        <span
          className={clsx(
            'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none tracking-wide',
            active ? 'bg-white/25 text-white' : 'bg-white/15 text-white/80'
          )}
        >
          Coming soon
        </span>
      ) : null}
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

export const ClinicAdminLayout: React.FC = () => (
  <AskAnixiProvider>
    <ClinicAdminShell />
  </AskAnixiProvider>
);

const ClinicAdminShell: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const { can, isOwner, isPracticeManager, roles } = usePermissions();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [openMenus, setOpenMenus] = React.useState<Partial<Record<NavSectionId, boolean>>>({});

  const enabledModules = practiceSession?.practice?.enabledModules;
  const visibleNav = React.useMemo(
    () =>
      mainNav.filter((item) => {
        // Sole content creators — overview, content tools, and Ayah only (plus Support in footer).
        const contentCreatorOnly =
          roles.length === 1 && roles[0] === 'content_creator';
        if (contentCreatorOnly) {
          return (
            item.href === '/clinic' ||
            item.href === '/clinic/programs' ||
            item.href === '/clinic/ayah'
          );
        }
        if (item.module && enabledModules && !enabledModules.includes(item.module)) return false;
        if (!item.requires) return true;
        if (isOwner || isPracticeManager) return true;
        if (item.href === '/clinic/settings') {
          return (
            can('editBookingPolicies') ||
            can('manageMembers') ||
            can('manageAppointments') ||
            can('manageSoftBlocks') ||
            can('viewBilling')
          );
        }
        if (item.requires === 'editBookingPolicies' && can('viewBilling')) return true;
        if (item.requires === 'manageAppointments') return can('manageAppointments');
        if (item.requires === 'viewBilling') return can('viewBilling');
        if (item.requires === 'manageContent') return can('manageContent');
        return can(item.requires);
      }),
    [can, enabledModules, isOwner, isPracticeManager, roles]
  );

  React.useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  const pathMatches = (href: string) => {
    if (href === '/clinic') return location.pathname === '/clinic';
    if (href === '/clinic/programs') {
      return (
        location.pathname === '/clinic/programs' ||
        location.pathname.startsWith('/clinic/screenings/')
      );
    }
    if (href === '/clinic/billing') {
      return (
        location.pathname === '/clinic/billing' ||
        location.pathname.startsWith('/clinic/invoices/')
      );
    }
    return location.pathname === href || location.pathname.startsWith(`${href}/`);
  };

  const isActive = (path: string) => {
    if (!pathMatches(path)) return false;
    const hrefs = [...visibleNav.map((item) => item.href), supportNav.href];
    const winner = hrefs.filter(pathMatches).sort((a, b) => b.length - a.length)[0];
    return winner === path;
  };

  const closeMobile = () => setMobileNavOpen(false);
  const profileLabel = practiceMemberHeaderLabel(
    resolvePracticeMemberDisplayName({
      userDisplayName: user?.displayName,
      memberDisplayName: practiceSession?.member?.displayName,
      memberEmail: practiceSession?.member?.email,
      userEmail: user?.email,
    }),
    roles,
  );
  const clinicName = practiceSession?.practice?.name || 'Your clinic';
  const memberSubtitle =
    workspaceRoleSubtitle(roles, 'clinic', practiceSession?.practice?.name) ?? practiceMemberSubtitle(roles);
  const isAyahRoute = location.pathname === '/clinic/ayah';

  React.useEffect(() => {
    setAdherenceRulesPracticeContext(practiceSession?.practice?.id);
  }, [practiceSession?.practice?.id]);

  const navBySection = React.useMemo(() => {
    const grouped = new Map<NavSectionId, NavItem[]>();
    for (const section of NAV_SECTION_ORDER) {
      grouped.set(section, []);
    }
    for (const item of visibleNav) {
      grouped.get(item.section)?.push(item);
    }
    return NAV_SECTION_ORDER.map((section) => ({
      section,
      label: NAV_SECTION_LABELS[section],
      items: grouped.get(section) ?? [],
    })).filter((block) => block.items.length > 0);
  }, [visibleNav]);

  const sidebarNav = (onNavigate?: () => void) => (
    <nav className="flex flex-1 flex-col overflow-hidden px-3 pb-5 pt-2">
      <div className="portal-sidebar-scroll min-h-0 flex-1 space-y-1">
        {navBySection.map((block) =>
          block.label ? (
            <NavMenu
              key={block.section}
              label={block.label}
              items={block.items}
              open={Boolean(openMenus[block.section])}
              onToggle={() =>
                setOpenMenus((prev) => ({ ...prev, [block.section]: !prev[block.section] }))
              }
              isActive={isActive}
              onNavigate={onNavigate}
            />
          ) : (
            <div key={block.section} className="space-y-1 pb-2">
              {block.items.map((item) => (
                <NavLink key={item.href} item={item} isActive={isActive} onNavigate={onNavigate} />
              ))}
            </div>
          ),
        )}
      </div>
      <div className="mt-3 border-t border-white/15 pt-3">
        <NavLink item={supportNav} isActive={isActive} onNavigate={onNavigate} />
      </div>
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--portal-bg-base)]">
      <aside className="portal-sidebar portal-sidebar--desktop fixed inset-y-0 left-0">
        <div className="border-b border-white/10 px-4 py-5">
          <AnixiLogo variant="sidebar" subtitle="CLINIC ADMIN" linkTo="/clinic/ayah" />
        </div>
        {sidebarNav()}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pl-0 md:pl-64">
        <header className="glass-header sticky top-0 z-30">
          <div className="flex h-16 items-center gap-4 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e1e7ef] text-[#65758b] md:hidden"
              aria-label="Open navigation"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="portal-shell-title">{clinicName}</h1>
            </div>
            <UserProfileMenu displayLabel={profileLabel} subtitle={memberSubtitle ?? undefined} />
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
                  subtitle="CLINIC ADMIN"
                  linkTo="/clinic/ayah"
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
          className={clsx(
            'portal-canvas relative z-10 min-h-0 min-w-0 flex-1',
            isAyahRoute
              ? 'flex flex-col overflow-hidden'
              : 'portal-scrollbar-hidden overflow-x-hidden overflow-y-auto overscroll-y-contain pb-8',
          )}
        >
          <ClinicErrorBoundary key={location.pathname}>
            <div
              className={clsx(
                'min-w-0',
                isAyahRoute ? 'flex min-h-0 flex-1 flex-col' : undefined,
              )}
            >
              <Outlet />
            </div>
          </ClinicErrorBoundary>
        </main>
      </div>
    </div>
  );
};
