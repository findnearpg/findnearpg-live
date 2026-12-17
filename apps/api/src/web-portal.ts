import type { FastifyRequest } from 'fastify';
import type { UserRole } from '@findnearpg/shared';
import { webPortals } from '@findnearpg/shared/src/web-portals.mjs';
import { config } from './config.js';
import { forbidden } from './errors.js';

const sites = webPortals(config.appEnv === 'local', Number(process.env.PORT ?? 3000), process.env.WEB_DOMAIN);

export function portalOrigin(request: FastifyRequest) {
  if (request.nativeApp) return [...sites.values()].find(site => site.role === request.portal)?.origin;
  return sites.get(request.headers.host?.toLowerCase() ?? '')?.origin;
}

declare module 'fastify' {
  interface FastifyRequest {
    portal: UserRole | null;
    nativeApp: boolean;
  }
}

// Match the actual Host forwarded by the ingress. Never trust a client-supplied role
// or X-Forwarded-Host. A native app identifier can only narrow the allowed
// role. Authentication and API permissions still use the database identity.
export function identifyPortal(request: FastifyRequest) {
  const { host, origin, authorization } = request.headers;
  const site = sites.get(host?.toLowerCase() ?? '');
  const client = request.headers['x-findnearpg-client'];
  const web = client === 'web';
  if (!site) {
    // Allow opening the public health URL directly in a browser. Other
    // browser requests must still come through a recognized portal.
    if (request.method === 'GET' && (request.url === '/' || request.url === '/api/health')
      && request.headers['sec-fetch-mode'] === 'navigate'
      && (request.headers['sec-fetch-site'] === 'none' || request.headers['sec-fetch-dest'] === 'document')
      && !client && !origin && !authorization && !request.headers.cookie) return;
    if (web || origin || request.headers['sec-fetch-site']) throw forbidden('Unknown web origin');
    if (client === 'app-owner' || client === 'app-tenant') {
      request.nativeApp = true;
      request.portal = client === 'app-owner' ? 'owner' : 'tenant';
    } else if (client !== undefined) throw forbidden('Unknown application');
    return;
  }
  if (client !== undefined && !web) throw forbidden('Use the mobile API for this application');
  if (authorization || (origin && origin !== site.origin)) throw forbidden('Wrong web origin');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && (!web || origin !== site.origin)) {
    throw forbidden('Use the sign-in page on this site');
  }
  request.portal = site.role;
}

export function cookieName(role: UserRole) {
  return (config.appEnv === 'local' ? '' : '__Host-') + 'fnpg_' + role;
}

// Scope the stored hash too. Moving the raw value between cookies or into a
// native Authorization header must not turn it into a valid session.
export function sessionKey(token: string, portal: UserRole | null, nativeApp = false) {
  return portal ? (nativeApp ? 'app:' : 'web:') + portal + ':' + token : token;
}
