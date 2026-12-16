import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import Footer from '../components/Footer';

export default function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0c0911] text-slate-100">
      <Navbar />
      <div className="flex w-full flex-1">
        <Sidebar />
        <div className="owner-main-shell">
          <Outlet />
        </div>
      </div>
      <Footer />
    </div>
  );
}
