// Client-side API fetch client

const isServer = typeof window === 'undefined';

export function getToken(): string | null {
  if (isServer) return null;
  return localStorage.getItem('aura_token');
}

export function setToken(token: string) {
  if (isServer) return;
  localStorage.setItem('aura_token', token);
}

export function removeToken() {
  if (isServer) return;
  localStorage.removeItem('aura_token');
  localStorage.removeItem('aura_user');
}

export function getStoredUser() {
  if (isServer) return null;
  const userJson = localStorage.getItem('aura_user');
  if (!userJson) return null;
  try {
    return JSON.parse(userJson);
  } catch {
    return null;
  }
}

export function setStoredUser(user: { id: string; email: string; ageVerified: boolean }) {
  if (isServer) return;
  localStorage.setItem('aura_user', JSON.stringify(user));
}

export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const token = getToken();
  
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    // Session expired or unauthorized, clean storage
    removeToken();
    if (!isServer && window.location.pathname !== '/' && !window.location.pathname.startsWith('/auth')) {
      window.location.href = '/';
    }
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `HTTP error! status: ${response.status}`);
  }

  return data;
}
