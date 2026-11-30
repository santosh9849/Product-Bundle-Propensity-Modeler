import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, TrendingUp, Warehouse, ShieldCheck, ArrowRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../hooks/useAuth';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: Sparkles,
      title: 'Apriori Bundle Discovery',
      desc: 'Uncover high-lift product pairs and cross-selling opportunities directly from your transaction logs.',
    },
    {
      icon: TrendingUp,
      title: 'Revenue & Seasonal Intelligence',
      desc: 'Track top revenue drivers, monthly demand spikes, and seasonal shifts across multi-currency datasets.',
    },
    {
      icon: Warehouse,
      title: 'Smart Inventory & Reorder Alerts',
      desc: 'Monitor warehouse stock levels and automatically pinpoint SKUs below reorder thresholds.',
    },
    {
      icon: ShieldCheck,
      title: 'Private Multi-Tenant Workspace',
      desc: 'Every business dataset, column mapping, and ML run is isolated strictly to your authenticated account.',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
            Data-Driven Retail &amp; Market Basket Platform
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Turn Raw Sales Data into{' '}
            <span className="text-indigo-600">High-Converting Bundles</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-slate-600 sm:text-lg">
            Upload any CSV or Excel sales, transaction, or inventory dataset. Map your columns in
            seconds and run Apriori association modeling, seasonal forecasting, and stock health checks.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
              >
                Go to Your Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
                >
                  Create Free Business Account <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}