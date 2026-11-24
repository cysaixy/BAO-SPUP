import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import TakeNumber from './pages/TakeNumber.jsx';
import TicketPage from './pages/TicketPage.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TakeNumber />} />
        <Route path="/t/:code" element={<TicketPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
