import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface ResetTokenRecord {
  otpHash: string;
  email: string;
  username: string;
  expiresAt: number;
  attempts: number;
}

const resetStore = new Map<string, ResetTokenRecord>();

function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function resolveWebhookUrl(clientWebhook?: string): string | null {
  const raw = (process.env.EMAIL_WEBHOOK_URL || clientWebhook || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function dispatchResetEmail(params: {
  to: string;
  username: string;
  code: string;
  clientWebhookUrl?: string;
}): Promise<{ transport: string }> {
  const { to, username, code, clientWebhookUrl } = params;
  const subject = `[PERMATA LAB] Kode Reset Kata Sandi: ${code}`;
  const text = [
    'PERMATA LAB - UPTD Puskesmas Sanga-sanga',
    '',
    `Permintaan atur ulang kata sandi untuk username: ${username}`,
    `Kode Verifikasi (OTP): ${code}`,
    '',
    'Kode ini berlaku selama 15 menit. Jangan bagikan kode ini kepada siapa pun.',
    'Jika Anda tidak meminta pengaturan ulang kata sandi, abaikan email ini.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 14px;">
      <h2 style="margin: 0 0 8px; color: #0f172a; font-size: 18px;">PERMATA LAB · UPTD Puskesmas Sanga-sanga</h2>
      <p style="margin: 0 0 16px; color: #475569; font-size: 14px;">
        Kami menerima permintaan untuk mengatur kata sandi baru bagi akun <strong>${username}</strong>.
      </p>
      <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 16px; text-align: center; margin: 16px 0;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #1d4ed8; font-weight: 700;">Kode Verifikasi Email</div>
        <div style="font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #0f172a; margin-top: 6px; font-family: monospace;">${code}</div>
      </div>
      <p style="margin: 0; color: #64748b; font-size: 12px;">
        Masukkan kode 6 digit di atas pada formulir Lupa Kata Sandi untuk menetapkan kata sandi baru Anda. Kode berlaku 15 menit.
      </p>
    </div>
  `;

  if (isResendConfigured()) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM || 'PERMATA LAB <onboarding@resend.dev>',
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend error (${res.status}): ${errBody.slice(0, 140)}`);
    }
    return { transport: 'Resend' };
  }

  if (isSmtpConfigured()) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || `PERMATA LAB <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    return { transport: 'SMTP' };
  }

  const webhook = resolveWebhookUrl(clientWebhookUrl);
  if (webhook) {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, username, code, subject, text, html }),
    });
    if (!res.ok) {
      throw new Error(`Apps Script webhook error (${res.status})`);
    }
    return { transport: 'Apps Script Mail' };
  }

  throw new Error('NO_EMAIL_TRANSPORT');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/auth/email-status', (req: Request, res: Response) => {
    const clientWebhook = typeof req.query.webhook === 'string' ? req.query.webhook : undefined;
    const configured =
      isResendConfigured() || isSmtpConfigured() || Boolean(resolveWebhookUrl(clientWebhook));
    const provider = isResendConfigured()
      ? 'Resend API'
      : isSmtpConfigured()
      ? 'SMTP Server'
      : resolveWebhookUrl(clientWebhook)
      ? 'Google Apps Script Mail'
      : null;
    res.json({ configured, provider });
  });

  app.get('/api/sheets/csv', async (req: Request, res: Response) => {
    const sheetId = String(req.query.sheetId || '').trim();
    const gid = String(req.query.gid || '').trim();
    const sheet = String(req.query.sheet || '').trim();
    const mode = req.query.mode === 'gviz' ? 'gviz' : 'export';

    if (!/^[a-zA-Z0-9-_]{10,120}$/.test(sheetId)) {
      res.status(400).send('Invalid sheetId');
      return;
    }
    if (gid && !/^\d{1,20}$/.test(gid)) {
      res.status(400).send('Invalid gid');
      return;
    }
    if (sheet.length > 120) {
      res.status(400).send('Invalid sheet name');
      return;
    }

    let upstreamUrl = '';
    if (mode === 'export' && !sheet) {
      const targetGid = gid || '0';
      upstreamUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${encodeURIComponent(
        targetGid
      )}&_=${Date.now()}`;
    } else {
      const params = new URLSearchParams({ tqx: 'out:csv', _: String(Date.now()) });
      if (sheet) {
        params.set('sheet', sheet);
      } else {
        params.set('gid', gid || '0');
      }
      upstreamUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?${params.toString()}`;
    }

    try {
      const upstream = await fetch(upstreamUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });
      if (!upstream.ok) {
        res.status(upstream.status).send(`Upstream HTTP ${upstream.status}`);
        return;
      }
      if (upstream.url) {
        const finalUrl = new URL(upstream.url);
        const host = finalUrl.hostname.toLowerCase();
        if (
          finalUrl.protocol !== 'https:' ||
          (!host.endsWith('.google.com') &&
            host !== 'google.com' &&
            !host.endsWith('.googleusercontent.com'))
        ) {
          res.status(502).send('Unexpected upstream host');
          return;
        }
      }
      const csvText = await upstream.text();
      if (csvText.length > 5 * 1024 * 1024 || /^\s*</.test(csvText)) {
        res.status(502).send('Invalid CSV payload');
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.type('text/csv; charset=utf-8').send(csvText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream fetch error';
      res.status(502).send(msg);
    }
  });

  app.post('/api/auth/request-reset', async (req: Request, res: Response) => {
    // Cleanup expired tokens
    const now = Date.now();
    for (const [key, rec] of resetStore.entries()) {
      if (rec.expiresAt < now) resetStore.delete(key);
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const expectedEmail = String(req.body?.expectedEmail || '').trim().toLowerCase();
    const username = String(req.body?.username || 'permatalab2026').trim();
    const clientWebhookUrl =
      typeof req.body?.emailWebhookUrl === 'string' ? req.body.emailWebhookUrl : undefined;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, message: 'Masukkan alamat email yang valid.' });
      return;
    }

    if (expectedEmail && email !== expectedEmail) {
      res.status(400).json({
        ok: false,
        message: `Email tidak cocok dengan email pemulihan terdaftar (${maskEmail(expectedEmail)}).`,
      });
      return;
    }

    const hasTransport =
      isResendConfigured() || isSmtpConfigured() || Boolean(resolveWebhookUrl(clientWebhookUrl));
    if (!hasTransport) {
      res.json({
        ok: true,
        sent: false,
        configured: false,
        maskedEmail: maskEmail(email),
        message:
          'Layanan pengiriman email otomatis (SMTP / Resend / Apps Script) belum dikonfigurasi.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const resetId = crypto.randomUUID();
    resetStore.set(resetId, {
      otpHash: hashOtp(code),
      email,
      username,
      expiresAt: Date.now() + 15 * 60 * 1000,
      attempts: 0,
    });

    try {
      const { transport } = await dispatchResetEmail({
        to: email,
        username,
        code,
        clientWebhookUrl,
      });
      res.json({
        ok: true,
        sent: true,
        configured: true,
        transport,
        resetId,
        maskedEmail: maskEmail(email),
        message: `Kode verifikasi 6 digit telah dikirim ke ${maskEmail(email)} via ${transport}.`,
      });
    } catch (err) {
      resetStore.delete(resetId);
      const msg = err instanceof Error ? err.message : 'Gagal mengirim email reset.';
      res.status(502).json({
        ok: false,
        sent: false,
        configured: true,
        message: msg,
      });
    }
  });

  app.post('/api/auth/verify-reset', (req: Request, res: Response) => {
    const resetId = String(req.body?.resetId || '').trim();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!resetId || !code) {
      res.status(400).json({ ok: false, message: 'Kode verifikasi wajib diisi.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const record = resetStore.get(resetId);
    if (!record) {
      res.status(400).json({ ok: false, message: 'Sesi reset tidak ditemukan atau sudah kedaluwarsa.' });
      return;
    }
    if (Date.now() > record.expiresAt) {
      resetStore.delete(resetId);
      res.status(400).json({ ok: false, message: 'Kode verifikasi sudah kedaluwarsa (15 menit).' });
      return;
    }
    if (record.attempts >= 5) {
      resetStore.delete(resetId);
      res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan kode salah. Minta kode baru.' });
      return;
    }

    const submitted = Buffer.from(hashOtp(code), 'hex');
    const stored = Buffer.from(record.otpHash, 'hex');
    if (submitted.length !== stored.length || !crypto.timingSafeEqual(submitted, stored)) {
      record.attempts += 1;
      res.status(400).json({ ok: false, message: 'Kode verifikasi email tidak cocok.' });
      return;
    }

    resetStore.delete(resetId);
    res.json({ ok: true, verified: true, message: 'Kode terverifikasi. Kata sandi baru aktif.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* WebSocket HMR disabled */'
        );
        res.type('application/javascript; charset=utf-8').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PERMATA LAB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
