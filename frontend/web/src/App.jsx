import { BrowserRouter, Route, Routes } from 'react-router';
import { AuthProvider, RequireStaff } from './lib/auth';
import StaffLayout from './components/StaffLayout';
import Landing from './pages/guest/Landing';
import TableMenu from './pages/guest/TableMenu';
import OrderStatus from './pages/guest/OrderStatus';
import PreOrder from './pages/guest/PreOrder';
import Login from './pages/staff/Login';
import Orders from './pages/staff/Orders';
import Report from './pages/staff/Report';
import MenuEditor from './pages/staff/MenuEditor';
import QrCodes from './pages/staff/QrCodes';
import Bookings from './pages/staff/Bookings';
import Users from './pages/staff/Users';
import KitchenBoard from './pages/kitchen/KitchenBoard';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Guests */}
          <Route path="/" element={<Landing />} />
          <Route path="/t/:token" element={<TableMenu />} />
          <Route path="/order/:id" element={<OrderStatus />} />
          <Route path="/pre-order" element={<PreOrder />} />

          {/* Staff */}
          <Route path="/staff/login" element={<Login />} />
          <Route element={<RequireStaff><StaffLayout /></RequireStaff>}>
            <Route path="/kitchen" element={<RequireStaff roles={['KITCHEN', 'MANAGER']}><KitchenBoard /></RequireStaff>} />
            <Route path="/staff" element={<RequireStaff roles={['WAITER', 'CASHIER', 'MANAGER']}><Orders /></RequireStaff>} />
            <Route path="/staff/report" element={<RequireStaff roles={['CASHIER', 'MANAGER']}><Report /></RequireStaff>} />
            <Route path="/staff/menu" element={<RequireStaff roles={['MANAGER', 'KITCHEN']}><MenuEditor /></RequireStaff>} />
            <Route path="/staff/qr" element={<RequireStaff roles={['MANAGER']}><QrCodes /></RequireStaff>} />
            <Route path="/staff/bookings" element={<RequireStaff roles={['CASHIER', 'MANAGER']}><Bookings /></RequireStaff>} />
            <Route path="/staff/users" element={<RequireStaff roles={['MANAGER']}><Users /></RequireStaff>} />
          </Route>
          <Route path="*" element={<Landing />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
