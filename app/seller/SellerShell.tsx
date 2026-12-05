'use client';

import { useState, useEffect, createContext, useContext } from 'react';
import Sidebar             from './components/Sidebar';
import Topbar              from './components/Topbar';
import AuthGuard           from './components/AuthGuard';
import { SubscriptionProvider } from '@/app/hooks/useSubscription';
import GlobalSellerStyles  from '@/app/components/seller/GlobalSellerStyles';
import { NavigationLoaderHost, RouteLoading } from '@/components/brand/NavigationLoader';

// The seller dashboard is light only. Pages still read `dark` from this context; it is
// constant, so a theme saved earlier (localStorage 'ct_seller_theme') or the OS setting
// has no effect.
const LIGHT_THEME: { dark: boolean } = { dark: false };

export const ThemeContext = createContext(LIGHT_THEME);

export function useTheme() { return useContext(ThemeContext); }

// Page background behind the shell, and native controls / browser auto-dark kept light.
// Rendered by the shell itself, so it is in the server HTML and gone outside /seller.
const LIGHT_ONLY_CSS = ':root{color-scheme:only light}body{background:#f0f2f5}';

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  const [collapsed,  setCollapsed]  = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted,    setMounted]    = useState(false);

  useEffect(() => { setMounted(true); }, []);

  // Lock page scroll while the mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  // the dashboard renders on the client only: hold the global overlay rather than show a blank page
  if (!mounted) return <><style>{LIGHT_ONLY_CSS}</style><RouteLoading /></>;

  return (
    <ThemeContext.Provider value={LIGHT_THEME}>
      <style>{LIGHT_ONLY_CSS}</style>
      <GlobalSellerStyles />

      <SubscriptionProvider>
        <AuthGuard>
          <div
            className="min-h-screen w-full max-w-full flex font-sans transition-colors duration-300"
            style={{ background: '#f0f2f5' }}
          >
            <Sidebar
              collapsed={collapsed}
              onCollapse={setCollapsed}
              mobileOpen={mobileOpen}
              onMobileClose={() => setMobileOpen(false)}
            />

            {/* margin-left only applies on desktop (lg+); on mobile the sidebar is a drawer */}
            <div
              className="seller-main flex-1 flex flex-col min-h-screen min-w-0"
              style={{ '--sb-w': `${collapsed ? 64 : 242}px` } as React.CSSProperties}
            >
              <Topbar onMobileMenuOpen={() => setMobileOpen(true)} />
              <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-6 overflow-x-hidden">
                {children}
              </main>
              {/* navigation loader over the content area: sidebar and topbar stay visible */}
              <NavigationLoaderHost area theme="light" />
            </div>
          </div>
        </AuthGuard>
      </SubscriptionProvider>

      <style>{`
        .seller-main { margin-inline-start: 0; transition: margin-inline-start 0.28s ease; --ctl-area-top: 64px; }
        @media (min-width: 1024px) {
          .seller-main { margin-inline-start: var(--sb-w); --ctl-area-start: var(--sb-w); }
        }
      `}</style>
    </ThemeContext.Provider>
  );
}