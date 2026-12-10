import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './components/Layout/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import EmailsPage from './pages/EmailsPage';
import PicsartAccountsPage from './pages/PicsartAccountsPage';
import CustomerCreditsPage from './pages/CustomerCreditsPage';
import JobLogsPage from './pages/JobLogsPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="emails" element={<EmailsPage />} />
        <Route path="picsart-accounts" element={<PicsartAccountsPage />} />
        <Route path="customer-credits" element={<CustomerCreditsPage />} />
        <Route path="job-logs" element={<JobLogsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
