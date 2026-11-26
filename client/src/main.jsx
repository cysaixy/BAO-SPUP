import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import TakeNumber from './pages/TakeNumber.jsx';
import TicketPage from './pages/TicketPage.jsx';
import StaffLogin from './pages/staff/StaffLogin.jsx';
import Help from './pages/Help.jsx';
import QrPoster from './pages/QrPoster.jsx';
import StaffDashboard from './pages/staff/StaffDashboard.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TakeNumber />} />
        <Route path="/t/:code" element={<TicketPage />} />
        <Route path="/help" element={<Help />} />
        <Route path="/qr" element={<QrPoster />} />
        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/staff" element={<StaffDashboard />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
