import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/auth';
import AdminLayout from './layouts/AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Board from './pages/Board';
import Platform from './pages/Platform';
import Upload from './pages/Upload';
import Simulation from './pages/Simulation';
import Salary from './pages/Salary';
import Alert from './pages/Alert';
import Report from './pages/Report';
import User from './pages/User';
import Role from './pages/Role';
import PlatformManage from './pages/PlatformManage';
import Log from './pages/Log';
import Setting from './pages/Setting';
import ExpenseRules from './pages/ExpenseRules';
import FinanceCategories from './pages/FinanceCategories';
import ProductProfit from './pages/ProductProfit';
import Reconciliation from './pages/Reconciliation';
import ShortCycle from './pages/ShortCycle';
import ShortCyclePlatform from './pages/ShortCyclePlatform';

function RequireAuth({ children }: { children: JSX.Element }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/board"
        element={
          <RequireAuth>
            <Board />
          </RequireAuth>
        }
      />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="reconciliation" element={<Reconciliation />} />
        <Route path="product-profit" element={<ProductProfit />} />
        <Route path="short-cycle" element={<ShortCycle />} />
        <Route path="short-cycle/platform/:id" element={<ShortCyclePlatform />} />
        <Route path="platform/:id" element={<Platform />} />
        <Route path="upload" element={<Upload />} />
        <Route path="expense-rules" element={<ExpenseRules />} />
        <Route path="finance-categories" element={<FinanceCategories />} />
        <Route path="simulation" element={<Simulation />} />
        <Route path="salary" element={<Salary />} />
        <Route path="alert" element={<Alert />} />
        <Route path="report" element={<Report />} />
        <Route path="user" element={<User />} />
        <Route path="role" element={<Role />} />
        <Route path="platform-manage" element={<PlatformManage />} />
        <Route path="log" element={<Log />} />
        <Route path="setting" element={<Setting />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
