'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_CONFIG } from '@/lib/shared/app-config';
import { NAVIGATION_ITEMS, isNavigationItemActive } from '@/lib/shared/constants';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export function Sidebar({
  setNavOpen,
  dataOpen,
  setDataOpen,
  attendanceOpen,
  setAttendanceOpen,
  theme,
  onThemeToggle,
  onLogout,
}) {
  const pathname = usePathname();
  const light = theme === 'light';
  const themeLabel = light ? 'Beralih ke mode gelap' : 'Beralih ke mode terang';

  return (
    <>
      <aside className="side">
        <Link className="brand" href="/">
          <span className="logo">D</span>
          <span>
            {APP_CONFIG.applicationName}<small>Admin</small>
          </span>
        </Link>
        <nav>
          {NAVIGATION_ITEMS.map(navigationItem => {
            if (!navigationItem.href) {
              return (
                <a key={navigationItem.id} className="nav soon" aria-disabled="true">
                  <Icon name={navigationItem.icon} />
                  {navigationItem.label}
                  <em>Segera</em>
                </a>
              );
            }

            const isActive = isNavigationItemActive(navigationItem, pathname);
            const isOpen = navigationItem.id === 'attendance' ? attendanceOpen : dataOpen;
            const toggleOpen = navigationItem.id === 'attendance'
              ? () => setAttendanceOpen(!attendanceOpen)
              : () => setDataOpen(!dataOpen);

            return (
              <div key={navigationItem.id} className="nav-group">
                {navigationItem.children ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className={'nav data-toggle' + (isActive ? ' on' : '')}
                    aria-expanded={isOpen}
                    onClick={toggleOpen}
                  >
                    <Icon name={navigationItem.icon} />
                    {navigationItem.label}
                    <Icon name="chev" size={16} />
                  </Button>
                ) : (
                  <Link
                    className={'nav' + (isActive ? ' on' : '')}
                    href={navigationItem.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setNavOpen(false)}
                  >
                    <Icon name={navigationItem.icon} />
                    {navigationItem.label}
                  </Link>
                )}
                {navigationItem.children && (
                  <div className={'nav-sub' + (isOpen ? '' : ' collapsed')}>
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
        <Button type="button" variant="ghost" className="nav theme" title={themeLabel} aria-label={themeLabel} onClick={onThemeToggle}>
          <Icon name={light ? 'moon' : 'sun'} />
          {light ? 'Mode gelap' : 'Mode terang'}
        </Button>
        <Button type="button" variant="ghost" className="nav" onClick={onLogout}>
          <Icon name="out" />
          Keluar
        </Button>
      </aside>
      <div className="scrim" onClick={() => setNavOpen(false)} />
    </>
  );
}
