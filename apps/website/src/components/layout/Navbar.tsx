'use client';

import { ArrowUpRight, Menu, X, Zap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    { href: '/docs', label: 'Docs', isPrimary: true },
    { href: '#architecture', label: 'Simulator' },
    { href: '#console', label: 'Console' },
    { href: '#studio', label: 'API Studio' },
    { href: '#why-convey', label: 'Why Convey' },
    { href: '#benchmarks', label: 'Benchmarks' },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 group cursor-pointer shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center shadow-sm group-hover:bg-blue-600 transition-colors">
            <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-base tracking-tight text-zinc-950">CONVEY</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200">
              pre-release
            </span>
          </div>
        </Link>

        {/* Center Nav Links (Desktop) */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-zinc-600">
          {navLinks.map((link) => {
            if (link.href.startsWith('/')) {
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={
                    link.isPrimary
                      ? 'text-zinc-950 font-semibold hover:text-blue-600 transition-colors'
                      : 'hover:text-zinc-950 transition-colors'
                  }
                >
                  {link.label}
                </Link>
              );
            }
            return (
              <a key={link.href} href={link.href} className="hover:text-zinc-950 transition-colors">
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Right CTA Actions */}
        <div className="flex items-center gap-2.5">
          <a
            href="https://github.com/hamidrezakks/convey"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub Repository"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 hover:border-zinc-300 text-zinc-600 hover:text-zinc-950 transition-colors text-xs font-medium"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span className="hidden md:inline">GitHub</span>
          </a>

          <Link
            href="/docs/quickstart"
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white font-semibold text-xs shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <span>Get Started</span>
          </Link>

          {/* Mobile Hamburger Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            className="lg:hidden p-2 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:text-zinc-950 hover:border-zinc-300 transition-colors cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu Overlay */}
      {mobileMenuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile"
          className="lg:hidden absolute inset-x-0 top-full max-h-[calc(100dvh-4rem-1px)] z-50 bg-white border-b border-zinc-200 p-4 overflow-y-auto overscroll-contain space-y-4 shadow-xl"
        >
          <div className="grid grid-cols-2 gap-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 px-3 pb-1 col-span-2">
              Navigation
            </div>
            {navLinks.map((link) => {
              if (link.href.startsWith('/')) {
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-zinc-950 text-white font-medium text-sm"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
                  </Link>
                );
              }
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center px-3 py-2.5 rounded-xl text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 transition-colors text-sm font-medium"
                >
                  {link.label}
                </a>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-zinc-200">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 px-3 pb-1">
              Docs &amp; Repository
            </div>
            <Link
              href="/docs/examples"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 text-sm font-medium"
            >
              <span>4-Language Examples</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
            </Link>
            <Link
              href="/docs/api-reference"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 text-sm font-medium"
            >
              <span>REST API Reference</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
            </Link>
            <a
              href="https://github.com/hamidrezakks/convey"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 text-sm font-medium"
            >
              <span>GitHub Repository</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
            </a>
          </div>

          <div className="pt-1">
            <Link
              href="/docs/quickstart"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-zinc-950 text-white font-semibold text-sm"
            >
              <span>Open Quickstart Guide</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
