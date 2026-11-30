import React from 'react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
      Product Bundle Propensity Modeler &copy; {new Date().getFullYear()} — Multi-Tenant Retail &amp; Market Basket Analytics
    </footer>
  );
}