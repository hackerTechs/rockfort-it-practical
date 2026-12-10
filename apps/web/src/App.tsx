import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/components/AuthProvider';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage';
import { BoardPage } from '@/features/tasks/BoardPage';
import { MaterialsPage } from '@/features/materials/MaterialsPage';
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage';
import { ContractorsPage } from '@/features/contractors/ContractorsPage';
import { ActivityPage } from '@/features/activity/ActivityPage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/projects/:id/board" element={<BoardPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/approvals" element={<ApprovalsPage />} />
          <Route path="/contractors" element={<ContractorsPage />} />
          <Route path="/activity" element={<ActivityPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}
