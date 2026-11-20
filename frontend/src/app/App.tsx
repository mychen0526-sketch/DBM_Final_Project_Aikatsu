import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminLayout } from '../layouts/AdminLayout'
import { UserLayout } from '../layouts/UserLayout'
import { AdminApprovalsPage } from '../pages/admin/AdminApprovalsPage'
import { AdminBatchesPage } from '../pages/admin/AdminBatchesPage'
import { CatalogEditorPage } from '../pages/admin/CatalogEditorPage'
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage'
import { AdminDrawResultsPage } from '../pages/admin/AdminDrawResultsPage'
import { AdminMembersPage } from '../pages/admin/AdminMembersPage'
import { AdminOrdersPage } from '../pages/admin/AdminOrdersPage'
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage'
import { AdminShippingPage } from '../pages/admin/AdminShippingPage'
import { CatalogPage } from '../pages/user/CatalogPage'
import { ExchangePage } from '../pages/user/ExchangePage'
import { ExchangePostPage } from '../pages/user/ExchangePostPage'
import { ExchangeRequestsPage } from '../pages/user/ExchangeRequestsPage'
import { HelpPage } from '../pages/user/HelpPage'
import { HomePage } from '../pages/user/HomePage'
import { MyCardsPage } from '../pages/user/MyCardsPage'
import { MyOrdersPage } from '../pages/user/MyOrdersPage'
import { OrderApplyPage } from '../pages/user/OrderApplyPage'
import { ShipmentsPage } from '../pages/user/ShipmentsPage'
import { SettingsPage } from '../pages/user/SettingsPage'
import '../styles/layouts.css'
import { RequireAuth } from './RequireAuth'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'

export function App() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />
      <Route element={<RequireAuth />}>
      <Route element={<UserLayout />}>
        <Route index element={<HomePage />} />
        <Route path="order" element={<OrderApplyPage />} />
        <Route path="orders" element={<MyOrdersPage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="cards" element={<MyCardsPage />} />
        <Route path="exchange" element={<ExchangePage />} />
        <Route path="exchange/requests" element={<ExchangeRequestsPage />} />
        <Route path="exchange/:postId" element={<ExchangePostPage />} />
        <Route path="shipments" element={<ShipmentsPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="theme-preview" element={<Navigate to="/settings" replace />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="design-lab" element={<Navigate to="/settings" replace />} />
      </Route>
      </Route>

      <Route element={<RequireAuth admin />}>
      <Route path="admin" element={<AdminLayout />}>
        <Route path="registrations" element={<Navigate to="/admin/approvals" replace />} />
        <Route index element={<AdminDashboardPage />} />
        <Route path="approvals" element={<AdminApprovalsPage />} />
        <Route path="members" element={<AdminMembersPage />} />
        <Route path="batches" element={<AdminBatchesPage />} />
        <Route path="catalog-editor" element={<CatalogEditorPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="draw-results" element={<AdminDrawResultsPage />} />
        <Route path="shipping" element={<AdminShippingPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
