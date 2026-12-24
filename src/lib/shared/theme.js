import { APP_CONFIG } from './app-config';

export const THEME_STORAGE_KEY = APP_CONFIG.storage.theme;

/* Runs in the document head before the first paint to prevent a flash of the wrong theme. */
export const THEME_INIT_SCRIPT = `(function(){var theme='${APP_CONFIG.defaultTheme}';try{var savedTheme=localStorage.getItem('${THEME_STORAGE_KEY}');if(savedTheme==='light'||savedTheme==='dark')theme=savedTheme}catch(error){}document.documentElement.dataset.theme=theme;var themeColorMeta=document.querySelector('meta[name="theme-color"]');if(themeColorMeta)themeColorMeta.setAttribute('content',theme==='light'?'${APP_CONFIG.themeColor.light}':'${APP_CONFIG.themeColor.dark}')})();`;

export const getCurrentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function applyTheme(theme) {
  const normalizedTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = normalizedTheme;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', APP_CONFIG.themeColor[normalizedTheme]);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalizedTheme);
  } catch {
    /* Keep the theme active for this tab if storage is unavailable. */
  }
  return normalizedTheme;
}
