/**
 * Admin Email Template Builder & Announcement Dispatch Service
 * Handles template storage in MongoDB, dynamic responsive HTML email generation,
 * sanitization, live preview rendering, and separate individual recipient dispatch.
 */

const nodemailer = require('nodemailer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const mongoDb = require('./mongo_db');

const ASSETS_DIR = path.join(__dirname, '..', 'uploads', 'email_assets');

/**
 * Basic HTML sanitizer to allow safe text formatting while removing script/event injection
 */
function sanitizeHtmlContent(dirty = '') {
  if (typeof dirty !== 'string') return '';
  
  // Remove script tags and style tags
  let clean = dirty.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  clean = clean.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  
  // Remove dangerous attributes like onclick, onload, javascript: URLs
  clean = clean.replace(/\s*on\w+\s*=\s*(['"]).*?\1/gi, '');
  clean = clean.replace(/\s*on\w+\s*=\s*[^>\s]+/gi, '');
  clean = clean.replace(/href\s*=\s*(['"])javascript:[^'"]*\1/gi, 'href="#"');
  
  return clean;
}

/**
 * Validate URL strictly
 */
function isValidUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

/**
 * Validate email address format
 */
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Create Nodemailer transporter from environment / custom config
 */
function createTransporter(customConfig = null) {
  const host = customConfig?.host || process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(customConfig?.port || process.env.SMTP_PORT || '587', 10);
  const secure = customConfig?.secure !== undefined
    ? customConfig.secure
    : (process.env.SMTP_SECURE === 'true' || port === 465);
  const user = customConfig?.user || process.env.SMTP_USER || '';
  const pass = customConfig?.pass || customConfig?.password || process.env.SMTP_PASSWORD || '';

  const opts = {
    host,
    port,
    secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000
  };

  if (user && pass) {
    opts.auth = { user, pass };
  }

  return nodemailer.createTransport(opts);
}

const DEFAULT_ANNOUNCEMENT_TEMPLATE = {
  id: 'template_portal_announcement',
  name: 'New Website / Portal Announcement',
  description: 'Standard announcement notifying employees when a new web application is published.',
  subject: 'New Enterprise Portal Available: {{portalName}}',
  greeting: 'Dear {{name}},',
  portalName: 'Enterprise Application',
  websiteUrl: 'https://rajarambapu.sugarconnect.in/',
  ctaLabel: 'Launch Portal Now',
  mainMessage: 'We are pleased to inform you that a new internal web application has been integrated into the centralized RBPSSK Enterprise Portal. You can now access this system with your single-click credentials.',
  additionalInfo: '<h3>Important Access Guidelines:</h3><ul><li>Access requires your official employee credentials.</li><li>You can launch the system directly from your <b>My Portals</b> dashboard.</li><li>If you need elevated permissions, please contact your department manager or IT Support.</li></ul>',
  signature: 'IT Operations & Infrastructure Team\nRajarambapu Patil Sahakari Sakhar Karkhana Ltd.',
  isDefault: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  createdBy: 'system'
};

/**
 * Seed default template if collection is empty
 */
async function ensureDefaultTemplates() {
  try {
    const db = await mongoDb.getDb();
    const count = await db.collection('email_templates').countDocuments();
    if (count === 0) {
      await db.collection('email_templates').insertOne({ ...DEFAULT_ANNOUNCEMENT_TEMPLATE });
    }
  } catch (err) {
    console.warn('[EMAIL_TEMPLATE_SERVICE] Seed warning:', err.message);
  }
}

/**
 * Get all email templates
 */
async function getTemplates() {
  try {
    await ensureDefaultTemplates();
    const db = await mongoDb.getDb();
    return await db.collection('email_templates')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
  } catch (err) {
    console.warn('[EMAIL_TEMPLATE_SERVICE] MongoDB offline, using fallback template:', err.message);
    return [DEFAULT_ANNOUNCEMENT_TEMPLATE];
  }
}

/**
 * Get single template by ID
 */
async function getTemplateById(id) {
  try {
    const db = await mongoDb.getDb();
    return await db.collection('email_templates').findOne({ id });
  } catch (err) {
    if (id === DEFAULT_ANNOUNCEMENT_TEMPLATE.id) {
      return DEFAULT_ANNOUNCEMENT_TEMPLATE;
    }
    return null;
  }
}

/**
 * Save new template
 */
async function createTemplate(data, username = 'admin') {
  if (!data.name || !data.name.trim()) throw new Error('Template name is required');
  if (!data.subject || !data.subject.trim()) throw new Error('Email subject is required');

  const db = await mongoDb.getDb();
  const newTemplate = {
    id: 'template_' + uuidv4().slice(0, 8),
    name: data.name.trim(),
    description: data.description ? data.description.trim() : '',
    subject: data.subject.trim(),
    greeting: data.greeting ? data.greeting.trim() : 'Dear {{name}},',
    portalName: data.portalName ? data.portalName.trim() : '',
    websiteUrl: data.websiteUrl ? data.websiteUrl.trim() : '',
    ctaLabel: data.ctaLabel ? data.ctaLabel.trim() : 'Launch Portal',
    mainMessage: data.mainMessage ? data.mainMessage.trim() : '',
    additionalInfo: data.additionalInfo ? sanitizeHtmlContent(data.additionalInfo) : '',
    signature: data.signature ? data.signature.trim() : 'IT Operations & Infrastructure Team',
    isDefault: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: username
  };

  await db.collection('email_templates').insertOne(newTemplate);
  return newTemplate;
}

/**
 * Update template
 */
async function updateTemplate(id, data, username = 'admin') {
  const db = await mongoDb.getDb();
  const existing = await db.collection('email_templates').findOne({ id });
  if (!existing) throw new Error('Template not found');

  const updates = {
    updatedAt: new Date().toISOString(),
    updatedBy: username
  };

  if (data.name !== undefined) updates.name = data.name.trim();
  if (data.description !== undefined) updates.description = data.description.trim();
  if (data.subject !== undefined) updates.subject = data.subject.trim();
  if (data.greeting !== undefined) updates.greeting = data.greeting.trim();
  if (data.portalName !== undefined) updates.portalName = data.portalName.trim();
  if (data.websiteUrl !== undefined) updates.websiteUrl = data.websiteUrl.trim();
  if (data.ctaLabel !== undefined) updates.ctaLabel = data.ctaLabel.trim();
  if (data.mainMessage !== undefined) updates.mainMessage = data.mainMessage.trim();
  if (data.additionalInfo !== undefined) updates.additionalInfo = sanitizeHtmlContent(data.additionalInfo);
  if (data.signature !== undefined) updates.signature = data.signature.trim();

  await db.collection('email_templates').updateOne({ id }, { $set: updates });
  return db.collection('email_templates').findOne({ id });
}

/**
 * Delete template
 */
async function deleteTemplate(id) {
  const db = await mongoDb.getDb();
  const res = await db.collection('email_templates').deleteOne({ id });
  return res.deletedCount > 0;
}

/**
 * Generate Responsive HTML Email from entered form values
 * 100% dynamic, email-client-compatible table layout with inline styles
 */
function generateAnnouncementEmailHtml({
  subject = '',
  greeting = 'Dear {{name}},',
  portalName = 'Enterprise Portal',
  websiteUrl = '#',
  ctaLabel = 'Launch Portal Now',
  mainMessage = '',
  additionalInfo = '',
  signature = 'IT Operations Team',
  recipientName = 'Colleague',
  factoryName = 'Rajarambapu Patil Sahakari Sakhar Karkhana Ltd.',
  factoryShort = 'RBPSSK Ltd.',
  logoUrl = 'http://192.168.1.91:8063/uploads/email_assets/factory_logo.png'
}) {
  // Replace template variables
  const resolvedGreeting = greeting
    .replace(/\{\{\s*name\s*\}\}/gi, recipientName)
    .replace(/\{\{\s*recipientName\s*\}\}/gi, recipientName)
    .replace(/\{\{\s*portalName\s*\}\}/gi, portalName);

  const resolvedMainMessage = mainMessage
    .replace(/\{\{\s*name\s*\}\}/gi, recipientName)
    .replace(/\{\{\s*portalName\s*\}\}/gi, portalName)
    .replace(/\{\{\s*websiteUrl\s*\}\}/gi, websiteUrl);

  const cleanAdditionalInfo = sanitizeHtmlContent(additionalInfo);
  const formattedSignature = signature.replace(/\n/g, '<br/>');

  const validUrl = isValidUrl(websiteUrl) ? websiteUrl : '#';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${subject || 'New Website Available in Portal'}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">

  <!-- Outer wrapper table -->
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; width: 100%; margin: 0; padding: 32px 12px;">
    <tr>
      <td align="center" style="padding: 0;">
        
        <!-- Main Email Container Card -->
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
          
          <!-- Header Banner (Emerald Factory Gradient) -->
          <tr>
            <td style="background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); background-color: #064e3b; padding: 32px 28px; text-align: center;">
              
              <!-- Tag Pill -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 12px auto;">
                <tr>
                  <td style="background-color: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 9999px; padding: 4px 14px; font-size: 11px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.8px;">
                    &#10024; New Portal Announcement
                  </td>
                </tr>
              </table>

              <!-- Factory Name & Title -->
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.3px; line-height: 1.3;">
                ${factoryName}
              </h1>
              <p style="margin: 0; font-size: 12px; font-weight: 500; color: #a7f3d0; letter-spacing: 0.3px;">
                Centralized Enterprise Workspace & Gateway
              </p>
            </td>
          </tr>

          <!-- Body Content Area -->
          <tr>
            <td style="padding: 32px 30px 24px 30px;">
              
              <!-- Greeting -->
              <p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #0f172a;">
                ${resolvedGreeting}
              </p>

              <!-- Main Message -->
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.65; color: #334155;">
                ${resolvedMainMessage || 'A new enterprise web application is now active on your centralized workspace.'}
              </p>

              <!-- Portal Feature Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 24px; background-color: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px;">
                <tr>
                  <td style="padding: 24px 20px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 6px;">
                      Integrated Web Application
                    </div>
                    <div style="font-size: 20px; font-weight: 800; color: #065f46; margin-bottom: 16px;">
                      ${portalName || 'Enterprise Web Application'}
                    </div>

                    <!-- CTA Button -->
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto;">
                      <tr>
                        <td align="center" style="background-color: #059669; border-radius: 10px;">
                          <a href="${validUrl}" target="_blank" style="display: inline-block; padding: 13px 32px; font-size: 14px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 10px; background-color: #059669; border: 1px solid #047857; letter-spacing: 0.2px;">
                            ${ctaLabel || 'Launch Portal Now'} &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>

                    <div style="font-size: 11px; color: #64748b; margin-top: 14px; font-family: Consolas, 'Courier New', monospace; word-break: break-all;">
                      ${websiteUrl}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Additional Information Section (if provided) -->
              ${cleanAdditionalInfo ? `
              <div style="margin-bottom: 24px; padding: 18px 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                <div style="font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">
                  &#128221; Additional Information & Guidelines
                </div>
                <div style="font-size: 13px; line-height: 1.6; color: #475569;">
                  ${cleanAdditionalInfo}
                </div>
              </div>` : ''}

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 24px; background-color: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 4px;">
                <tr>
                  <td style="padding: 12px 16px; font-size: 12px; color: #1e40af; line-height: 1.5;">
                    &#128274; <strong>Security & Single-Sign-On:</strong> You can launch this application directly from your portal dashboard. Credentials are encrypted using client-side AES-256-GCM vault security.
                  </td>
                </tr>
              </table>

              <!-- Sign-off & Signature -->
              <div style="margin-top: 28px; padding-top: 18px; border-top: 1px solid #e2e8f0; font-size: 13px; line-height: 1.6; color: #475569;">
                <p style="margin: 0 0 4px 0; font-weight: 600; color: #0f172a;">With regards,</p>
                <p style="margin: 0; font-weight: 500; color: #334155;">
                  ${formattedSignature}
                </p>
              </div>

            </td>
          </tr>

          <!-- Footer Area -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 28px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #475569;">
                ${factoryShort} &bull; Enterprise IT Department
              </p>
              <p style="margin: 0 0 6px 0; font-size: 11px; color: #94a3b8; line-height: 1.4;">
                Rajaramnagar, Post: Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra - 415414
              </p>
              <p style="margin: 0; font-size: 10px; color: #94a3b8; line-height: 1.4;">
                This is an automated administrative notification sent to authorized RBPSSK personnel. Do not reply to this email.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;
}

/**
 * Send Test Email (Strictly to requested address with safety checks)
 */
async function sendTestEmail({ testEmail, templateData, initiatedBy = 'admin' }) {
  if (!isValidEmail(testEmail)) {
    throw new Error(`Invalid test email address: "${testEmail}"`);
  }

  const transporter = createTransporter();
  const html = generateAnnouncementEmailHtml({
    ...templateData,
    recipientName: 'Test Recipient',
    subject: `[TEST] ${templateData.subject || 'Portal Announcement'}`
  });

  const fromAddress = process.env.SMTP_FROM || `"${process.env.SMTP_FROM_NAME || 'RBPSSK Enterprise Portal'}" <${process.env.SMTP_USER}>`;

  const info = await transporter.sendMail({
    from: fromAddress,
    replyTo: process.env.SMTP_REPLY_TO || undefined,
    to: testEmail.trim(),
    subject: `[TEST] ${templateData.subject || 'Portal Announcement'}`,
    html
  });

  // Audit log
  const db = await mongoDb.getDb();
  await db.collection('email_delivery_logs').insertOne({
    id: 'test_announcement_' + uuidv4().slice(0, 8),
    type: 'announcement_test',
    subject: templateData.subject,
    recipientEmail: testEmail.trim(),
    recipientName: 'Test Recipient',
    status: 'SENT',
    messageId: info.messageId,
    initiatedBy,
    sentAt: new Date().toISOString()
  });

  return {
    success: true,
    message: `Test email successfully sent to ${testEmail}`,
    messageId: info.messageId
  };
}

/**
 * Send Announcement Email to Multiple Users with Separate 1-to-1 Dispatch
 * CRITICAL: Never exposes recipient email addresses to other recipients!
 */
async function sendAnnouncementEmail({
  templateData,
  recipients = [],
  initiatedBy = 'admin'
}) {
  if (!Array.isArray(recipients) || recipients.length === 0) {
    throw new Error('At least one valid recipient is required');
  }

  // Validate required template fields
  if (!templateData.subject || !templateData.subject.trim()) {
    throw new Error('Email subject is required');
  }
  if (!templateData.portalName || !templateData.portalName.trim()) {
    throw new Error('Portal name is required');
  }
  if (!templateData.websiteUrl || !isValidUrl(templateData.websiteUrl)) {
    throw new Error('A valid Website URL (http:// or https://) is required');
  }

  const transporter = createTransporter();
  const fromAddress = process.env.SMTP_FROM || `"${process.env.SMTP_FROM_NAME || 'RBPSSK Enterprise Portal'}" <${process.env.SMTP_USER}>`;
  const db = await mongoDb.getDb();

  const results = {
    total: recipients.length,
    sentCount: 0,
    failedCount: 0,
    dispatches: []
  };

  for (const r of recipients) {
    const email = typeof r === 'string' ? r.trim() : (r.email ? r.email.trim() : '');
    const name = typeof r === 'object' && r.name ? r.name.trim() : email.split('@')[0];

    if (!isValidEmail(email)) {
      results.failedCount++;
      results.dispatches.push({ email, name, status: 'FAILED', error: 'Invalid email syntax' });
      continue;
    }

    try {
      // Generate personalized HTML for each individual recipient
      const html = generateAnnouncementEmailHtml({
        ...templateData,
        recipientName: name
      });

      // Individual envelope dispatch: 1-to-1 send guarantees complete recipient confidentiality
      const info = await transporter.sendMail({
        from: fromAddress,
        replyTo: process.env.SMTP_REPLY_TO || undefined,
        to: email, // Sole recipient in TO header!
        subject: templateData.subject,
        html
      });

      results.sentCount++;
      results.dispatches.push({ email, name, status: 'SENT', messageId: info.messageId });

      // Audit log entry in MongoDB
      await db.collection('email_delivery_logs').insertOne({
        id: 'announcement_' + uuidv4().slice(0, 8),
        type: 'portal_announcement',
        portalName: templateData.portalName,
        websiteUrl: templateData.websiteUrl,
        subject: templateData.subject,
        recipientEmail: email,
        recipientName: name,
        status: 'SENT',
        messageId: info.messageId,
        initiatedBy,
        sentAt: new Date().toISOString()
      });
    } catch (err) {
      results.failedCount++;
      results.dispatches.push({ email, name, status: 'FAILED', error: err.message });
      
      await db.collection('email_delivery_logs').insertOne({
        id: 'announcement_' + uuidv4().slice(0, 8),
        type: 'portal_announcement',
        portalName: templateData.portalName,
        websiteUrl: templateData.websiteUrl,
        subject: templateData.subject,
        recipientEmail: email,
        recipientName: name,
        status: 'FAILED',
        error: err.message,
        initiatedBy,
        sentAt: new Date().toISOString()
      });
    }
  }

  return results;
}

module.exports = {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  generateAnnouncementEmailHtml,
  sendTestEmail,
  sendAnnouncementEmail,
  isValidUrl,
  isValidEmail,
  sanitizeHtmlContent
};
