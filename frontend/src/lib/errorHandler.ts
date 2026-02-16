/**
 * Centralized Error Handling Utilities
 * 
 * Provides consistent error handling patterns across the application.
 * Replaces inconsistent alert() calls and console.error patterns with
 * user-friendly toast notifications and standardized error messages.
 */

import { showToast } from './toast';
import toast from 'react-hot-toast';

/**
 * Extract user-friendly error message from various error types
 */
export function extractErrorMessage(error: unknown, fallback: string = 'An unexpected error occurred'): string {
  if (error instanceof Error) {
    return error.message || fallback;
  }
  
  if (typeof error === 'string') {
    return error;
  }
  
  if (error && typeof error === 'object') {
    // Handle API error responses
    const err = error as any;
    if (err.error) return err.error;
    if (err.message) return err.message;
    if (err.details) return err.details;
  }
  
  return fallback;
}

/**
 * Handle API response errors consistently
 * Extracts error message from response and shows toast notification
 */
export async function handleApiError(
  response: Response,
  fallbackMessage: string = 'Operation failed'
): Promise<never> {
  let errorMessage = fallbackMessage;
  
  try {
    const errorData = await response.json();
    errorMessage = extractErrorMessage(errorData, fallbackMessage);
  } catch {
    // If response is not JSON, use status text or fallback
    errorMessage = response.statusText || fallbackMessage;
  }
  
  showToast.error(errorMessage);
  throw new Error(errorMessage);
}

/**
 * Wrapper for fetch that automatically handles errors
 * Returns the response if successful, throws with user-friendly message if not
 */
export async function fetchWithErrorHandling(
  url: string,
  options: RequestInit = {},
  errorMessage: string = 'Request failed'
): Promise<Response> {
  try {
    const response = await fetch(url, options);
    
    if (!response.ok) {
      await handleApiError(response, errorMessage);
    }
    
    return response;
  } catch (error) {
    // Network errors or other fetch failures
    const message = extractErrorMessage(error, errorMessage);
    showToast.error(message);
    throw error;
  }
}

/**
 * Execute an async operation with standardized error handling
 * Shows loading toast, handles errors, and shows success/error messages
 */
export async function executeWithErrorHandling<T>(
  operation: () => Promise<T>,
  options: {
    loadingMessage?: string;
    successMessage?: string | ((data: T) => string);
    errorMessage?: string | ((error: unknown) => string);
    onSuccess?: (data: T) => void;
    onError?: (error: unknown) => void;
    showLoading?: boolean;
    showSuccess?: boolean;
  } = {}
): Promise<T | null> {
  const {
    loadingMessage,
    successMessage,
    errorMessage = 'Operation failed',
    onSuccess,
    onError,
    showLoading = false,
    showSuccess = true,
  } = options;

  let loadingToastId: string | undefined;

  try {
    if (showLoading && loadingMessage) {
      loadingToastId = showToast.loading(loadingMessage);
    }

    const result = await operation();

    if (loadingToastId) {
      toast.dismiss(loadingToastId);
    }

    if (showSuccess && successMessage) {
      const message = typeof successMessage === 'function' 
        ? successMessage(result) 
        : successMessage;
      showToast.success(message);
    }

    if (onSuccess) {
      onSuccess(result);
    }

    return result;
  } catch (error) {
    if (loadingToastId) {
      toast.dismiss(loadingToastId);
    }

    const message = typeof errorMessage === 'function'
      ? errorMessage(error)
      : extractErrorMessage(error, errorMessage);

    showToast.error(message);

    if (onError) {
      onError(error);
    }

    return null;
  }
}

/**
 * Validate required fields and show error if missing
 * Returns true if valid, false if invalid (and shows error)
 */
export function validateRequired(
  value: string | null | undefined,
  fieldName: string
): boolean {
  if (!value || !value.trim()) {
    showToast.error(`${fieldName} is required`);
    return false;
  }
  return true;
}

/**
 * Validate multiple required fields at once
 * Returns true if all valid, false if any invalid
 */
export function validateRequiredFields(
  fields: Array<{ value: string | null | undefined; name: string }>
): boolean {
  for (const field of fields) {
    if (!validateRequired(field.value, field.name)) {
      return false;
    }
  }
  return true;
}

// Re-export for convenience
export { showToast };
