import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { TablePage } from './pages/TablePage';

const Landing = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-ink-950 px-6 text-center text-cream-100">
    <p className="eyebrow !text-gold-400">Table ordering</p>
    <h1 className="mt-3 font-serif text-4xl text-cream-50">Scan the QR code on your table</h1>
    <p className="mt-3 max-w-sm text-sm text-cream-100/70">Point your phone camera at the code on your table to browse the menu and order straight from your seat.</p>
  </div>
);

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route path="/table/:token" element={<TablePage />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </BrowserRouter>
  );
}
