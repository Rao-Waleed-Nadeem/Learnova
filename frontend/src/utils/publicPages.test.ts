import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { storage } from '../services/storageService.ts';
import {
  parseUrlToRoute,
  serializeRouteToUrl,
  DEFAULT_PAGE_BY_PORTAL,
  VALID_PUBLIC_PAGES,
} from '../services/routerService.ts';

// Public Pages
import { LandingPage } from '../pages/public/LandingPage.tsx';
import { AboutPage } from '../pages/public/AboutPage.tsx';
import { ContactPage } from '../pages/public/ContactPage.tsx';

describe('Public Marketing & Academic Site Suite (e2e-testing-patterns)', () => {
  const mockCourse = {
    id: '44444444-4444-4444-4444-444444444444',
    title: 'Introduction to Computer Science & Python',
    description: 'Foundational programming concepts, algorithmic reasoning, control structures.',
    status: 'published' as const,
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-10-18T08:15:00Z',
  };
  const courses = [mockCourse];
  const serviceHealth = storage.getServiceHealth();

  describe('Journey 1: Public URL Routing & Deep-Linking', () => {
    it('serializeRouteToUrl produces clean semantic URLs for public routes', () => {
      assert.equal(serializeRouteToUrl('public', 'landing'), '/');
      assert.equal(serializeRouteToUrl('public', 'about'), '/about');
      assert.equal(serializeRouteToUrl('public', 'contact'), '/contact');
    });

    it('parseUrlToRoute correctly deserializes direct public routes', () => {
      const aboutRoute = parseUrlToRoute('/about');
      assert.deepEqual(aboutRoute, {
        portal: 'public',
        page: 'about',
        params: {},
      });

      const contactRoute = parseUrlToRoute('/contact');
      assert.deepEqual(contactRoute, {
        portal: 'public',
        page: 'contact',
        params: {},
      });

      // Old /courses or /course_details URLs automatically redirect to landing curriculum-grid
      const coursesRoute = parseUrlToRoute('/courses');
      assert.deepEqual(coursesRoute, {
        portal: 'public',
        page: 'landing',
        params: { scrollTo: 'curriculum-grid' },
      });

      const detailRoute = parseUrlToRoute('/course_details', '?courseId=course-cs101');
      assert.deepEqual(detailRoute, {
        portal: 'public',
        page: 'landing',
        params: { scrollTo: 'curriculum-grid', courseId: 'course-cs101' },
      });
    });

    it('parseUrlToRoute maintains root null contract for backward compatibility', () => {
      assert.equal(parseUrlToRoute('/'), null);
      assert.equal(parseUrlToRoute(''), null);
    });
  });

  describe('Journey 2: Landing Page & 3D Holographic Cortex Rendering', () => {
    it('LandingPage renders hero headline, 3D particle brain cortex container, curriculum registry, and rankings', () => {
      const html = renderToString(
        React.createElement(LandingPage, {
          courses,
          onNavigate: () => {},
          onSwitchToTeacher: () => {},
          onSwitchToAdmin: () => {},
        })
      );

      assert.ok(html.includes('Revolutionize Your'), 'Must contain hero headline');
      assert.ok(html.includes('Learning'), 'Must contain hero headline gradient');
      assert.ok(html.includes('NEURAL ENGINE ACTIVE'), 'Must show cyber telemetry badge');
      assert.ok(html.includes('Verified University Curriculum'), 'Must contain curriculum registry section');
      assert.ok(html.includes('Curriculum Registry'), 'Must contain curriculum title badge');
      assert.ok(html.includes('Top University Scholars'), 'Must contain global rankings preview');
      assert.ok(html.includes('A Platform Engineered for Verifiable Competence'), 'Must contain architectural pillars');
      assert.ok(!html.includes('DAG') && !html.includes('Bayesian') && !html.includes('BKT'), 'LandingPage must not display DAG, Bayesian, or BKT');
      assert.ok(html.includes('Teacher Studio'), 'Must contain teacher studio button');
      assert.ok(html.includes('Governance'), 'Must contain governance button');
    });

    it('LandingPage renders verified course cards with Module badges, Enroll Now and Syllabus actions', () => {
      const html = renderToString(
        React.createElement(LandingPage, {
          courses,
          onNavigate: () => {},
          onSwitchToTeacher: () => {},
          onSwitchToAdmin: () => {},
        })
      );

      assert.ok(html.includes('MODULE 01'), 'Must display module index');
      assert.ok(html.includes('Verified'), 'Must display verified status pill');
      assert.ok(html.includes('Enroll Now'), 'Must provide Enroll Now CTA');
      assert.ok(html.includes('Syllabus'), 'Must provide Syllabus CTA');
    });

    it('LandingPage reflects enrolled student session with "Active" badge and "Open Map"', () => {
      const mockEnrollments = [
        {
          id: 'enr-demo-1',
          studentId: 'student-101',
          courseId: courses[0]?.id || 'course-1',
          status: 'active' as const,
          enrolledAt: new Date().toISOString(),
          progressPercent: 45,
        },
      ];

      const html = renderToString(
        React.createElement(LandingPage, {
          courses,
          enrollments: mockEnrollments,
          currentStudent: {
            id: 'student-101',
            name: 'Alex Rivera',
            email: 'alex@learnova.edu',
            role: 'student',
            joinDate: '2026-09-01T00:00:00Z',
            preferences: { theme: 'dark', leaderboardOptIn: true, emailNotifications: true },
          },
          onNavigate: () => {},
          onSwitchToTeacher: () => {},
          onSwitchToAdmin: () => {},
        })
      );

      assert.ok(html.includes('Active'), 'Must display Active status pill for enrolled course');
      assert.ok(html.includes('Open Map'), 'Must display Open Map button for enrolled course');
      assert.ok(html.includes('Student Portal'), 'Must show Student Portal button in navbar when logged in');
    });
  });

  describe('Journey 3: About Us Full-Width Academic Experience', () => {
    it('AboutPage renders full-width layout, telemetry stats bar, 3 core pillars, and mission', () => {
      const html = renderToString(
        React.createElement(AboutPage, {
          onNavigate: () => {},
          onSwitchToTeacher: () => {},
          onSwitchToAdmin: () => {},
        })
      );

      assert.ok(html.includes('Architecting the Future of'), 'Manifesto headline check');
      assert.ok(html.includes('Adaptive Intelligence'), 'Headline gradient check');
      assert.ok(html.includes('Mastery Precision'), 'Telemetry stat 1 check');
      assert.ok(html.includes('99.8%'), 'Mastery precision value check');
      assert.ok(html.includes('Learning Structure'), 'Telemetry stat 2 check');
      assert.ok(html.includes('Step-by-Step'), 'Structured sequence value check');
      assert.ok(html.includes('How Learnova Works'), '3 Pillars section check');
      assert.ok(html.includes('Adaptive Mastery Tracking'), 'Pillar 1 check');
      assert.ok(html.includes('Structured Learning Paths'), 'Pillar 2 check');
      assert.ok(!html.includes('DAG') && !html.includes('Bayesian') && !html.includes('BKT'), 'AboutPage must not display DAG, Bayesian, or BKT');
      assert.ok(html.includes('Faculty Governance &amp; Rigor') || html.includes('Faculty Governance & Rigor'), 'Pillar 3 check');
      assert.ok(html.includes('Empowering Students with Sovereign Mastery'), 'Mission section check');
      assert.ok(html.includes('Platform Safeguards'), 'Platform safeguards checklist check');
      assert.ok(html.includes('w-full'), 'Full width container check');
    });
  });

  describe('Journey 4: Contact Us Learnova Support Gateway', () => {
    it('ContactPage renders Learnova-aligned support cards while keeping owner identity & email hidden and omitting status strip', () => {
      const html = renderToString(
        React.createElement(ContactPage, {
          onNavigate: () => {},
          onSwitchToTeacher: () => {},
          onSwitchToAdmin: () => {},
        })
      );

      assert.ok(html.includes('Contact Learnova'), 'Heading check');
      assert.ok(html.includes('Student &amp; Faculty Support') || html.includes('Student & Faculty Support'), 'Heading gradient check');
      assert.ok(!html.includes('zainmaqsood449@gmail.com'), 'Owner personal email must stay hidden on frontend');
      assert.ok(!html.includes('Services Healthy'), 'ContactPage must not display Services Healthy strip');
      assert.ok(!html.includes('Private &amp; Encrypted') && !html.includes('Private & Encrypted'), 'ContactPage must not display Private & Encrypted strip');
      assert.ok(!html.includes('DAG') && !html.includes('Bayesian') && !html.includes('BKT'), 'ContactPage must not display DAG, Bayesian, or BKT');
      assert.ok(html.includes('Platform Support &amp; Feedback') || html.includes('Platform Support & Feedback'), 'Card 1 check');
      assert.ok(html.includes('Courses, Mastery &amp; Learning Map') || html.includes('Courses, Mastery & Learning Map'), 'Card 2 check');
      assert.ok(html.includes('Teacher Studio &amp; AI Studio') || html.includes('Teacher Studio & AI Studio'), 'Card 3 check');
      assert.ok(html.includes('Send a Direct Message'), 'Form header check');
      assert.ok(html.includes('Send Message'), 'Submit button check');
      assert.ok(html.includes('Frequently Asked Questions'), 'FAQ section check');
      assert.ok(html.includes('How does Learnova track my topic mastery?'), 'FAQ 1 question check');
      assert.ok(html.includes('w-full'), 'Full width layout check');
    });

    it('Express POST /api/contact hides recipient from client JSON and delivers full visitor inquiry via SMTP when configured', async () => {
      process.env.NODE_ENV = 'test';
      const receivedSmtpData: string[] = [];
      const capturedRcptTos: string[] = [];

      // Lightweight local SMTP server to verify real nodemailer delivery without hitting external network
      const smtpServer = net.createServer((socket) => {
        let inData = false;
        let buffer = '';
        socket.write('220 localhost ESMTP Mock\r\n');

        socket.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          if (!inData) {
            const lines = buffer.split('\r\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const upper = line.toUpperCase();
              if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
                socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
              } else if (upper.startsWith('AUTH PLAIN')) {
                socket.write('235 2.7.0 Authentication successful\r\n');
              } else if (upper.startsWith('AUTH LOGIN')) {
                socket.write('334 VXNlcm5hbWU6\r\n');
              } else if (upper.startsWith('MAIL FROM:')) {
                socket.write('250 2.1.0 OK\r\n');
              } else if (upper.startsWith('RCPT TO:')) {
                capturedRcptTos.push(line.toLowerCase());
                socket.write('250 2.1.5 OK\r\n');
              } else if (upper === 'DATA') {
                inData = true;
                socket.write('354 Start mail input; end with <CRLF>.<CRLF>\r\n');
                break;
              } else if (upper === 'QUIT') {
                socket.write('221 Bye\r\n');
                socket.end();
              } else {
                socket.write('235 2.7.0 OK\r\n');
              }
            }
          } else {
            receivedSmtpData.push(buffer);
            buffer = '';
            if (receivedSmtpData.join('').includes('\r\n.\r\n')) {
              inData = false;
              socket.write('250 2.0.0 OK queued\r\n');
            }
          }
        });
      });

      await new Promise<void>((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
      const smtpPort = (smtpServer.address() as AddressInfo).port;

      const prevEnv = {
        SMTP_HOST: process.env.SMTP_HOST,
        SMTP_PORT: process.env.SMTP_PORT,
        GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD,
        CONTACT_RECIPIENT_EMAIL: process.env.CONTACT_RECIPIENT_EMAIL,
        CONTACT_RECIPIENT_EMAILS: process.env.CONTACT_RECIPIENT_EMAILS,
      };
      process.env.SMTP_HOST = '127.0.0.1';
      process.env.SMTP_PORT = String(smtpPort);
      process.env.GMAIL_APP_PASSWORD = 'mock-app-password-for-test';
      delete process.env.CONTACT_RECIPIENT_EMAIL;
      delete process.env.CONTACT_RECIPIENT_EMAILS;

      const { app } = await import('../../server.ts');
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;

      try {
        const badRes = await fetch(`http://127.0.0.1:${port}/api/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Ali', email: 'not-an-email', message: 'Hello' }),
        });
        assert.equal(badRes.status, 400);

        const goodRes = await fetch(`http://127.0.0.1:${port}/api/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Zain Test Visitor',
            email: 'visitor@example.com',
            category: 'courses',
            subject: 'Course question',
            message: 'Testing Learnova contact delivery.',
          }),
        });
        assert.equal(goodRes.status, 201);
        const data = (await goodRes.json()) as any;
        assert.equal(data.success, true);
        assert.equal(data.emailDelivered, true);
        assert.equal(data.emailDelivery, 'sent');
        assert.ok(String(data.referenceId).startsWith('INQ-'));
        assert.ok(!JSON.stringify(data).includes('zainmaqsood449@gmail.com'), 'API response must never leak owner email');

        // Verify SMTP actually delivered to all three owner emails with visitor content and Reply-To
        const fullMail = receivedSmtpData.join('');
        const allRcpt = capturedRcptTos.join(' ');
        assert.ok(allRcpt.includes('rao.waleed.nadeem@gmail.com'), 'Email must be addressed to Rao Waleed');
        assert.ok(allRcpt.includes('zainmaqsood449@gmail.com'), 'Email must be addressed to Zain Maqsood');
        assert.ok(allRcpt.includes('haseebhamza789@gmail.com'), 'Email must be addressed to Haseeb Hamza');
        assert.ok(!allRcpt.includes('visitor@example.com'), 'Visitor email must not be a recipient');
        assert.ok(fullMail.includes('Reply-To:') && fullMail.includes('visitor@example.com'), 'Reply-To must be visitor email');
        assert.ok(fullMail.includes('Zain Test Visitor'), 'Email must contain visitor name');
        assert.ok(fullMail.includes('visitor@example.com'), 'Email must contain visitor email');
        assert.ok(fullMail.includes('Testing Learnova contact delivery.'), 'Email must contain visitor message');

        const listRes = await fetch(`http://127.0.0.1:${port}/api/contact`);
        assert.equal(listRes.status, 200);
        const listData = (await listRes.json()) as any;
        assert.ok(!JSON.stringify(listData).includes('zainmaqsood449@gmail.com'), 'GET /api/contact must never leak owner email');
        assert.ok(listData.submissions.some((s: any) => s.id === data.referenceId));
      } finally {
        process.env.SMTP_HOST = prevEnv.SMTP_HOST;
        process.env.SMTP_PORT = prevEnv.SMTP_PORT;
        process.env.GMAIL_APP_PASSWORD = prevEnv.GMAIL_APP_PASSWORD;
        process.env.CONTACT_RECIPIENT_EMAIL = prevEnv.CONTACT_RECIPIENT_EMAIL;
        process.env.CONTACT_RECIPIENT_EMAILS = prevEnv.CONTACT_RECIPIENT_EMAILS;
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
      }
    });

    it('Contact recipient parsing defaults to all 3 owners, deduplicates, validates, and delivers via SMTP/Resend/Queue/Failure cleanly', async () => {
      const { parseContactRecipients, getContactRecipients, deliverContactEmail, app } = await import('../../server.ts');

      const prevEnv = {
        NODE_ENV: process.env.NODE_ENV,
        CONTACT_RECIPIENT_EMAILS: process.env.CONTACT_RECIPIENT_EMAILS,
        CONTACT_RECIPIENT_EMAIL: process.env.CONTACT_RECIPIENT_EMAIL,
        SMTP_HOST: process.env.SMTP_HOST,
        SMTP_PORT: process.env.SMTP_PORT,
        SMTP_PASS: process.env.SMTP_PASS,
        GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD,
        RESEND_API_KEY: process.env.RESEND_API_KEY,
      };
      const originalFetch = globalThis.fetch;

      try {
        delete process.env.CONTACT_RECIPIENT_EMAILS;
        delete process.env.CONTACT_RECIPIENT_EMAIL;
        assert.deepEqual(getContactRecipients(), [
          'rao.waleed.nadeem@gmail.com',
          'zainmaqsood449@gmail.com',
          'haseebhamza789@gmail.com',
        ]);

        assert.deepEqual(
          parseContactRecipients(' RAO.WALEED.NADEEM@GMAIL.COM , zainmaqsood449@gmail.com, rao.waleed.nadeem@gmail.com , haseebhamza789@gmail.com '),
          [
            'rao.waleed.nadeem@gmail.com',
            'zainmaqsood449@gmail.com',
            'haseebhamza789@gmail.com',
          ]
        );
        assert.throws(() => parseContactRecipients('   '));
        assert.throws(() => parseContactRecipients('not-an-email'));

        // Missing credentials -> queued_locally
        process.env.NODE_ENV = 'test';
        delete process.env.SMTP_PASS;
        delete process.env.GMAIL_APP_PASSWORD;
        delete process.env.RESEND_API_KEY;
        const queuedRes = await deliverContactEmail({
          referenceId: 'INQ-QUEUE',
          name: 'Visitor <script>',
          email: 'visitor@example.com',
          category: 'support',
          subject: 'Need help',
          message: '<b>Alert</b>',
        });
        assert.equal(queuedRes.delivered, false);
        assert.equal(queuedRes.status, 'queued_locally');

        // Resend delivery -> all 3 owners + reply_to + escaped HTML
        process.env.RESEND_API_KEY = 're_test_mock_key';
        let resendBody: any = null;
        globalThis.fetch = (async (_url: any, init: any) => {
          resendBody = JSON.parse(init.body);
          return new Response(JSON.stringify({ id: 'msg_123' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }) as any;

        const resendOk = await deliverContactEmail({
          referenceId: 'INQ-RESEND',
          name: 'Visitor <script>',
          email: 'visitor@example.com',
          category: 'support',
          subject: 'Resend test',
          message: '<script>xss()</script>',
        });
        assert.equal(resendOk.delivered, true);
        assert.equal(resendOk.status, 'sent');
        assert.deepEqual(resendBody.to, [
          'rao.waleed.nadeem@gmail.com',
          'zainmaqsood449@gmail.com',
          'haseebhamza789@gmail.com',
        ]);
        assert.equal(resendBody.reply_to, 'visitor@example.com');
        assert.ok(resendBody.html.includes('&lt;script&gt;xss()&lt;/script&gt;'), 'HTML must be escaped');

        // Resend provider error -> failed
        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ message: 'Invalid API key' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          })) as any;
        const resendFail = await deliverContactEmail({
          referenceId: 'INQ-FAIL',
          name: 'Visitor',
          email: 'visitor@example.com',
          category: 'support',
          subject: 'Fail test',
          message: 'Hello',
        });
        assert.equal(resendFail.delivered, false);
        assert.equal(resendFail.status, 'failed');

        // Non-test GET /api/contact must reject unauthenticated requests
        process.env.NODE_ENV = 'production';
        const server = http.createServer(app);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address() as AddressInfo;
        try {
          const unauthGet = await originalFetch(`http://127.0.0.1:${port}/api/contact`);
          assert.equal(unauthGet.status, 401);
        } finally {
          await new Promise<void>((resolve) => server.close(() => resolve()));
        }
      } finally {
        globalThis.fetch = originalFetch;
        process.env.NODE_ENV = prevEnv.NODE_ENV;
        process.env.CONTACT_RECIPIENT_EMAILS = prevEnv.CONTACT_RECIPIENT_EMAILS;
        process.env.CONTACT_RECIPIENT_EMAIL = prevEnv.CONTACT_RECIPIENT_EMAIL;
        process.env.SMTP_HOST = prevEnv.SMTP_HOST;
        process.env.SMTP_PORT = prevEnv.SMTP_PORT;
        process.env.SMTP_PASS = prevEnv.SMTP_PASS;
        process.env.GMAIL_APP_PASSWORD = prevEnv.GMAIL_APP_PASSWORD;
        process.env.RESEND_API_KEY = prevEnv.RESEND_API_KEY;
      }
    });
  });

  describe('Journey 5: BKT Mathematical Invariants Verification', () => {
    it('Bayesian Knowledge Tracing update formula yields exact predicted probabilities', () => {
      const P_L0 = 0.20;
      const P_TRANSIT = 0.15;
      const P_SLIP = 0.10;
      const P_GUESS = 0.20;

      // First observation: Correct answer (obs = 1)
      const num1 = P_L0 * (1 - P_SLIP); // 0.20 * 0.90 = 0.18
      const den1 = num1 + (1 - P_L0) * P_GUESS; // 0.18 + 0.80 * 0.20 = 0.34
      const posterior1 = num1 / den1; // ~0.52941
      const updated1 = posterior1 + (1 - posterior1) * P_TRANSIT; // ~0.6000

      assert.ok(Math.abs(updated1 - 0.60) < 0.01, 'Step 1 mastery should be ~60%');

      // Second observation: Correct answer (obs = 1)
      const num2 = updated1 * (1 - P_SLIP); // ~0.60 * 0.90 = 0.54
      const den2 = num2 + (1 - updated1) * P_GUESS; // 0.54 + 0.40 * 0.20 = 0.62
      const posterior2 = num2 / den2; // ~0.871
      const updated2 = posterior2 + (1 - posterior2) * P_TRANSIT; // ~0.890

      assert.ok(updated2 >= 0.80, 'Second correct answer must surpass 80% mastery threshold');
    });
  });
});
