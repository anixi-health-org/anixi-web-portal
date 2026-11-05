import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import AppointmentsPage from './pages/AppointmentsPage';
import { Dashboard } from './pages/Dashboard';
import AyahPage from './pages/AyahPage';
import ScribePage from './pages/ScribePage';
import ScribeTemplatesPage from './pages/ScribeTemplatesPage';
import EvidencePage from './pages/EvidencePage';
import AppointmentSummary from './pages/AppointmentSummary';
import TeleconsultPage from './pages/TeleconsultPage';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { Join } from './pages/Join';
import { Register } from './pages/Register';
import { CaregiverDashboard } from './components/caregiver/CaregiverDashboard';
import { CaregiverRoute } from './components/CaregiverRoute';
import { CaregiverLayout } from './components/CaregiverLayout';
import { CaregiverPatientsPage } from './pages/caregiver/CaregiverPatientsPage';
import { CaregiverPatientDetailPage } from './pages/caregiver/CaregiverPatientDetailPage';
import { CaregiverProfilePage } from './pages/caregiver/CaregiverProfilePage';
import { CaregiverSupportPage } from './pages/caregiver/CaregiverSupportPage';
import { CaregiverSharePage } from './pages/caregiver/CaregiverSharePage';
import { PatientProfile } from './pages/PatientProfile';
import { PatientFullDetailsPage } from './pages/PatientFullDetailsPage';
import { Patients } from './pages/Patients';
import DelegateAccept from './pages/DelegateAccept';
import ProfessionalProfile from './pages/Profile';
import PracticeSettingsPage from './pages/PracticeSettingsPage';
import PracticeCalendarPage from './pages/PracticeCalendarPage';
import ShareAnixi from './pages/ShareAnixi';
import ChangePassword from './pages/ChangePassword';
import Support from './pages/Support';
import DeleteAccount from './pages/DeleteAccount';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import { DoctorOnboardingPage } from './pages/DoctorOnboardingPage';
import { AccountUnderReviewPage } from './pages/AccountUnderReviewPage';
import ClinicSetupPage from './pages/ClinicSetupPage';
import InviteAcceptPage from './pages/InviteAcceptPage';
import PendingInvitesPage from './pages/PendingInvitesPage';
import CaregiverOnboardingPage from './pages/CaregiverOnboardingPage';
import { MarketPartnerOnboardingPage } from './pages/MarketPartnerOnboardingPage';
import { MarketPartnerReviewPage } from './pages/MarketPartnerReviewPage';
import { PartnerLayout } from './components/PartnerLayout';
import { PartnerRoute } from './components/PartnerRoute';
import { PartnerOverviewPage } from './pages/partner/PartnerOverviewPage';
import { PartnerListingPage } from './pages/partner/PartnerListingPage';
import { PartnerOfferingsPage } from './pages/partner/PartnerOfferingsPage';
import { PartnerOrdersPage } from './pages/partner/PartnerOrdersPage';
import { PartnerAccountPage } from './pages/partner/PartnerAccountPage';
import { ClinicAdminLayout } from './components/ClinicAdminLayout';
import { ClinicAdminRoute } from './components/ClinicAdminRoute';
import { ClinicPermissionGate } from './components/ClinicPermissionGate';
import ClinicAyahPage from './pages/clinic/ClinicAyahPage';
import ClinicAdminDashboard from './pages/clinic/ClinicAdminDashboard';
import ClinicAdminTeamPage from './pages/clinic/ClinicAdminTeamPage';
import ClinicAdminPatientsPage from './pages/clinic/ClinicAdminPatientsPage';
import ClinicAdminPatientAccountPage from './pages/clinic/ClinicAdminPatientAccountPage';
import ClinicAdminMemberAccountPage from './pages/clinic/ClinicAdminMemberAccountPage';
import ClinicAdminSettingsPage from './pages/clinic/ClinicAdminSettingsPage';
import ClinicAdminSchedulePage from './pages/clinic/ClinicAdminSchedulePage';
import ClinicAdminInvoicesPage from './pages/clinic/ClinicAdminInvoicesPage';
import ClinicAdminClaimsPage from './pages/clinic/ClinicAdminClaimsPage';
import ClinicAdminQueuePage from './pages/clinic/ClinicAdminQueuePage';
import ClinicAdminRoomsPage from './pages/clinic/ClinicAdminRoomsPage';
import ClinicRoomDetailPage from './pages/clinic/ClinicRoomDetailPage';
import ClinicAdminReportsPage from './pages/clinic/ClinicAdminReportsPage';
import ClinicAdminAuditLogPage from './pages/clinic/ClinicAdminAuditLogPage';
import NursingAgenciesPage from './pages/NursingAgenciesPage';
import ReferralsPage from './pages/ReferralsPage';
import ScreeningDaysPage from './pages/ScreeningDaysPage';
import ScreeningDayDetailPage from './pages/ScreeningDayDetailPage';
import ContentLibraryPage from './pages/ContentLibraryPage';
import { ContentPermissionRoute } from './components/ContentPermissionRoute';
import { ClinicOperationalSettingsGate } from './components/ClinicOperationalSettingsGate';
import EmployerDashboardPage from './pages/employer/EmployerDashboardPage';
import { EmployerRoute } from './components/EmployerRoute';
import {
  AnalyticsPage,
  HealthMonitorPage,
  MedicalRecordsPage,
  MessagesPage,
  NotificationsPage,
} from './pages/V2FeaturePages';
import MoodCheckerPage from './pages/MoodCheckerPage';
import AdherenceCalendarPage from './pages/AdherenceCalendarPage';
import AdherenceLogsPage from './pages/AdherenceLogsPage';
import AdherenceDailyPage from './pages/AdherenceDailyPage';
import VitalsHistoryPage from './pages/VitalsHistoryPage';
import { PatientMedicalVaultPage } from './pages/PatientMedicalVaultPage';
import WearableDataPage from './pages/WearableDataPage';
import { PatientPrescriptionsPage } from './pages/PatientPrescriptionsPage';
import { PatientFormsPage } from './pages/PatientFormsPage';
import PostConsultPage from './pages/PostConsultPage';
import InvoicesPage from './pages/InvoicesPage';
import InvoiceCreate from './pages/InvoiceCreate';
import InvoiceDetails from './pages/InvoiceDetails';
import PrintDocumentsPage from './pages/PrintDocumentsPage';
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: true,
      refetchOnMount: false,
    },
  },
});

