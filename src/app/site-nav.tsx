"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  navigationGroups,
  moduleHref,
  canonicalPath,
  type Mode
} from "@/lib/demo/navigation";

export default function SiteNav({
  production = false
}: {
  production?: boolean
}) {
  const pathname = usePathname();

  const mode: Mode = production
    ? "public"
    : pathname === "/demo" || pathname.startsWith("/demo/")
      ? "preview"
      : "local";

  const home = moduleHref("/", mode);
  const sections = navigationGroups(mode);

  function navLink(label: string, href: string) {
    const current = canonicalPath(pathname) === canonicalPath(href);

    return (
      <Link
        key={href}
        href={href}
        aria-current={current ? "page" : undefined}
        className="rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-teal-50 hover:text-teal-700"
      >
        {label}
      </Link>
    );
  }

  return (
    <header className="border-b border-slate-200 bg-white text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-4">

        <Link href={home} className="flex items-center gap-3">
          <span className="rounded-lg bg-teal-600 px-3 py-2 font-bold text-white">
            GR
          </span>
          <span className="text-xl font-bold tracking-tight">
            GapRadar
          </span>
        </Link>

        <p className="mt-3 text-xs opacity-80">
          {mode === "local"
            ? "Local research workspace"
            : "Public portfolio demonstration"}
        </p>

        <nav
          aria-label="Main navigation"
          className="mt-5 flex flex-col gap-4"
        >
          {navLink("Overview", home)}

          {sections.map(group => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest opacity-60">
                {group.title}
              </p>

              <div className="flex flex-wrap gap-1 xl:flex-col">
                {group.modules.map(m => navLink(m.label,m.href))}
              </div>
            </div>
          ))}

          {!production && (
            <Link
              href={mode === "preview" ? "/" : "/demo"}
              className="rounded-lg border border-teal-500 px-3 py-2 text-sm font-semibold text-teal-600 xl:text-teal-300"
            >
              {mode === "preview"
                ? "Return to local workspace"
                : "Preview public demo"}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
