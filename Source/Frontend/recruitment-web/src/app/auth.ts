import { UserManager, type User } from 'oidc-client-ts';

const region = import.meta.env.VITE_COGNITO_REGION;
const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID;
const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
const authority = import.meta.env.VITE_COGNITO_AUTHORITY || import.meta.env.VITE_COGNITO_DOMAIN || (region && userPoolId ? `https://cognito-idp.${region}.amazonaws.com/${userPoolId}` : '');
const redirectUri = import.meta.env.VITE_COGNITO_REDIRECT_URI || `${window.location.origin}/auth/callback`;
const logoutUri = import.meta.env.VITE_COGNITO_LOGOUT_URI || `${window.location.origin}/auth/logout`;
const hostedDomain = import.meta.env.VITE_COGNITO_DOMAIN;
const scope = import.meta.env.VITE_COGNITO_SCOPE || 'openid';
let callbackPromise: Promise<User> | null = null;

export const oidcConfigured = Boolean(authority && clientId);

const userManager = oidcConfigured ? new UserManager({
  authority,
  client_id: clientId ?? '',
  redirect_uri: redirectUri,
  post_logout_redirect_uri: logoutUri,
  response_type: 'code',
  scope,
  automaticSilentRenew: true,
}) : null;

export async function beginLogin(): Promise<void> {
  if (!userManager) throw new Error('Cognito login is not configured. Set the VITE_COGNITO_* values in Application/.env.');
  localStorage.removeItem('loggedOut');
  await userManager.signinRedirect();
}

export async function restoreLogin(): Promise<User | null> {
  if (!userManager) return null;
  if (window.location.pathname === '/auth/logout') {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('selectedLoginRole');
    await userManager.removeUser();
    window.history.replaceState({}, document.title, '/');
    return null;
  }
  if (window.location.pathname === '/auth/callback') {
    callbackPromise ??= userManager.signinRedirectCallback();
    try {
      return await callbackPromise;
    } finally {
      window.history.replaceState({}, document.title, '/');
    }
  }
  return userManager.getUser();
}

export async function signOut(): Promise<void> {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('selectedLoginRole');
  localStorage.setItem('loggedOut', 'true');
  if (!userManager) return;
  await userManager.removeUser();
  if (!hostedDomain || !clientId) return;
  const cognitoDomain = new URL(hostedDomain);
  cognitoDomain.pathname = '/logout';
  cognitoDomain.search = '';
  const logoutUrl = cognitoDomain;
  logoutUrl.searchParams.set('client_id', clientId);
  logoutUrl.searchParams.set('logout_uri', logoutUri);
  window.location.replace(logoutUrl.toString());
}
