import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';

import { StaffLoginPage } from './pages/staff/StaffLoginPage';
import { ForgotPasswordPage } from './pages/staff/ForgotPasswordPage';
import { AdminLayout } from './pages/staff/AdminLayout';
import { OwnerDashboard } from './pages/staff/OwnerDashboard';
import { ManagerDashboard } from './pages/staff/ManagerDashboard';
import { PosPanel } from './pages/staff/PosPanel';
import { KdsPanel } from './pages/staff/KdsPanel';
import { WaiterPanel } from './pages/staff/WaiterPanel';
import { RiderPanel } from './pages/staff/RiderPanel';
import { InventoryPanel } from './pages/staff/InventoryPanel';
import { PurchasingPanel } from './pages/staff/PurchasingPanel';
import { FinancePanel } from './pages/staff/FinancePanel';
import { ReviewsPanel } from './pages/staff/ReviewsPanel';
import { OperationsPanel } from './pages/staff/OperationsPanel';
import { ReportsPanel } from './pages/staff/ReportsPanel';
import { StaffPanel } from './pages/staff/StaffPanel';
import { SettingsPanel } from './pages/staff/SettingsPanel';
import { TablesPanel } from './pages/staff/TablesPanel';
import { MenuPanel } from './pages/staff/MenuPanel';
import { DeliveryPanel } from './pages/staff/DeliveryPanel';

const HOME = { owner: 'owner', manager: 'manager', cashier: 'pos', kitchen: 'kds', waiter: 'waiter', rider: 'rider' };

const RoleHome = () => {
  const { user } = useAuth();
  return <Navigate to={`/admin/${HOME[user?.role] || 'pos'}`} replace />;
};

/** Blocks a route client-side for other roles (the API enforces the same rules server-side). */
const Only = ({ roles, children }) => {
  const { user } = useAuth();
  return roles.includes(user?.role) ? children : <Navigate to="/admin" replace />;
};

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <AuthProvider>
        <SocketProvider>
          <Routes>
            <Route path="/login" element={<StaffLoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ForgotPasswordPage />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<RoleHome />} />
              <Route path="owner" element={<Only roles={['owner']}><OwnerDashboard /></Only>} />
              <Route path="manager" element={<Only roles={['owner', 'manager']}><ManagerDashboard /></Only>} />
              <Route path="pos" element={<Only roles={['owner', 'manager', 'cashier']}><PosPanel /></Only>} />
              <Route path="kds" element={<Only roles={['owner', 'manager', 'kitchen']}><KdsPanel /></Only>} />
              <Route path="waiter" element={<Only roles={['owner', 'manager', 'waiter']}><WaiterPanel /></Only>} />
              <Route path="rider" element={<Only roles={['owner', 'manager', 'rider']}><RiderPanel /></Only>} />
              <Route path="inventory" element={<Only roles={['owner', 'manager', 'kitchen']}><InventoryPanel /></Only>} />
              <Route path="tables" element={<Only roles={['owner', 'manager', 'cashier', 'waiter']}><TablesPanel /></Only>} />
              <Route path="delivery" element={<Only roles={['owner', 'manager']}><DeliveryPanel /></Only>} />
              <Route path="menu" element={<Only roles={['owner', 'manager']}><MenuPanel /></Only>} />
              <Route path="purchasing" element={<Only roles={['owner', 'manager']}><PurchasingPanel /></Only>} />
              <Route path="finance" element={<Only roles={['owner', 'manager', 'cashier']}><FinancePanel /></Only>} />
              <Route path="reviews" element={<Only roles={['owner', 'manager']}><ReviewsPanel /></Only>} />
              <Route path="operations" element={<Only roles={['owner', 'manager']}><OperationsPanel /></Only>} />
              <Route path="reports" element={<Only roles={['owner', 'manager']}><ReportsPanel /></Only>} />
              <Route path="staff" element={<Only roles={['owner', 'manager']}><StaffPanel /></Only>} />
              <Route path="settings" element={<Only roles={['owner']}><SettingsPanel /></Only>} />
            </Route>

            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
