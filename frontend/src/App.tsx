import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Suspense, lazy } from "react";
import { AuthProvider, useAuth } from "./context/AuthProvider";
import Layout from "./components/Layout";
import ToastProvider from "./components/ToastProvider";
import MobileBlock from "./components/MobileBlock";
import { PageSkeleton } from "./components/ImprovedSkeleton";
import {
  RequireAuth,
  RequireRole,
  VerifyEmailScreen,
} from "./components/RoleGate";

// Critical path - load immediately (login, auth)
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import SetPasswordPage from "./pages/SetPasswordPage";

// Component to show LeavePage for all users (general leave request page)
function LeaveRedirectOrPage() {
  return <LeavePage />;
}

// Lazy load all page components for code splitting
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const TimePage = lazy(() => import("./pages/TimePage"));
// Timeflow Page
const TimeflowPage = lazy(() => import("./pages/TimeflowPage"));
const LeavePage = lazy(() => import("./pages/LeavePage"));
const PeoplePage = lazy(() => import("./pages/PeoplePage"));
const HierarchyPage = lazy(() => import("./pages/HierarchyPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const CheckinsPage = lazy(() => import("./pages/CheckinsPage"));
const LeaveCalendarPage = lazy(() => import("./pages/LeaveCalendarPage"));
const EmployeeDetailPage = lazy(() => import("./pages/EmployeeDetailPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const MyAuraPage = lazy(() => import("./pages/MyAuraPage"));
const AuraAdminPage = lazy(() => import("./pages/AuraAdminPage"));
const AnnouncementsPage = lazy(() => import("./pages/AnnouncementsPage"));
const BugReportsPage = lazy(() => import("./pages/BugReportsPage"));
const ClientDirectoryPage = lazy(() => import("./pages/ClientDirectoryPage"));
const PoliciesPage = lazy(() => import("./pages/PoliciesPage"));
const BillablesPage = lazy(() => import("./pages/BillablesPage"));
const AdSpendPage = lazy(() => import("./pages/AdSpendPage"));
const ExpenseManagerPage = lazy(() => import("./pages/ExpenseManagerPage"));
const ExpenseManagementPage = lazy(() => import("./pages/ExpenseManagementPage"));
const LeaveSummaryPage = lazy(() => import("./pages/LeaveSummaryPage"));
const LeaveManagementPage = lazy(() => import("./pages/LeaveManagementPage"));
const LeaveRegularizationPage = lazy(() => import("./pages/LeaveRegularizationPage"));
const TasksPage = lazy(() => import("./pages/TasksPage"));

// Loading fallback component with improved skeleton
const PageLoader = () => (
  <div className="p-6">
    <PageSkeleton />
  </div>
);

export default function App() {
  return (
    <MobileBlock>
      <AuthProvider>
        <ToastProvider />
        <BrowserRouter>
          <Routes>
            {/* Public auth routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/set-password" element={<SetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailScreen />} />

            {/* Protected app */}
            <Route
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route
                index
                element={
                  <Suspense fallback={<PageLoader />}>
                    <DashboardPage />
                  </Suspense>
                }
              />
              <Route
                path="time"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <TimePage />
                  </Suspense>
                }
              />
              <Route
                path="timeflow"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <TimeflowPage />
                  </Suspense>
                }
              />
              <Route
                path="tasks"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <TasksPage />
                  </Suspense>
                }
              />
              <Route
                path="leave"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <LeaveRedirectOrPage />
                  </Suspense>
                }
              />
              <Route
                path="announcements"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <AnnouncementsPage />
                  </Suspense>
                }
              />
              <Route
                path="policies"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PoliciesPage />
                  </Suspense>
                }
              />
              <Route
                path="clients"
                element={
                  <RequireRole roles={["admin"]}>
                    <Suspense fallback={<PageLoader />}>
                      <ClientDirectoryPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="profile"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <ProfilePage />
                  </Suspense>
                }
              />
              <Route
                path="aura"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <MyAuraPage />
                  </Suspense>
                }
              />

              <Route
                path="people/:id"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <EmployeeDetailPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="checkins"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <CheckinsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="people"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <PeoplePage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="hierarchy"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <HierarchyPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="onboarding"
                element={
                  <RequireRole roles={["admin", "hr"]}>
                    <Navigate to="/people?tab=onboarding" replace />
                  </RequireRole>
                }
              />
              <Route
                path="leave-management"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <LeaveManagementPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="bug-reports"
                element={
                  <RequireRole roles={["admin"]}>
                    <Suspense fallback={<PageLoader />}>
                      <BugReportsPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="aura-admin"
                element={
                  <RequireRole roles={["admin", "hr"]}>
                    <Suspense fallback={<PageLoader />}>
                      <AuraAdminPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="billables"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <BillablesPage />
                  </Suspense>
                }
              />
              <Route
                path="ad-spend"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <AdSpendPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              <Route
                path="expenses"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <ExpenseManagerPage />
                  </Suspense>
                }
              />
              <Route
                path="expense-management"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <ExpenseManagementPage />
                    </Suspense>
                  </RequireRole>
                }
              />
              {/* Legacy routes - redirect to combined page */}
              <Route
                path="expense-approval"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Navigate to="/expense-management" replace />
                  </RequireRole>
                }
              />
              <Route
                path="expense-payout"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Navigate to="/expense-management" replace />
                  </RequireRole>
                }
              />
              <Route
                path="leave-regularization"
                element={
                  <RequireRole roles={["admin", "hr", "manager"]}>
                    <Suspense fallback={<PageLoader />}>
                      <LeaveRegularizationPage />
                    </Suspense>
                  </RequireRole>
                }
              />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </MobileBlock>
  );
}
