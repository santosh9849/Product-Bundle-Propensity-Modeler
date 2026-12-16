import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'indigo' }) {
  const accentStyles = {
    indigo: 'bg-purple-500/15 text-purple-300 border border-purple-400/25',
    emerald: 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25',
    amber: 'bg-amber-500/15 text-amber-300 border border-amber-400/25',
    rose: 'bg-rose-500/15 text-rose-300 border border-rose-400/25',
    sky: 'bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/25',
  };

  return (
    <div className="rounded-2xl border border-purple-400/15 bg-gradient-to-b from-[#1a1229]/95 to-[#120c1b]/98 p-5 shadow-lg shadow-black/30 transition hover:-translate-y-0.5 hover:border-purple-400/40">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-[#b8aecb]">{title}</p>
        {Icon && (
          <div className={`rounded-xl p-2.5 ${accentStyles[accent] || accentStyles.indigo}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-purple-50">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-[#958aa9]">{subtitle}</p>}
    </div>
  );
}
