import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LiveProvider } from './context/LiveContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { Protected } from './components/Protected';
import { Home } from './pages/Home';
import { Browse } from './pages/Browse';
import { Login, Register } from './pages/AuthPages';
import { HowItWorks } from './pages/HowItWorks';
import { ReportItem } from './pages/ReportItem';
import { ItemDetail } from './pages/ItemDetail';
import { Dashboard } from './pages/Dashboard';
import { Notifications } from './pages/Notifications';
import { Profile } from './pages/Profile';
import { Admin } from './pages/Admin';
import { NotFound } from './pages/NotFound';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <LiveProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="browse" element={<Browse />} />
                <Route path="how-it-works" element={<HowItWorks />} />
                <Route path="items/:id" element={<ItemDetail />} />
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route path="report/:kind" element={<Protected><ReportItem /></Protected>} />
                <Route path="report/:kind/:id" element={<Protected><ReportItem /></Protected>} />
                <Route path="dashboard" element={<Protected><Dashboard /></Protected>} />
                <Route path="notifications" element={<Protected><Notifications /></Protected>} />
                <Route path="profile" element={<Protected><Profile /></Protected>} />
                <Route path="admin" element={<Protected admin><Admin /></Protected>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </LiveProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
