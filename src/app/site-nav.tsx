"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";

const links = [
  ["Overview", "/"],
  ["Upload Reviews", "/upload"],
  ["AI Analysis", "/analysis"],
  ["Dashboard", "/dashboard"],
  ["Gap Finder", "/gaps"],
  ["AI Agents", "/agents"],
  ["Evidence Search", "/rag"],
  ["Manual Labels", "/labelling"],
  ["AI Accuracy", "/accuracy"],
  ["GEO Analyser", "/geo"],
  ["Marketing ROI", "/roi"],
  ["Alternative Data", "/scout"],
  ["Search Trends", "/trends"],
  ["Customer Personas", "/personas"],
];

export default function SiteNav() {
  const pathname=usePathname();
  return (
    <header className="border-b border-slate-200 bg-white text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3">
            <span className="rounded-lg bg-teal-600 px-3 py-2 font-bold text-white">
              GR
            </span>
            <span className="text-xl font-bold tracking-tight">
              GapRadar
            </span>
          </Link>
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">
            Synthetic data workspace
          </span>
        </div>
        <nav
          aria-label="Main navigation"
          className="mt-4 flex flex-wrap gap-2"
        >
          {links.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname===href?"page":undefined}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
