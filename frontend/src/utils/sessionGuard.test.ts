import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAuthorizedRoute,
  getDefaultRouteForRole,
  isRoleAuthorizedForPortal,
  isAuthOnlyPage,
} from './sessionGuard.ts';

describe('Session Route Guard & Role Isolation', () => {
  test('isAuthOnlyPage identifies login, sign_in, and register routes', () => {
    assert.equal(isAuthOnlyPage('sign_in'), true);
    assert.equal(isAuthOnlyPage('register'), true);
    assert.equal(isAuthOnlyPage('login'), true);
    assert.equal(isAuthOnlyPage('dashboard'), false);
    assert.equal(isAuthOnlyPage('overview'), false);
  });

  test('getDefaultRouteForRole returns canonical home route per role', () => {
    assert.deepEqual(getDefaultRouteForRole('student'), { portal: 'student', page: 'dashboard' });
    assert.deepEqual(getDefaultRouteForRole('teacher'), { portal: 'teacher', page: 'overview' });
    assert.deepEqual(getDefaultRouteForRole('administrator'), { portal: 'admin', page: 'dashboard' });
  });

  test('authenticated users cannot access sign_in, register, or login pages', () => {
    for (const role of ['student', 'teacher', 'administrator'] as const) {
      const expected = getDefaultRouteForRole(role);
      for (const authPage of ['sign_in', 'register', 'login']) {
        const res = resolveAuthorizedRoute('student', authPage, { role });
        assert.equal(res.portal, expected.portal);
        assert.equal(res.page, expected.page);
        assert.equal(res.redirected, true);
        assert.equal(res.reason, 'already_authenticated');
      }
    }
  });

  test('enforces cross-role portal isolation across teacher, student, and administrator', () => {
    assert.equal(isRoleAuthorizedForPortal('teacher', 'teacher'), true);
    assert.equal(isRoleAuthorizedForPortal('teacher', 'student'), false);
    assert.equal(isRoleAuthorizedForPortal('teacher', 'admin'), false);

    assert.equal(isRoleAuthorizedForPortal('student', 'student'), true);
    assert.equal(isRoleAuthorizedForPortal('student', 'teacher'), false);
    assert.equal(isRoleAuthorizedForPortal('student', 'admin'), false);

    assert.equal(isRoleAuthorizedForPortal('administrator', 'admin'), true);
    assert.equal(isRoleAuthorizedForPortal('administrator', 'teacher'), true);
    assert.equal(isRoleAuthorizedForPortal('administrator', 'student'), false);

    const teacherToStudent = resolveAuthorizedRoute('student', 'dashboard', { role: 'teacher' });
    assert.deepEqual(teacherToStudent, {
      portal: 'teacher',
      page: 'overview',
      redirected: true,
      reason: 'unauthorized_portal',
    });

    const teacherToAdmin = resolveAuthorizedRoute('admin', 'dashboard', { role: 'teacher' });
    assert.deepEqual(teacherToAdmin, {
      portal: 'teacher',
      page: 'overview',
      redirected: true,
      reason: 'unauthorized_portal',
    });

    const studentToTeacher = resolveAuthorizedRoute('teacher', 'overview', { role: 'student' });
    assert.deepEqual(studentToTeacher, {
      portal: 'student',
      page: 'dashboard',
      redirected: true,
      reason: 'unauthorized_portal',
    });

    const adminToTeacher = resolveAuthorizedRoute('teacher', 'overview', { role: 'administrator' });
    assert.deepEqual(adminToTeacher, {
      portal: 'teacher',
      page: 'overview',
      redirected: false,
    });
  });

  test('unauthenticated users can access public and auth pages, but protected portals redirect to sign_in', () => {
    const publicRes = resolveAuthorizedRoute('public', 'landing', null);
    assert.deepEqual(publicRes, { portal: 'public', page: 'landing', redirected: false });

    const signInRes = resolveAuthorizedRoute('student', 'sign_in', null);
    assert.deepEqual(signInRes, { portal: 'student', page: 'sign_in', redirected: false });

    const loginAliasRes = resolveAuthorizedRoute('student', 'login', null);
    assert.deepEqual(loginAliasRes, { portal: 'student', page: 'sign_in', redirected: true });

    const teacherProtected = resolveAuthorizedRoute('teacher', 'overview', null);
    assert.deepEqual(teacherProtected, {
      portal: 'student',
      page: 'sign_in',
      redirected: true,
      reason: 'unauthenticated',
    });
  });

  test('authenticated users are redirected from public landing to their role home, while about/contact stay accessible', () => {
    for (const role of ['student', 'teacher', 'administrator'] as const) {
      const expected = getDefaultRouteForRole(role);
      for (const landingAlias of ['landing', '', 'public']) {
        const res = resolveAuthorizedRoute('public', landingAlias, { role });
        assert.equal(res.portal, expected.portal);
        assert.equal(res.page, expected.page);
        assert.equal(res.redirected, true);
        assert.equal(res.reason, 'already_authenticated');
      }

      const aboutRes = resolveAuthorizedRoute('public', 'about', { role });
      assert.deepEqual(aboutRes, { portal: 'public', page: 'about', redirected: false });

      const contactRes = resolveAuthorizedRoute('public', 'contact', { role });
      assert.deepEqual(contactRes, { portal: 'public', page: 'contact', redirected: false });
    }
  });
});
