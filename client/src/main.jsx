import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import TakeNumber from './pages/TakeNumber.jsx';
import TicketPage from './pages/TicketPage.jsx';
import StaffLogin from './pages/staff/StaffLogin.jsx';
import Help from './pages/Help.jsx';
import QrPoster from './pages/QrPoster.jsx';
import StaffDashboard from './pages/staff/StaffDashboard.jsx';
import Display from './pages/Display.jsx';
import AdminPage from './pages/admin/AdminPage.jsx';
import { BrandHeader } from './components/Brand.jsx';

// Installable app + offline shell + push alerts (service worker in src/sw.js)
registerSW({ immediate: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TakeNumber />} />
        <Route path="/t/:code" element={<TicketPage />} />
        <Route path="/help" element={<Help />} />
        <Route path="/qr" element={<QrPoster />} />
        <Route path="/display" element={<Display />} />
        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/staff" element={<StaffDashboard />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

function NotFound() {
  return (
    <>
      <BrandHeader title="Page not found" />
      <main className="mx-auto max-w-md p-5"><Link to="/" className="text-brand-700 underline">Go to Take a number</Link></main>
    </>
  );
}
