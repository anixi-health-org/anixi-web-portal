import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  LockClosedIcon,
  QuestionMarkCircleIcon,
  RectangleStackIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { usesClinicAdminPortal } from '../../lib/doctorAccess';
import { clinicianDisplayName } from '../../lib/clinicianName';
import {
  memberUsesDoctorHonorific,
  practiceMemberHeaderLabel,
  practiceMemberSubtitle,
  resolvePracticeMemberDisplayName,
  workspaceRoleSubtitle,
} from '../../lib/practiceMemberDisplay';

interface UserProfileMenuProps {
  variant?: 'header' | 'mobile';
  onNavigate?: () => void;
  subtitle?: string;
  displayLabel?: string;
}

type MenuItemDef = {
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  onClick: () => void;
  matchPath?: string;
  /** Primary row in the account menu (e.g. professional profile for clinicians). */
  emphasis?: boolean;
};

function menuItemIsActive(matchPath: string | undefined, pathname: string, search: string): boolean {
  if (!matchPath) return false;
  const [path, query] = matchPath.split('?');
  if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
  if (!query) return true;
  const expected = new URLSearchParams(query);
  const current = new URLSearchParams(search);
  let matches = true;
  expected.forEach((value, key) => {
    if (current.get(key) !== value) matches = false;
  });
  return matches;
}

