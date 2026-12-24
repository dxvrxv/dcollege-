import { APP_CONFIG } from './app-config';

export const THEME_KEY = APP_CONFIG.storage.theme;

/* Dipasang inline di <head> (app/layout.jsx) agar tema tersimpan terpasang SEBELUM paint pertama,
   sehingga tidak ada kedipan gelap→terang saat reload. */
export const THEME_INIT_SCRIPT = `(function(){var t='${APP_CONFIG.defaultTheme}';try{var s=localStorage.getItem('${THEME_KEY}');if(s==='light'||s==='dark')t=s}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'${APP_CONFIG.themeColor.light}':'${APP_CONFIG.themeColor.dark}')})();`;

export const getTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function setTheme(t) {
  const theme = t === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', APP_CONFIG.themeColor[theme]);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* mode privat: tetap berlaku untuk tab ini */
  }
  return theme;
}
