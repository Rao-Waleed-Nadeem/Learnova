import type { PortalMode } from '../services/routerService';

export type UserRoleType = 'student' | 'teacher' | 'administrator';

export const AUTH_ONLY_PAGES = new Set(['sign_in', 'register', 'login']);

export function isAuthOnlyPage(page: string): boolean {
  return AUTH_ONLY_PAGES.has(page.toLowerCase().trim());
}

export function getDefaultRouteForRole(role: UserRoleType): {
  portal: PortalMode;
  page: string;
} {
  if (role === 'teacher') {
    return { portal: 'teacher', page: 'overview' };
  }
  if (role === 'administrator') {
    return { portal: 'admin', page: 'dashboard' };
  }
  return { portal: 'student', page: 'dashboard' };
}

export function isRoleAuthorizedForPortal(role: UserRoleType, portal: PortalMode): boolean {
  if (portal === 'public') return true;
  if (role === 'administrator') {
    return portal === 'admin' || portal === 'teacher';
  }
  if (role === 'teacher') {
    return portal === 'teacher';
  }
  return portal === 'student';
}

export interface AuthorizedRouteResolution {
  portal: PortalMode;
  page: string;
  redirected: boolean;
  reason?: 'already_authenticated' | 'unauthorized_portal' | 'unauthenticated';
}

/**
 * Single source of truth for route access control across guest and authenticated sessions.
 * Prevents authenticated users from accessing login/registration pages or unauthorized portals.
 */
export function resolveAuthorizedRoute(
  requestedPortal: PortalMode,
  requestedPage: string,
  user: { role: UserRoleType } | null
): AuthorizedRouteResolution {
  const normalizedPage = requestedPage.toLowerCase().trim();

  if (!user) {
    if (requestedPortal === 'public') {
      return {
        portal: 'public',
        page: normalizedPage || 'landing',
        redirected: false,
      };
    }

    if (isAuthOnlyPage(normalizedPage)) {
      return {
        portal: 'student',
        page: normalizedPage === 'register' ? 'register' : 'sign_in',
        redirected: normalizedPage === 'login' || requestedPortal !== 'student',
      };
    }

    return {
      portal: 'student',
      page: 'sign_in',
      redirected: true,
      reason: 'unauthenticated',
    };
  }

  if (isAuthOnlyPage(normalizedPage)) {
    const home = getDefaultRouteForRole(user.role);
    return {
      portal: home.portal,
      page: home.page,
      redirected: true,
      reason: 'already_authenticated',
    };
  }

  if (requestedPortal === 'public') {
    if (normalizedPage === 'landing' || normalizedPage === '' || normalizedPage === 'public') {
      const home = getDefaultRouteForRole(user.role);
      return {
        portal: home.portal,
        page: home.page,
        redirected: true,
        reason: 'already_authenticated',
      };
    }
    return {
      portal: 'public',
      page: normalizedPage,
      redirected: false,
    };
  }

  if (!isRoleAuthorizedForPortal(user.role, requestedPortal)) {
    const home = getDefaultRouteForRole(user.role);
    return {
      portal: home.portal,
      page: home.page,
      redirected: true,
      reason: 'unauthorized_portal',
    };
  }

  return {
    portal: requestedPortal,
    page: normalizedPage || getDefaultRouteForRole(user.role).page,
    redirected: false,
  };
}