function ProfileAvatar({
  profileImageUrl,
  initial,
  size = 'md',
}: {
  profileImageUrl?: string | null;
  initial: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'lg' ? 'h-9 w-9 text-sm' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-sm';
  return (
    <div
      className={clsx(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#427160] font-semibold text-white ring-1 ring-white/90',
        sizeClass,
      )}
    >
      {profileImageUrl ? (
        <img src={profileImageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </div>
  );
}

function AccountMenuRow({
  item,
  active,
}: {
  item: MenuItemDef;
  active: boolean;
}) {
  const Icon = item.icon;
  const emphasized = Boolean(item.emphasis);

  return (
    <button
      type="button"
      role="menuitem"
      onClick={item.onClick}
      className={clsx(
        'group flex w-full items-center gap-2.5 text-left transition-colors duration-150',
        emphasized ? 'rounded-xl border px-2.5 py-2' : 'rounded-lg px-2 py-1.5',
        emphasized
          ? active
            ? 'border-[#427160]/35 bg-[#eef6f2] text-[#1a4d4d] shadow-sm'
            : 'border-[#427160]/20 bg-gradient-to-br from-[#f4faf7] to-white text-[#1a4d4d] hover:border-[#427160]/30 hover:from-[#eef6f2]'
          : active
            ? 'bg-[#eef6f2] text-[#1a4d4d]'
            : 'text-[#344256] hover:bg-[#f8fafc]',
      )}
    >
      <span
        className={clsx(
          'flex shrink-0 items-center justify-center rounded-md transition-colors duration-150',
          emphasized ? 'h-8 w-8 rounded-lg' : 'h-7 w-7',
          emphasized || active
            ? 'bg-[#427160] text-white'
            : 'bg-[#eef4f1] text-anixi-green group-hover:bg-[#e3ede8]',
        )}
      >
        <Icon className={clsx(emphasized ? 'h-[18px] w-[18px]' : 'h-4 w-4')} aria-hidden />
      </span>
      <span
        className={clsx(
          'min-w-0 flex-1 leading-snug',
          emphasized ? 'text-[14px] font-semibold' : 'text-[13px] font-medium',
        )}
      >
        {item.label}
      </span>
    </button>
  );
}

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  variant = 'header',
  onNavigate,
  subtitle,
  displayLabel,
}) => {
  const { user, logout, practiceSession, joinIntent } = useAuth();
  const { canManageContent, roles } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isCaregiver = user?.role === 'caregiver';
  const isClinicAdmin =
    usesClinicAdminPortal(practiceSession) ||
    (user != null &&
      'accountKind' in user &&
      user.accountKind === 'clinic_admin' &&
      user.role === 'doctor');
  const isMarketPartner = joinIntent === 'market_partner' && user?.role === 'staff';
  const workspace =
    location.pathname === '/clinic' || location.pathname.startsWith('/clinic/') ? 'clinic' : 'clinical';
  const practiceName = practiceSession?.practice?.tradingName || practiceSession?.practice?.name;
  const personalDisplayName = resolvePracticeMemberDisplayName({
    userDisplayName: user?.displayName,
    memberDisplayName: practiceSession?.member?.displayName,
    memberEmail: practiceSession?.member?.email,
    userEmail: user?.email,
  });
  const roleSubtitle =
    workspaceRoleSubtitle(roles, workspace, practiceName, {
      isClinician: practiceSession?.member?.isClinician === true,
    }) ?? practiceMemberSubtitle(roles);
  const displayName =
    personalDisplayName ||
    user?.displayName ||
    (isCaregiver ? 'Caregiver' : roleSubtitle || (isClinicAdmin ? 'Admin' : 'Team member'));
  const initial = displayName.charAt(0).toUpperCase();
  const email = user?.email || '';
  const shortName = displayName.split(' ')[0];
  const headerLabel =
    displayLabel ||
    (isCaregiver || isMarketPartner
      ? shortName
      : practiceMemberHeaderLabel(displayName, roles));
  const headerSubtitle =
    subtitle ||
    (isCaregiver
      ? 'Caregiver'
      : isMarketPartner
        ? 'Market Partner'
        : roleSubtitle ||
          (isClinicAdmin ? 'Clinic/Hospital admin' : memberUsesDoctorHonorific(roles) ? 'Physician' : 'Team member'));

  const panelDisplayName =
    isCaregiver || isClinicAdmin || !memberUsesDoctorHonorific(roles)
      ? displayName
      : clinicianDisplayName(displayName);

  const profileImageUrl = user?.role === 'doctor' ? user.profileImageUrl : undefined;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const close = () => setOpen(false);

  const handleNavigate = (path: string) => {
    close();
    onNavigate?.();
    navigate(path);
  };

  const handleLogout = async () => {
    close();
    onNavigate?.();
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed', err);
    }
  };

  const menuItems: MenuItemDef[] = isCaregiver
    ? [
        {
          label: 'My Profile',
          icon: UserCircleIcon,
          onClick: () => handleNavigate('/caregiver/profile'),
          matchPath: '/caregiver/profile',
        },
        {
          label: 'Support',
          icon: QuestionMarkCircleIcon,
          onClick: () => handleNavigate('/caregiver/support'),
          matchPath: '/caregiver/support',
        },
        {
          label: 'Change Password',
          icon: LockClosedIcon,
          onClick: () => handleNavigate('/caregiver/change-password'),
          matchPath: '/caregiver/change-password',
        },
      ]
    : isMarketPartner
      ? [
          {
            label: 'Partner overview',
            icon: UserCircleIcon,
            onClick: () => handleNavigate('/partner'),
            matchPath: '/partner',
          },
          {
            label: 'Listing profile',
            icon: Cog6ToothIcon,
            onClick: () => handleNavigate('/partner/listing'),
            matchPath: '/partner/listing',
          },
          {
            label: 'Account',
            icon: Cog6ToothIcon,
            onClick: () => handleNavigate('/partner/account'),
            matchPath: '/partner/account',
          },
          {
            label: 'Change Password',
            icon: LockClosedIcon,
            onClick: () => handleNavigate('/change-password'),
            matchPath: '/change-password',
          },
        ]
      : isClinicAdmin
        ? [
            ...(canManageContent
              ? [
                  {
                    label: 'Content library',
                    icon: RectangleStackIcon,
                    onClick: () => handleNavigate('/clinic/programs?tab=content'),
                    matchPath: '/clinic/programs?tab=content',
                  },
                ]
              : []),
            {
              label: 'Clinic settings',
              icon: Cog6ToothIcon,
              onClick: () => handleNavigate('/clinic/settings'),
              matchPath: '/clinic/settings',
            },
            {
              label: 'Change Password',
              icon: LockClosedIcon,
              onClick: () => handleNavigate('/clinic/change-password'),
              matchPath: '/clinic/change-password',
            },
          ]
        : [
            {
              label: 'Professional Profile',
              icon: UserCircleIcon,
              onClick: () => handleNavigate('/professional-profile'),
              matchPath: '/professional-profile',
              emphasis: true,
            },
            {
              label: 'Change Password',
              icon: LockClosedIcon,
              onClick: () => handleNavigate('/change-password'),
              matchPath: '/change-password',
            },
          ];

  const deleteAccountPath = isCaregiver
    ? '/caregiver/delete-account'
    : isClinicAdmin
      ? '/clinic/delete-account'
      : '/delete-account';

  if (variant === 'mobile') {
    return (
      <div className="space-y-1 border-t border-white/10 pt-4">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">
          Account
        </p>
        {menuItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={clsx(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              menuItemIsActive(item.matchPath, location.pathname, location.search)
                ? 'bg-white/20 text-white'
                : 'text-white/90 hover:bg-white/10',
            )}
          >
            <item.icon className="h-5 w-5 shrink-0 opacity-90" />
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15"
        >
          <ArrowRightOnRectangleIcon className="h-5 w-5 shrink-0" />
          Sign out
        </button>
        <button
          type="button"
          onClick={() => handleNavigate(deleteAccountPath)}
          className="mt-1 w-full rounded-xl px-3 py-2 text-left text-xs font-normal text-white/50 transition-colors hover:bg-white/5 hover:text-white/70"
        >
          Delete account
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          'flex items-center gap-1.5 rounded-lg border px-1 py-0.5 transition-all duration-200',
          open
            ? 'border-[#427160]/25 bg-white shadow-sm'
            : 'border-transparent hover:bg-[#f8fafc]',
        )}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open account menu"
      >
        <ProfileAvatar profileImageUrl={profileImageUrl} initial={initial} size="md" />
        <div className="hidden min-w-0 text-left lg:block">
          <p className="max-w-[140px] truncate text-sm font-semibold text-[#0E2340]">{headerLabel}</p>
          <p className="max-w-[140px] truncate text-xs text-[#65758b]">{headerSubtitle}</p>
        </div>
        <ChevronDownIcon
          className={clsx('h-4 w-4 shrink-0 text-[#65758b] transition-transform duration-200', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          className="absolute right-0 z-50 mt-1.5 w-56 origin-top-right overflow-hidden rounded-xl border border-[#e1e7ef] bg-white shadow-xl shadow-gray-200/60 animate-portal-fade-in"
          role="menu"
          aria-label="Account menu"
        >
          <div className="border-b border-[#eef2f6] bg-[#f8fafc] px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <ProfileAvatar profileImageUrl={profileImageUrl} initial={initial} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#0E2340]">{panelDisplayName}</p>
                <p className="truncate text-[11px] text-[#65758b]">{email}</p>
                {practiceName && !isCaregiver && !isMarketPartner ? (
                  <p className="truncate text-[10px] font-medium uppercase tracking-wide text-anixi-green/90">
                    {practiceName}
                  </p>
                ) : (
                  <p className="truncate text-[10px] text-[#94a3b8]">{headerSubtitle}</p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1 bg-white p-2">
            {menuItems.map((item) => (
              <AccountMenuRow
                key={item.label}
                item={item}
                active={menuItemIsActive(item.matchPath, location.pathname, location.search)}
              />
            ))}
          </div>

          <div className="border-t border-[#eef2f6] bg-white p-2">
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleLogout()}
              className="flex w-full items-center gap-2 rounded-lg bg-[#f8fafc] px-2.5 py-2 text-left text-[13px] font-semibold text-[#344256] transition-colors hover:bg-[#eef2f6]"
            >
              <ArrowRightOnRectangleIcon className="h-4 w-4 shrink-0 text-[#427160]" aria-hidden />
              Sign out
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate(deleteAccountPath)}
              className="mt-0.5 w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-normal text-[#94a3b8] transition-colors hover:bg-[#f8fafc] hover:text-[#65758b]"
            >
              Delete account
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
