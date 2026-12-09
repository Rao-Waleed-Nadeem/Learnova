import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const getBackendUrl = () => process.env.BACKEND_URL || 'http://127.0.0.1:8000';

app.use(express.json());

// Pure backward-compatibility proxy for question generation (SSD-08, Phase 9)
app.post('/api/ai/generate-questions', async (req, res) => {
  const { sourceContent, questionTypes, difficulty, count = 3 } = req.body;

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization as string;
    }
    if (req.headers.cookie) {
      headers['Cookie'] = req.headers.cookie as string;
    }

    const backendRes = await fetch(`${getBackendUrl()}/api/v1/ai/generate-questions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        course_id: req.body.course_id || req.body.courseId,
        topic_id: req.body.topic_id || req.body.topicId,
        source_content: sourceContent || '',
        question_types: questionTypes || ['multiple_choice'],
        difficulty: difficulty || 'medium',
        count: Number(count) || 3,
      }),
    });

    const data = await backendRes.json().catch(() => null);

    if (backendRes.ok) {
      return res.status(backendRes.status).json({
        success: true,
        candidates: data,
        source: 'fastapi',
      });
    }

    // Forward exact backend error status and payload
    return res.status(backendRes.status).json(data || { detail: 'FastAPI request failed' });
  } catch (err: any) {
    // Return controlled service error; NEVER return fabricated fallback content
    return res.status(503).json({
      success: false,
      error: 'AI generation service unavailable',
      detail: 'Could not communicate with backend AI service',
    });
  }
});

// Pure backward-compatibility proxy for lesson simplification (SSD-05, Phase 9)
app.post('/api/ai/simplify-lesson', async (req, res) => {
  const {
    lessonTitle = 'Lesson',
    topicTitle = 'Topic',
    courseTitle = 'Course',
    lessonContent = '',
    customPrompt = '',
    mode = 'simplify',
  } = req.body;

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization as string;
    }
    if (req.headers.cookie) {
      headers['Cookie'] = req.headers.cookie as string;
    }

    const backendRes = await fetch(`${getBackendUrl()}/api/v1/ai/simplify-lesson`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        course_title: courseTitle,
        topic_title: topicTitle,
        lesson_title: lessonTitle,
        lesson_content: lessonContent,
        mode,
        custom_prompt: customPrompt,
        lesson_id: req.body.lesson_id || req.body.lessonId,
      }),
    });

    const data = await backendRes.json().catch(() => null);

    if (backendRes.ok) {
      return res.status(backendRes.status).json({
        success: true,
        explanation: data?.explanation,
        source: data?.source,
        isCached: data?.is_cached,
        promptUsed: data?.prompt_used || customPrompt || mode,
      });
    }

    // Forward exact backend error status and payload
    return res.status(backendRes.status).json(data || { detail: 'FastAPI request failed' });
  } catch (err: any) {
    // Return controlled service error; NEVER return fabricated fallback content
    return res.status(503).json({
      success: false,
      error: 'AI tutoring service unavailable',
      detail: 'Could not communicate with backend AI service',
    });
  }
});

const DEFAULT_CONTACT_RECIPIENTS = [
  'rao.waleed.nadeem@gmail.com',
  'zainmaqsood449@gmail.com',
  'haseebhamza789@gmail.com',
];

const EMAIL_VALIDATION_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseContactRecipients(raw?: string): string[] {
  if (raw === undefined) {
    return [...DEFAULT_CONTACT_RECIPIENTS];
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Contact recipient list cannot be empty.');
  }
  const parsed = trimmed
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const addr of parsed) {
    if (!EMAIL_VALIDATION_REGEX.test(addr)) {
      throw new Error(`Invalid contact recipient email address: ${addr}`);
    }
    if (!seen.has(addr)) {
      seen.add(addr);
      unique.push(addr);
    }
  }

  if (unique.length === 0) {
    throw new Error('Contact recipient list cannot be empty.');
  }
  return unique;
}

const getContactRecipients = (): string[] => {
  const configured = process.env.CONTACT_RECIPIENT_EMAILS ?? process.env.CONTACT_RECIPIENT_EMAIL;
  if (configured === undefined || configured.trim() === '') {
    return [...DEFAULT_CONTACT_RECIPIENTS];
  }
  return parseContactRecipients(configured);
};

const CONTACT_SUBMISSIONS_FILE = path.resolve(__dirname, 'contact-submissions.json');

interface ContactSubmissionRecord {
  id: string;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  emailDelivery: 'sent' | 'queued_locally' | 'failed';
  createdAt: string;
}

const inMemoryContactSubmissions: ContactSubmissionRecord[] = [];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function persistContactSubmission(record: ContactSubmissionRecord): Promise<void> {
  if (process.env.NODE_ENV === 'test') {
    inMemoryContactSubmissions.unshift(record);
    return;
  }

  let existing: ContactSubmissionRecord[] = [];
  try {
    const raw = await fs.readFile(CONTACT_SUBMISSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) existing = parsed;
  } catch (err: any) {
    if (err?.code !== 'ENOENT') {
      console.error('Failed to read existing contact submissions file:', err?.message || err);
    }
  }
  existing.unshift(record);
  await fs.writeFile(CONTACT_SUBMISSIONS_FILE, JSON.stringify(existing.slice(0, 200), null, 2), 'utf-8');
  inMemoryContactSubmissions.unshift(record);
}

async function deliverContactEmail(params: {
  referenceId: string;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
}): Promise<{ delivered: boolean; status: ContactSubmissionRecord['emailDelivery'] }> {
  const recipients = getContactRecipients();
  const smtpPass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const smtpUser = (process.env.GMAIL_USER || process.env.SMTP_USER || recipients[0]).trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);

  const mailSubject = `[Learnova Contact] ${params.subject} (${params.referenceId})`;
  const plainText = [
    `New Learnova Contact Inquiry (${params.referenceId})`,
    `---------------------------------------------`,
    `Name:     ${params.name}`,
    `Email:    ${params.email}`,
    `Category: ${params.category}`,
    `Subject:  ${params.subject}`,
    ``,
    `Message:`,
    params.message,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #070B18; color: #F8FAFC; padding: 24px; border-radius: 12px; border: 1px solid #1E293B;">
      <h2 style="color: #22D3EE; margin-top: 0;">New Learnova Contact Message</h2>
      <p style="color: #94A3B8; font-size: 13px;">Reference: <strong>${escapeHtml(params.referenceId)}</strong></p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
        <tr><td style="padding: 8px 0; color: #94A3B8; width: 110px;">Name:</td><td style="padding: 8px 0; color: #FFFFFF;">${escapeHtml(params.name)}</td></tr>
        <tr><td style="padding: 8px 0; color: #94A3B8;">Email:</td><td style="padding: 8px 0; color: #22D3EE;">${escapeHtml(params.email)}</td></tr>
        <tr><td style="padding: 8px 0; color: #94A3B8;">Category:</td><td style="padding: 8px 0; color: #FFFFFF;">${escapeHtml(params.category)}</td></tr>
        <tr><td style="padding: 8px 0; color: #94A3B8;">Subject:</td><td style="padding: 8px 0; color: #FFFFFF;">${escapeHtml(params.subject)}</td></tr>
      </table>
      <div style="background: #0F172A; padding: 16px; border-radius: 8px; border: 1px solid #334155; white-space: pre-wrap; color: #E2E8F0; font-size: 14px; line-height: 1.6;">
        ${escapeHtml(params.message)}
      </div>
    </div>
  `;

  if (smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        ...(smtpHost === '127.0.0.1' || smtpHost === 'localhost'
          ? { tls: { rejectUnauthorized: false } }
          : {}),
      });

      await transporter.sendMail({
        from: `"Learnova Support Form" <${smtpUser}>`,
        to: recipients,
        replyTo: `"${params.name.replace(/"/g, '')}" <${params.email}>`,
        subject: mailSubject,
        text: plainText,
        html: htmlBody,
      });

      return { delivered: true, status: 'sent' };
    } catch (err) {
      const safeErr = err instanceof Error ? err.message : 'Unknown SMTP error';
      console.error(`[Contact] SMTP delivery failed for ${params.referenceId}: ${safeErr}`);
      return { delivered: false, status: 'failed' };
    }
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendApiKey) {
    try {
      const relayRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || 'Learnova Support <onboarding@resend.dev>',
          to: recipients,
          reply_to: params.email,
          subject: mailSubject,
          text: plainText,
          html: htmlBody,
        }),
      });
      const relayData = await relayRes.json().catch(() => null);
      if (relayRes.ok && relayData?.id) {
        return { delivered: true, status: 'sent' };
      }
      console.error(`[Contact] Resend delivery failed for ${params.referenceId}: HTTP ${relayRes.status}`);
      return { delivered: false, status: 'failed' };
    } catch (err) {
      const safeErr = err instanceof Error ? err.message : 'Unknown Resend error';
      console.error(`[Contact] Resend request failed for ${params.referenceId}: ${safeErr}`);
      return { delivered: false, status: 'failed' };
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    console.warn(
      `[Contact] Inquiry ${params.referenceId} saved locally, but email delivery is not configured. Set SMTP_PASS / GMAIL_APP_PASSWORD or RESEND_API_KEY in .env to send emails.`
    );
  }
  return { delivered: false, status: 'queued_locally' };
}

