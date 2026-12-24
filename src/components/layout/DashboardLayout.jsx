'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient } from '@/lib/shared/supabase';
import { NAVIGATION_ITEMS } from '@/lib/shared/constants';
import { getCurrentTheme, applyTheme } from '@/lib/shared/theme';
import { APP_CONFIG } from '@/lib/shared/app-config';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Button } from '@/components/ui/Button';
import { Sidebar } from '@/components/layout/Sidebar';

/* Shared sidebar, mobile top bar, and auth guard. Protected page content requires a session.
   Supabase row-level security remains responsible for protecting database access. */
export function DashboardLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [theme, setThemeState] = useState(APP_CONFIG.defaultTheme);
  const [dataPreference, setDataPreference] = useLocalStorage(APP_CONFIG.storage.dataNavigation, 'open');
  const [attendancePreference, setAttendancePreference] = useLocalStorage(APP_CONFIG.storage.attendanceNavigation, 'open');
  const dataOpen = dataPreference === 'open';
  const attendanceOpen = attendancePreference === 'open';
  const isMobile = useIsMobile();

  useEffect(() => {
    let alive = true;
    supabaseClient.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (!data.session) router.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
      else setReady(true);
    });
    const { data: sub } = supabaseClient.auth.onAuthStateChange(ev => {
      if (ev === 'SIGNED_OUT') router.replace('/login');
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => setThemeState(getCurrentTheme()), []);
  useEffect(() => {
    const dataNav = NAVIGATION_ITEMS.find(item => item.id === 'data');
    const inDataSection = dataNav?.children.some(child => pathname === child.href || pathname.startsWith(child.href + '/'));
    const next = !!inDataSection;
    setDataPreference(next ? 'open' : 'closed');
    const attendanceNav = NAVIGATION_ITEMS.find(item => item.id === 'attendance');
    const inAttendanceSection = attendanceNav?.children.some(child => pathname === child.href || pathname.startsWith(child.href + '/'));
    const nextAttendance = !!inAttendanceSection;
    setAttendancePreference(nextAttendance ? 'open' : 'closed');
  }, [pathname, setAttendancePreference, setDataPreference]);

  // Close the mobile menu after navigation; the nav-open body class controls its CSS.
  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    if (!isMobile) setNavOpen(false);
  }, [isMobile]);
  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
    return () => document.body.classList.remove('nav-open');
  }, [navOpen]);

  if (!ready) return null;

  const light = theme === 'light';
  const themeLabel = light ? 'Beralih ke mode gelap' : 'Beralih ke mode terang';
  const flip = () => setThemeState(applyTheme(light ? 'dark' : 'light'));
  const logout = async () => {
    await supabaseClient.auth.signOut();
    router.replace('/login');
  };

  return (
    <>
      <header className="topbar">
        <Button variant="ghost" size="icon" className="icon-btn" aria-label="Buka menu" onClick={() => setNavOpen(true)}>
          <Icon name="menu" size={20} />
        </Button>
        {APP_CONFIG.applicationShortName}
        <Button variant="ghost" size="icon" className="icon-btn" title={themeLabel} aria-label={themeLabel} onClick={flip}>
          <Icon name={light ? 'moon' : 'sun'} size={20} />
        </Button>
      </header>

      <Sidebar
        setNavOpen={setNavOpen}
        dataOpen={dataOpen}
        setDataOpen={nextOpen => setDataPreference(nextOpen ? 'open' : 'closed')}
        attendanceOpen={attendanceOpen}
        setAttendanceOpen={nextOpen => setAttendancePreference(nextOpen ? 'open' : 'closed')}
        theme={theme}
        onThemeToggle={flip}
        onLogout={logout}
      />

      <main>{children}</main>
    </>
  );
}
