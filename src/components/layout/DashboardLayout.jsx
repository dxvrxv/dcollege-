'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient } from '@/lib/shared/supabase';
import { NAVIGATION_ITEMS, isNavigationItemActive } from '@/lib/shared/constants';
import { getCurrentTheme, applyTheme } from '@/lib/shared/theme';
import { APP_CONFIG } from '@/lib/shared/app-config';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Button } from '@/components/ui/Button';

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
  const absensiOpen = attendancePreference === 'open';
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
    const absensiNav = NAVIGATION_ITEMS.find(item => item.id === 'absensi');
    const inAbsensiSection = absensiNav?.children.some(child => pathname === child.href || pathname.startsWith(child.href + '/'));
    const nextAbsensi = !!inAbsensiSection;
    setAttendancePreference(nextAbsensi ? 'open' : 'closed');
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

      <aside className="side">
        <Link className="brand" href="/">
          <span className="logo">D</span>
          <span>
            {APP_CONFIG.applicationName}<small>Admin</small>
          </span>
        </Link>
        <nav>
          {NAVIGATION_ITEMS.map(navigationItem => {
            if (!navigationItem.href)
              return (
                <a key={navigationItem.id} className="nav soon" aria-disabled="true">
                  <Icon name={navigationItem.icon} />
                  {navigationItem.label}
                  <em>Segera</em>
                </a>
              );
            const isActive = isNavigationItemActive(navigationItem, pathname);
            return (
              <div key={navigationItem.id} className="nav-group">
                {navigationItem.children ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className={'nav data-toggle' + (isActive ? ' on' : '')}
                    aria-expanded={navigationItem.id === 'absensi' ? absensiOpen : dataOpen}
                    onClick={() => {
                      if (navigationItem.id === 'absensi') {
                        setAttendancePreference(absensiOpen ? 'closed' : 'open');
                      } else {
                        setDataPreference(dataOpen ? 'closed' : 'open');
                      }
                    }}
                  >
                    <Icon name={navigationItem.icon} />
                    {navigationItem.label}
                    <Icon name="chev" size={16} />
                  </Button>
                ) : (
                  <Link className={'nav' + (isActive ? ' on' : '')} href={navigationItem.href} aria-current={isActive ? 'page' : undefined} onClick={() => setNavOpen(false)}>
                    <Icon name={navigationItem.icon} />
                    {navigationItem.label}
                  </Link>
                )}
                {navigationItem.children && (
                  <div className={'nav-sub' + ((navigationItem.id === 'absensi' ? absensiOpen : dataOpen) ? '' : ' collapsed')}>
                    {navigationItem.children.map(child => (
                      <Link
                        key={child.id}
                        className={'nav sub' + (pathname === child.href ? ' on' : '')}
                        href={child.href}
                        onClick={() => setNavOpen(false)}
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <Button type="button" variant="ghost" className="nav theme" title={themeLabel} aria-label={themeLabel} onClick={flip}>
          <Icon name={light ? 'moon' : 'sun'} />
          {light ? 'Mode gelap' : 'Mode terang'}
        </Button>
        <Button type="button" variant="ghost" className="nav" onClick={logout}>
          <Icon name="out" />
          Keluar
        </Button>
      </aside>
      <div className="scrim" onClick={() => setNavOpen(false)} />

      <main>{children}</main>
    </>
  );
}