app.post('/api/contact', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const category = typeof req.body?.category === 'string' && req.body.category.trim()
    ? req.body.category.trim()
    : 'general';
  const subject = typeof req.body?.subject === 'string' && req.body.subject.trim()
    ? req.body.subject.trim()
    : 'Learnova Contact Inquiry';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!name || !email || !message) {
    return res.status(400).json({
      success: false,
      detail: 'Name, email, and message are required.',
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      detail: 'Please enter a valid email address.',
    });
  }

  const referenceId = `INQ-${Date.now().toString(36).toUpperCase()}`;
  const delivery = await deliverContactEmail({
    referenceId,
    name,
    email,
    category,
    subject,
    message,
  });

  const record: ContactSubmissionRecord = {
    id: referenceId,
    name,
    email,
    category,
    subject,
    message,
    emailDelivery: delivery.status,
    createdAt: new Date().toISOString(),
  };

  try {
    await persistContactSubmission(record);
  } catch (err: any) {
    console.error(`[Contact] Failed to persist submission ${referenceId}:`, err?.message || err);
    return res.status(500).json({
      success: false,
      detail: 'Unable to save your contact inquiry right now. Please try again later.',
    });
  }

  return res.status(201).json({
    success: true,
    referenceId,
    emailDelivered: delivery.delivered,
    emailDelivery: delivery.status,
    createdAt: record.createdAt,
  });
});