const SignUpRedirect: React.FC = () => {
  const [searchParams] = useSearchParams();
  const ref = searchParams.get('ref');
  const target = ref
    ? `/register?role=patient&ref=${encodeURIComponent(ref)}`
    : '/register?role=patient';
  return <Navigate to={target} replace />;
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/join" element={<Join />} />
          <Route path="/join/invite" element={<InviteAcceptPage />} />
          <Route path="/invites/pending" element={<PendingInvitesPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset/:code" element={<ResetPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/set-password" element={<ResetPassword />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/register/caregiver"
            element={<Navigate to="/register?role=caregiver&path=caregiver" replace />}
          />
          <Route path="/sign-up" element={<SignUpRedirect />} />
          <Route path="/delegate/accept" element={<DelegateAccept />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route
            path="/market-partner/onboarding"
            element={
              <ProtectedRoute>
                <MarketPartnerOnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/market-partner/review"
            element={
              <ProtectedRoute>
                <MarketPartnerReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/partner"
            element={
              <ProtectedRoute>
                <PartnerRoute>
                  <PartnerLayout />
                </PartnerRoute>
              </ProtectedRoute>
            }
          >
            <Route index element={<PartnerOverviewPage />} />
            <Route path="listing" element={<PartnerListingPage />} />
            <Route path="offerings" element={<PartnerOfferingsPage />} />
            <Route path="orders" element={<PartnerOrdersPage />} />
            <Route path="account" element={<PartnerAccountPage />} />
          </Route>
          <Route
            path="/clinic-setup"
            element={
              <ProtectedRoute>
                <ClinicSetupPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <DoctorOnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/account-review"
            element={
              <ProtectedRoute>
                <AccountUnderReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clinic"
            element={
              <ProtectedRoute>
                <ClinicAdminRoute>
                  <ClinicAdminLayout />
                </ClinicAdminRoute>
              </ProtectedRoute>
            }
          >
            <Route index element={<ClinicAdminDashboard />} />
            <Route path="ayah" element={<ClinicAyahPage />} />
            <Route
              path="team"
              element={
                <ClinicPermissionGate requires="manageMembers">
                  <ClinicAdminTeamPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="team/:memberId"
              element={
                <ClinicPermissionGate requires="manageMembers">
                  <ClinicAdminMemberAccountPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="patients"
              element={
                <ClinicPermissionGate requires="managePatients">
                  <ClinicAdminPatientsPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="patients/:patientId"
              element={
                <ClinicPermissionGate requires="managePatients" allowClinician>
                  <ClinicAdminPatientAccountPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="schedule"
              element={
                <ClinicPermissionGate requires="manageAppointments">
                  <ClinicAdminSchedulePage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="invoices"
              element={
                <ClinicPermissionGate requires="viewBilling">
                  <ClinicAdminInvoicesPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="claims"
              element={
                <ClinicPermissionGate requires="viewBilling">
                  <ClinicAdminClaimsPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="queue"
              element={
                <ClinicPermissionGate requires="manageAppointments">
                  <ClinicAdminQueuePage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="rooms"
              element={
                <ClinicPermissionGate requires="manageAppointments">
                  <ClinicAdminRoomsPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="rooms/:roomId"
              element={
                <ClinicPermissionGate requires="manageAppointments">
                  <ClinicRoomDetailPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="reports"
              element={
                <ClinicPermissionGate requires="viewBilling">
                  <ClinicAdminReportsPage />
                </ClinicPermissionGate>
              }
            />
            <Route path="nursing" element={<NursingAgenciesPage />} />
            <Route
              path="audit"
              element={
                <ClinicPermissionGate requires="manageMembers">
                  <ClinicAdminAuditLogPage />
                </ClinicPermissionGate>
              }
            />
            <Route
              path="content"
              element={
                <ContentPermissionRoute>
                  <ContentLibraryPage />
                </ContentPermissionRoute>
              }
            />
            <Route path="share" element={<Navigate to="/clinic" replace />} />
            <Route path="appointments" element={<Navigate to="/clinic/schedule" replace />} />
            <Route path="calendar" element={<Navigate to="/clinic/schedule" replace />} />
            <Route
              path="settings"
              element={
                <ClinicOperationalSettingsGate>
                  <ClinicAdminSettingsPage />
                </ClinicOperationalSettingsGate>
              }
            />
            <Route path="support" element={<Support />} />
            <Route path="change-password" element={<ChangePassword />} />
            <Route path="delete-account" element={<DeleteAccount />} />
          </Route>
          <Route
            path="/employer"
            element={
              <EmployerRoute>
                <EmployerDashboardPage />
              </EmployerRoute>
            }
          />
          <Route
            path="/caregiver/onboarding"
            element={
              <CaregiverRoute skipOnboardingCheck>
                <CaregiverOnboardingPage />
              </CaregiverRoute>
            }
          />
          <Route
            path="/caregiver"
            element={
              <CaregiverRoute>
                <CaregiverLayout />
              </CaregiverRoute>
            }
          >
            <Route index element={<CaregiverDashboard />} />
            <Route path="patients" element={<CaregiverPatientsPage />} />
            <Route path="patients/:patientId" element={<CaregiverPatientDetailPage />} />
            <Route path="profile" element={<CaregiverProfilePage />} />
            <Route path="support" element={<CaregiverSupportPage />} />
            <Route path="share" element={<CaregiverSharePage />} />
            <Route path="change-password" element={<ChangePassword />} />
            <Route path="delete-account" element={<DeleteAccount />} />
          </Route>
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <Layout>
                  <Routes>
                    <Route path="/onboarding" element={<DoctorOnboardingPage />} />
                    <Route path="/account-review" element={<AccountUnderReviewPage />} />
                    <Route path="/ayah" element={<AyahPage />} />
                    <Route path="/scribe" element={<ScribePage />} />
                    <Route path="/scribe/templates" element={<ScribeTemplatesPage />} />
                    <Route path="/scribe/:sessionId" element={<ScribePage />} />
                    <Route path="/evidence" element={<EvidencePage />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/patient-list" element={<Navigate to="/patients" replace />} />
                    <Route path="/patient-profile/:patientId" element={<PatientProfile />} />
                    <Route path="/patient-profile/:patientId/details" element={<PatientFullDetailsPage />} />
                    <Route path="/patient-profile/:patientId/mood-checker" element={<MoodCheckerPage />} />
                    <Route path="/patient-profile/:patientId/adherence-calendar" element={<AdherenceCalendarPage />} />
                    <Route path="/patient-profile/:patientId/adherence-logs" element={<AdherenceLogsPage />} />
                    <Route path="/patient-profile/:patientId/adherence-daily/:date" element={<AdherenceDailyPage />} />
                    <Route path="/patient-profile/:patientId/vitals-history" element={<VitalsHistoryPage />} />
                    <Route path="/patient-profile/:patientId/medical-records" element={<PatientMedicalVaultPage />} />
                    <Route path="/patient-profile/:patientId/wearable" element={<WearableDataPage />} />
                    <Route path="/patient-profile/:patientId/prescriptions" element={<PatientPrescriptionsPage />} />
                    <Route path="/patient-profile/:patientId/forms" element={<PatientFormsPage />} />
                    <Route path="/patients" element={<Patients />} />
                    <Route path="/appointments" element={<AppointmentsPage />} />
                    <Route path="/appointments/:appointmentId" element={<AppointmentSummary />} />
                    <Route path="/appointments/:appointmentId/post-consult" element={<PostConsultPage />} />
                    <Route path="/teleconsult/:appointmentId" element={<TeleconsultPage />} />
                    <Route path="/medical-records" element={<MedicalRecordsPage />} />
                    <Route path="/analytics" element={<AnalyticsPage />} />
                    <Route path="/messages" element={<MessagesPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/health-monitor" element={<HealthMonitorPage />} />
                    <Route path="/invoices" element={<InvoicesPage />} />
                    <Route path="/referrals" element={<ReferralsPage />} />
                    <Route path="/screenings" element={<ScreeningDaysPage />} />
                    <Route path="/screenings/:eventId" element={<ScreeningDayDetailPage />} />
                    <Route path="/invoices/new/:appointmentId" element={<InvoiceCreate />} />
                    <Route path="/invoices/:invoiceId" element={<InvoiceDetails />} />
                    <Route path="/appointments/:appointmentId/print-docs" element={<PrintDocumentsPage />} />
                    <Route path="/professional-profile" element={<ProfessionalProfile />} />
                    <Route path="/practice-settings" element={<PracticeSettingsPage />} />
                    <Route path="/practice-calendar" element={<PracticeCalendarPage />} />
                    {/* Content was removed from the doctor portal (product decision, Oct 2026). */}
                    <Route path="/content" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/share-anixi" element={<ShareAnixi />} />
                    <Route path="/change-password" element={<ChangePassword />} />
                    <Route path="/support" element={<Support />} />
                    <Route path="/delete-account" element={<DeleteAccount />} />
                  </Routes>
                </Layout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
export default App;
