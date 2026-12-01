import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { IncomingPage } from './pages/IncomingPage';
import { StockPage } from './pages/StockPage';
import { ProductionRequestPage } from './pages/ProductionRequestPage';
import { KittingPage } from './pages/KittingPage';
import { IssuePage } from './pages/IssuePage';
import { LineOpsPage } from './pages/LineOpsPage';
import { TraceabilityPage } from './pages/TraceabilityPage';
import { AdminPage } from './pages/AdminPage';
import { RoleCode } from './types/mms';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 10,
      retry: false,
    },
  },
});

function RequireAuth({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: RoleCode[];
}) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(user.roleCode)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <RequireAuth>
                    <AppLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route
                  path="master"
                  element={
                    <RequireAuth roles={['ADMIN']}>
                      <MasterDataPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="incoming"
                  element={
                    <RequireAuth roles={['ADMIN', 'WAREHOUSE']}>
                      <IncomingPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="stock"
                  element={
                    <RequireAuth roles={['ADMIN', 'PPIC', 'WAREHOUSE', 'MANAGEMENT']}>
                      <StockPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="pr"
                  element={
                    <RequireAuth roles={['ADMIN', 'PPIC', 'WAREHOUSE']}>
                      <ProductionRequestPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="kitting"
                  element={
                    <RequireAuth roles={['ADMIN', 'WAREHOUSE']}>
                      <KittingPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="issue"
                  element={
                    <RequireAuth roles={['ADMIN', 'WAREHOUSE']}>
                      <IssuePage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="line-ops"
                  element={
                    <RequireAuth roles={['ADMIN', 'LINE']}>
                      <LineOpsPage />
                    </RequireAuth>
                  }
                />
                <Route path="traceability" element={<TraceabilityPage />} />
                <Route
                  path="admin"
                  element={
                    <RequireAuth roles={['ADMIN', 'MANAGEMENT']}>
                      <AdminPage />
                    </RequireAuth>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
