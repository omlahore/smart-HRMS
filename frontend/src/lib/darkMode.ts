// Import darkreader lazily to avoid build issues
// We'll load it dynamically only when needed
let darkreader: any = null;
let darkreaderLoading = false;
let darkreaderLoadPromise: Promise<any> | null = null;

async function loadDarkreader() {
  if (darkreader) return darkreader;
  if (darkreaderLoading && darkreaderLoadPromise) return darkreaderLoadPromise;
  
  // Check if darkreader is disabled
  if (darkreaderDisabled) {
    return null;
  }
  
  darkreaderLoading = true;
  darkreaderLoadPromise = (async () => {
    try {
      // Use dynamic import to avoid webpack build issues
      const module = await import('darkreader');
      
      // Validate that the module has the expected methods
      if (!module || typeof module.enable !== 'function' || typeof module.disable !== 'function') {
        throw new Error('Darkreader module is invalid or corrupted');
      }
      
      darkreader = module;
      return module;
    } catch (err) {
      console.warn('Darkreader not available, using CSS fallback:', err);
      darkreaderDisabled = true;
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('darkreaderDisabled', 'true');
      }
      darkreader = null;
      return null;
    } finally {
      darkreaderLoading = false;
    }
  })();
  
  return darkreaderLoadPromise;
}
// Check if darkreader was disabled due to errors
let darkreaderDisabled = typeof localStorage !== 'undefined' && localStorage.getItem('darkreaderDisabled') === 'true';

export type DarkMode = 'light' | 'dark' | 'system';

const SETTINGS = { brightness: 100, contrast: 90, sepia: 0 };

// Note: Global error handler for darkreader errors is set up in index.tsx
// This ensures errors are caught before they reach the console

function runWhenDocumentReady(callback: () => void) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  if (document.readyState === 'complete') {
    callback();
    return;
  }

  const listener = () => {
    window.removeEventListener('load', listener);
    callback();
  };

  window.addEventListener('load', listener);
}

function ensureRootVarsStyle() {
  if (typeof document === 'undefined') return;
  const head = document.head;
  if (!head) return;

  const existing = head.querySelector<HTMLStyleElement>('.darkreader--root-vars');
  if (existing && existing.sheet) {
    return;
  }

  const style = document.createElement('style');
  style.classList.add('darkreader', 'darkreader--root-vars');
  style.textContent = ':root {}';

  if (existing) {
    head.replaceChild(style, existing);
  } else {
    head.appendChild(style);
  }
}

async function applyDarkMode(mode: DarkMode) {
  // If darkreader is disabled, use CSS-only dark mode
  if (darkreaderDisabled) {
    applyCSSDarkMode(mode);
    return;
  }

  try {
    // Ensure document is ready and stylesheets are accessible
    if (typeof document === 'undefined') {
      return;
    }

    // If document is still loading, wait for it
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => applyDarkMode(mode), { once: true });
      return;
    }

    // Load darkreader if not already loaded
    await loadDarkreader();

    // If darkreader failed to load, use CSS fallback
    if (!darkreader) {
      applyCSSDarkMode(mode);
      return;
    }

    ensureRootVarsStyle();

    // Use requestAnimationFrame to ensure DOM is fully ready
    requestAnimationFrame(() => {
      try {
        if (!darkreader) {
          applyCSSDarkMode(mode);
          return;
        }
        
        // Check if darkreader methods exist before calling them
        if (mode === 'dark') {
          if (typeof darkreader.enable === 'function') {
            darkreader.enable(SETTINGS);
          } else {
            throw new Error('darkreader.enable is not a function');
          }
        } else if (mode === 'light') {
          if (typeof darkreader.disable === 'function') {
            darkreader.disable();
          } else {
            throw new Error('darkreader.disable is not a function');
          }
        } else {
          if (typeof darkreader.auto === 'function') {
            darkreader.auto(SETTINGS);
          } else {
            throw new Error('darkreader.auto is not a function');
          }
        }
      } catch (err) {
        console.warn('Darkreader error, falling back to CSS dark mode:', err);
        // Disable darkreader and use CSS-only
        darkreaderDisabled = true;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('darkreaderDisabled', 'true');
        }
        darkreader = null;
        applyCSSDarkMode(mode);
      }
    });
  } catch (err) {
    console.warn('Error in applyDarkMode, using CSS fallback:', err);
    darkreaderDisabled = true;
    applyCSSDarkMode(mode);
  }
}

// CSS-only dark mode fallback
function applyCSSDarkMode(mode: DarkMode) {
  if (typeof document === 'undefined') return;
  
  const root = document.documentElement;
  const isSystemDark = mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = mode === 'dark' || isSystemDark;
  
  if (shouldBeDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function setDarkMode(mode: DarkMode) {
  if (typeof window === 'undefined') return;

  runWhenDocumentReady(() => applyDarkMode(mode));
  localStorage.setItem('darkMode', mode);
}

export function initDarkMode(): DarkMode {
  const saved = (localStorage.getItem('darkMode') as DarkMode) || 'system';
  setDarkMode(saved);
  return saved;
}

export function isDark() {
  if (darkreaderDisabled || !darkreader) {
    // Check CSS class for CSS-only dark mode
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  }
  try {
    if (darkreader && typeof darkreader.isEnabled === 'function') {
    return darkreader.isEnabled();
    }
  } catch {
    // Fallback to CSS class check
  }
    // Fallback to CSS class check
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
}
