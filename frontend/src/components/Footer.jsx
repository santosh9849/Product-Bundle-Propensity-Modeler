import React from 'react';

export default function Footer() {
  return (
    <footer className="border-t border-purple-400/15 bg-[#09060d] py-4 text-center text-xs text-purple-300/50">
      Product Bundle Propensity Modeler &copy; {new Date().getFullYear()} ? Multi-Tenant Retail &amp; Market Basket Analytics
    </footer>
  );
}