app.get('/api/contact', async (req, res) => {
  if (process.env.NODE_ENV === 'test') {
    return res.json({ submissions: inMemoryContactSubmissions });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ detail: 'Administrator authentication required.' });
  }

  try {
    const authRes = await fetch(`${getBackendUrl()}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: authHeader },
    });
    if (!authRes.ok) {
      return res.status(401).json({ detail: 'Invalid or expired authentication token.' });
    }
    const user = await authRes.json().catch(() => null);
    if (user?.role !== 'administrator') {
      return res.status(403).json({ detail: 'Administrator privileges required.' });
    }
  } catch {
    return res.status(503).json({ detail: 'Unable to verify administrator session.' });
  }

  try {
    const raw = await fs.readFile(CONTACT_SUBMISSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const sanitized = Array.isArray(parsed)
      ? parsed.map(({ recipient: _omit, ...rest }) => rest)
      : [];
    return res.json({ submissions: sanitized });
  } catch {
    return res.json({ submissions: inMemoryContactSubmissions });
  }
});

// Full-duplex transparent proxy for /api/v1/* endpoints to FastAPI backend (DEC-P11-001)
app.use('/api/v1', async (req, res) => {
  try {
    const backendUrl = `${getBackendUrl()}/api/v1${req.url}`;
    const headers: Record<string, string> = {};

    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (lower !== 'host' && lower !== 'content-length' && lower !== 'expect' && typeof value === 'string') {
        headers[key] = value;
      }
    }

    const fetchOptions: RequestInit = {
      method: req.method,
      headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const reqContentType = (req.headers['content-type'] || '').toLowerCase();
      if (reqContentType.includes('application/json')) {
        if (req.body && Object.keys(req.body).length > 0) {
          fetchOptions.body = JSON.stringify(req.body);
        }
      } else {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        if (chunks.length > 0) {
          fetchOptions.body = Buffer.concat(chunks);
        }
      }
    }

    const backendRes = await fetch(backendUrl, fetchOptions);

    backendRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower !== 'transfer-encoding' && lower !== 'content-encoding' && lower !== 'set-cookie') {
        res.setHeader(key, val);
      }
    });

    const setCookies =
      typeof backendRes.headers.getSetCookie === 'function'
        ? backendRes.headers.getSetCookie()
        : [];
    for (const cookie of setCookies) {
      res.append('set-cookie', cookie);
    }

    const contentType = backendRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await backendRes.json().catch(() => null);
      return res.status(backendRes.status).json(data);
    } else {
      const buffer = await backendRes.arrayBuffer();
      return res.status(backendRes.status).send(Buffer.from(buffer));
    }
  } catch (err: any) {
    console.error('Proxy error details:', err?.message || err, err?.cause);
    return res.status(503).json({
      detail: `Backend API service unavailable. Could not connect to FastAPI backend: ${err?.message}`,
    });
  }
});

let isFlushingContactQueue = false;

async function flushQueuedContactSubmissions(): Promise<void> {
  if (isFlushingContactQueue) return;
  const hasSmtp = Boolean((process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').trim());
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim());
  if (!hasSmtp && !hasResend) return;

  isFlushingContactQueue = true;
  try {
    const raw = await fs.readFile(CONTACT_SUBMISSIONS_FILE, 'utf-8');
    const records: ContactSubmissionRecord[] = JSON.parse(raw);
    if (!Array.isArray(records) || records.length === 0) return;

    for (const rec of records) {
      if (rec.emailDelivery === 'queued_locally') {
        const res = await deliverContactEmail({
          referenceId: rec.id,
          name: rec.name,
          email: rec.email,
          category: rec.category,
          subject: rec.subject,
          message: rec.message,
        });
        if (res.delivered) {
          rec.emailDelivery = 'sent';
          await fs.writeFile(CONTACT_SUBMISSIONS_FILE, JSON.stringify(records, null, 2), 'utf-8');
          console.log(`[Contact] Flushed queued inquiry ${rec.id} to owner inboxes.`);
        }
      }
    }
  } catch {
    // No queued submissions file yet
  } finally {
    isFlushingContactQueue = false;
  }
}

export { app, startServer, flushQueuedContactSubmissions, deliverContactEmail, getContactRecipients, CONTACT_SUBMISSIONS_FILE };

async function startServer() {
  await flushQueuedContactSubmissions();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Learnova Teacher Portal server running on http://localhost:${port}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}
