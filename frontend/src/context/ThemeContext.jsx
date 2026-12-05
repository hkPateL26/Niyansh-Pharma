import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  // Initialize theme from LocalStorage: strictly 'light' or 'dark'
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('niyansh_theme') || localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
      // Normalize any legacy 'bw' or unknown values to dark/light
      if (saved === 'bw') return 'dark';
      if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    } catch {
      return 'light';
    }
  });

  // Apply theme attribute & class synchronously + persistently
  const applyThemeDom = (targetTheme) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', targetTheme);
    if (document.body) {
      document.body.setAttribute('data-theme', targetTheme);
    }

    if (targetTheme === 'dark') {
      root.classList.add('dark', 'dark-theme');
      root.classList.remove('theme-bw');
      if (document.body) {
        document.body.classList.add('dark', 'dark-theme');
        document.body.classList.remove('theme-bw');
      }
    } else {
      root.classList.remove('dark', 'dark-theme', 'theme-bw');
      if (document.body) {
        document.body.classList.remove('dark', 'dark-theme', 'theme-bw');
      }
    }

    try {
      const metaThemeColors = document.querySelectorAll('meta[name="theme-color"]');
      metaThemeColors.forEach((el) => {
        el.setAttribute('content', targetTheme === 'dark' ? '#07111e' : '#ffffff');
      });
    } catch {
      // ignore
    }
  };

  // Apply theme to document root and save to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('niyansh_theme', theme);
      localStorage.setItem('theme', theme);
    } catch (e) {
      console.error('Error saving theme to localStorage:', e);
    }

    applyThemeDom(theme);
  }, [theme]);

  // Listen to system theme changes if user hasn't explicitly set a preference
  useEffect(() => {
    try {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemThemeChange = (e) => {
        const saved = localStorage.getItem('niyansh_theme') || localStorage.getItem('theme');
        if (!saved) {
          setTheme(e.matches ? 'dark' : 'light');
        }
      };

      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleSystemThemeChange);
        return () => mediaQuery.removeEventListener('change', handleSystemThemeChange);
      }
    } catch {
      // Ignore unsupported browsers
    }
  }, []);

  // Instant 1-Click Toggle between Light and Dark mode (zero transition lag)
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    applyThemeDom(nextTheme);
    setTheme(nextTheme);
  };

  const isDark = theme === 'dark';

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, cycleTheme: toggleTheme, toggleBW: toggleTheme, isDark, isBW: false }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: 'light',
      setTheme: () => {},
      toggleTheme: () => {},
      cycleTheme: () => {},
      toggleBW: () => {},
      isDark: false,
      isBW: false,
    };
  }
  return context;
}
