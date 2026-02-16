/**
 * Centralized API configuration
 * 
 * This file provides a single source of truth for API endpoints.
 * All components should import API_URL from here instead of defining it locally.
 */

/**
 * Get the base API URL from environment variables or fallback to default
 * Removes trailing slashes to ensure consistent URL formatting
 */
export const API_URL = (
  process.env.REACT_APP_API_URL || 'https://mojito-people.onrender.com/api/'
).replace(/\/+$/, '');

/**
 * Helper function to build full API endpoint URLs
 * @param endpoint - The API endpoint path (e.g., '/leave', 'people')
 * @returns Full URL with proper formatting
 * 
 * @example
 * ```typescript
 * const url = buildApiUrl('/leave');
 * // Returns: 'https://mojito-people.onrender.com/api/leave'
 * ```
 */
export function buildApiUrl(endpoint: string): string {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  return `${API_URL}/${cleanEndpoint}`;
}

/**
 * Helper function to create fetch options with authentication
 * @param token - Authentication token
 * @param options - Additional fetch options
 * @returns Fetch options with Authorization header
 * 
 * @example
 * ```typescript
 * const options = createAuthHeaders(token, { method: 'POST' });
 * fetch(buildApiUrl('/leave'), options);
 * ```
 */
export function createAuthHeaders(
  token: string,
  options: RequestInit = {}
): RequestInit {
  return {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  };
}

/**
 * Helper function for authenticated API requests
 * @param endpoint - API endpoint path
 * @param token - Authentication token
 * @param options - Fetch options
 * @returns Promise with parsed JSON response
 * 
 * @example
 * ```typescript
 * const data = await apiRequest('/leave', token);
 * ```
 */
export async function apiRequest<T = any>(
  endpoint: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const url = buildApiUrl(endpoint);
  const response = await fetch(url, createAuthHeaders(token, options));
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `API request failed: ${response.status}`);
  }
  
  return response.json();
}
