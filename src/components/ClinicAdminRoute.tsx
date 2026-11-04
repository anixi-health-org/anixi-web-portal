import React from 'react';
import { Navigate } from 'react-router-dom';
import { AppShellSkeleton } from './ui/Skeleton';
import { useAuth } from '../hooks/AuthContext';
import {
  isClinicOwner,
  professionalHomePath,
  usesClinicAdminPortal,
} from '../lib/doctorAccess';
import type { Doctor } from '../types';

type ClinicAdminRouteProps = {
  children: React.ReactNode;
};

export const ClinicAdminRoute: React.FC<ClinicAdminRouteProps> = ({ children }) => {
  const {
    isAuthenticated,
    isLoading,
    user,
    practiceSession,
    joinIntent,
    clinicOnboardingComplete,
  } = useAuth();

  if (isLoading) {
    return <AppShellSkeleton />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!usesClinicAdminPortal(practiceSession)) {
    const fallback =
      user?.role === 'doctor'
        ? professionalHomePath(user as Doctor, {
            joinIntent,
            hasPractice: Boolean(practiceSession),
            clinicOnboardingComplete,
            isClinicOwner: isClinicOwner(practiceSession),
            practiceSession,
          })
        : user?.role === 'caregiver'
          ? '/caregiver'
          : '/ayah';
    return <Navigate to={fallback} replace />;
  }

  // Staff joining an existing clinic skip the owner's setup wizard.
  if (isClinicOwner(practiceSession) && !clinicOnboardingComplete) {
    return <Navigate to="/clinic-setup" replace />;
  }

  return <>{children}</>;
};
