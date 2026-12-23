/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { PlatformProvider } from './context/PlatformContext';
import { MainLayout } from './layouts/MainLayout';
import { HomePage } from './pages/HomePage';
import { CategoryPage } from './pages/CategoryPage';
import { VideoDetailsPage } from './pages/VideoDetailsPage';
import { ChannelPage } from './pages/ChannelPage';
import { AuthPage } from './pages/AuthPage';
import { PurchasePage } from './pages/PurchasePage';
import { LegalPage } from './pages/LegalPage';
import { AppDownloadPage } from './pages/AppDownloadPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { UserDashboard } from './user/UserDashboard';
import { CreatorDashboard } from './creator/CreatorDashboard';
import { AdminDashboard } from './admin/AdminDashboard';
import { AdminRouteGuard } from './auth/AdminRouteGuard';
import { AgeGateModal } from './components/AgeGateModal';
import { ToastContainer } from './components/ToastContainer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <PlatformProvider>
          <BrowserRouter>
            <Routes>
              {/* Protected full-workspace Admin Dashboard (all nested admin routes guarded) */}
              <Route
                path="/admin"
                element={
                  <AdminRouteGuard>
                    <AdminDashboard />
                  </AdminRouteGuard>
                }
              />
              <Route
                path="/admin/:section"
                element={
                  <AdminRouteGuard>
                    <AdminDashboard />
                  </AdminRouteGuard>
                }
              />
              <Route
                path="/admin/*"
                element={
                  <AdminRouteGuard>
                    <AdminDashboard />
                  </AdminRouteGuard>
                }
              />

              {/* Public & Creator/User shared platform layout */}
              <Route element={<MainLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/browse" element={<CategoryPage />} />
                <Route path="/category/:slug" element={<CategoryPage />} />
                <Route path="/video/:id" element={<VideoDetailsPage />} />
                <Route path="/channel/:id" element={<ChannelPage />} />
                <Route path="/purchase/:videoId" element={<PurchasePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/dashboard" element={<UserDashboard />} />
                <Route path="/creator" element={<CreatorDashboard />} />
                <Route path="/legal/:section" element={<LegalPage />} />
                <Route path="/download" element={<AppDownloadPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>

            <AgeGateModal />
            <ToastContainer />
            <ConfirmDialog />
            <OfflineIndicator />
          </BrowserRouter>
        </PlatformProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
