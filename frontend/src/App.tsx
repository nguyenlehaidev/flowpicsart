import React, { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './components/Layout/AdminLayout';
import { ADMIN_ROUTES } from './config/navigation';
import LoginPage from './pages/LoginPage';

function PageFallback() {
  return (
    <div className="card" style={{ color: '#64748b' }}>
      Đang tải trang...
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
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
          {ADMIN_ROUTES.map(({ path, index, component: Component }) =>
            index ? (
              <Route key={path} index element={<Component />} />
            ) : (
              <Route key={path} path={path.replace(/^\//, '')} element={<Component />} />
            )
          )}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
