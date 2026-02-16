import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import * as serviceWorkerRegistration from './serviceWorkerRegistration';

// Global error handler to catch and suppress darkreader cssRules errors
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  // Patch stylesheet iteration to skip null sheets
  // This prevents darkreader from accessing null sheets
  const originalStyleSheets = document.styleSheets;
  let errorCount = 0;
  const MAX_ERRORS = 3;
  
  // Create a proxy for styleSheets that filters out null sheets
  const styleSheetsProxy = new Proxy(originalStyleSheets, {
    get: function(target, prop) {
      if (prop === 'length') {
        return Array.from(target).filter((sheet: any) => {
          try {
            // Check if sheet exists and has cssRules (which means it's valid)
            return sheet && sheet.cssRules !== null && sheet.cssRules !== undefined;
          } catch {
            return false;
          }
        }).length;
      }
      if (typeof prop === 'string' && !isNaN(Number(prop))) {
        const validSheets = Array.from(target).filter((sheet: any) => {
          try {
            return sheet && sheet.cssRules !== null && sheet.cssRules !== undefined;
          } catch {
            return false;
          }
        });
        return validSheets[Number(prop)];
      }
      if (prop === Symbol.iterator) {
        return function* () {
          for (let i = 0; i < target.length; i++) {
            try {
              const sheet = target[i];
              // Check if sheet exists and has cssRules (which means it's valid)
              if (sheet && sheet.cssRules !== null && sheet.cssRules !== undefined) {
                yield sheet;
              }
            } catch {
              // Skip invalid sheets
            }
          }
        };
      }
      return (target as any)[prop];
    }
  });
  
  // Try to replace document.styleSheets (may not work in all browsers)
  try {
    Object.defineProperty(document, 'styleSheets', {
      get: () => styleSheetsProxy,
      configurable: true
    });
  } catch {
    // If we can't replace it, just use error handling
  }
  
  const originalErrorHandler = window.onerror;
  window.onerror = function(message, source, lineno, colno, error) {
    // Suppress darkreader errors (cssRules, ReferenceError, etc.)
    const isDarkreaderError = 
      (typeof message === 'string' && 
       (message.includes('cssRules') || 
        message.includes('sheet is null') ||
        message.includes('is not defined') ||
        (source && typeof source === 'string' && source.includes('darkreader')))) ||
      (error && error instanceof ReferenceError && 
       (error.message.includes('is not defined') || 
        (source && typeof source === 'string' && source.includes('darkreader'))));
    
    if (isDarkreaderError) {
      errorCount++;
      console.warn('Darkreader error caught:', message, error?.message);
      if (errorCount >= MAX_ERRORS) {
        // Disable darkreader after too many errors
        console.warn('Darkreader disabled due to repeated errors - switching to CSS-only dark mode');
        // Disable by setting to light mode and storing a flag
        localStorage.setItem('darkMode', 'light');
        localStorage.setItem('darkreaderDisabled', 'true');
        // Reload the page to apply the change
        if (errorCount === MAX_ERRORS) {
          setTimeout(() => window.location.reload(), 100);
        }
      }
      return true; // Prevent default error handling
    }
    // Call original error handler for other errors
    if (originalErrorHandler) {
      return originalErrorHandler.call(this, message, source, lineno, colno, error);
    }
    return false;
  };
  
  // Also catch unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const isDarkreaderRejection = 
      (reason && typeof reason === 'object' && reason.message && 
       (reason.message.includes('cssRules') || 
        reason.message.includes('is not defined') ||
        reason.message.includes('darkreader'))) ||
      (reason instanceof ReferenceError);
    
    if (isDarkreaderRejection) {
      errorCount++;
      console.warn('Darkreader promise rejection caught:', reason?.message || reason);
      if (errorCount >= MAX_ERRORS) {
        console.warn('Darkreader disabled due to repeated promise rejections');
        localStorage.setItem('darkMode', 'light');
        localStorage.setItem('darkreaderDisabled', 'true');
        if (errorCount === MAX_ERRORS) {
          setTimeout(() => window.location.reload(), 100);
        }
      }
      event.preventDefault();
    }
  });
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register service worker in production
serviceWorkerRegistration.registerServiceWorker();
