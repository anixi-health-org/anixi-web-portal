import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  LockClosedIcon,
  RectangleStackIcon,
  ShareIcon,
  TrashIcon,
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

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  variant = 'header',
  onNavigate,
  subtitle,
  displayLabel,
}) => {
  const { user, logout, practiceSession, joinIntent } = useAuth();
  const { canManageContent, roles } = usePermissions();
  const navigate = useNavigate();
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
  const location = useLocation();
  const workspace =
    location.pathname === '/clinic' || location.pathname.startsWith('/clinic/') ? 'clinic' : 'clinical';
  const practiceName = practiceSession?.practice?.tradingName || practiceSession?.practice?.name;
  const personalDisplayName = resolvePracticeMemberDisplayName({
    userDisplayName: user?.displayName,
    memberDisplayName: practiceSession?.member?.displayName,
    memberEmail: practiceSession?.member?.email,
    userEmail: user?.email,
  });
  // The role for the workspace on screen, with the practice, so two roles never blur together.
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

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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

  const menuItems = isCaregiver
    ? [
        {
          label: 'My Profile',
          icon: UserCircleIcon,
          onClick: () => handleNavigate('/caregiver/profile'),
        },
        {
          label: 'Share Anixi',
          icon: ShareIcon,
          onClick: () => handleNavigate('/caregiver/share'),
        },
        {
          label: 'Change Password',
          icon: LockClosedIcon,
          onClick: () => handleNavigate('/caregiver/change-password'),
        },
      ]
    : isMarketPartner
      ? [
          {
            label: 'Partner overview',
            icon: UserCircleIcon,
            onClick: () => handleNavigate('/partner'),
          },
          {
            label: 'Listing profile',
            icon: Cog6ToothIcon,
            onClick: () => handleNavigate('/partner/listing'),
          },
          {
            label: 'Account',
            icon: Cog6ToothIcon,
            onClick: () => handleNavigate('/partner/account'),
          },
          {
            label: 'Change Password',
            icon: LockClosedIcon,
            onClick: () => handleNavigate('/change-password'),
          },
        ]
      : isClinicAdmin
      ? [
          ...(canManageContent
            ? [
                {
                  label: 'Content library',
                  icon: RectangleStackIcon,
                  onClick: () => handleNavigate('/clinic/content'),
                },
              ]
            : []),
          {
            label: 'Clinic settings',
            icon: Cog6ToothIcon,
            onClick: () => handleNavigate('/clinic/settings'),
          },
          {
            label: 'Change Password',
            icon: LockClosedIcon,
            onClick: () => handleNavigate('/clinic/change-password'),
          },
        ]
      : [
          {
            label: 'Professional Profile',
            icon: UserCircleIcon,
            onClick: () => handleNavigate('/professional-profile'),
          },
          {
            label: 'Share Anixi',
            icon: ShareIcon,
            onClick: () => handleNavigate('/share-anixi'),
          },
          {
            label: 'Change Password',
            icon: LockClosedIcon,
            onClick: () => handleNavigate('/change-password'),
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
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
          >
            <item.icon className="h-5 w-5 shrink-0 opacity-80" />
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleNavigate(deleteAccountPath)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/10"
        >
          <TrashIcon className="h-5 w-5 shrink-0" />
          Delete Account
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 flex w-full items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/15"
        >
          <ArrowRightOnRectangleIcon className="h-5 w-5 shrink-0" />
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-[8px] px-1.5 py-1 transition-all hover:bg-[#f8fafc]"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open account menu"
      >
        <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#427160] text-sm font-semibold text-white">
          {user?.role === 'doctor' && user.profileImageUrl ? (
            <img
              src={user.profileImageUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            initial
          )}
        </div>
        <div className="hidden min-w-0 text-left lg:block">
          <p className="max-w-[140px] truncate text-sm font-semibold text-[#0a0a0a]">
            {headerLabel}
          </p>
          <p className="max-w-[140px] truncate text-xs text-[#65758b]">{headerSubtitle}</p>
        </div>
        <ChevronDownIcon
          className={`h-4 w-4 text-[#65758b] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-72 origin-top-right overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl shadow-gray-200/50"
          role="menu"
        >
          <div className="border-b border-gray-100 bg-gradient-to-br from-anixi-green/5 to-transparent px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-anixi-green text-base font-semibold text-white">
                {user?.role === 'doctor' && user.profileImageUrl ? (
                  <img
                    src={user.profileImageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initial
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-sans text-sm font-semibold text-gray-900">
                  {isCaregiver || isClinicAdmin || !memberUsesDoctorHonorific(roles)
                    ? displayName
                    : clinicianDisplayName(displayName)}
                </p>
                <p className="truncate text-xs text-gray-500">{email}</p>
              </div>
            </div>
          </div>

          <div className="p-1.5">
            {menuItems.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={item.onClick}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-50"
              >
                <item.icon className="h-5 w-5 shrink-0 text-gray-400" />
                {item.label}
              </button>
            ))}
          </div>

          <div className="border-t border-gray-100 p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate(deleteAccountPath)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-red-600 transition-colors hover:bg-red-50"
            >
              <TrashIcon className="h-5 w-5 shrink-0" />
              Delete Account
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-50"
            >
              <ArrowRightOnRectangleIcon className="h-5 w-5 shrink-0 text-gray-400" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
