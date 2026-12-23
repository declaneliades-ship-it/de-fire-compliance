import { Resend } from 'resend';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { name, email, phone, postcode, organisation, sector, doors, service, message, source, estimatedPrice, attribution } = req.body || {};

  // --- Validation ---
  if (!name || typeof name !== 'string' || name.trim().length < 1) {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }

  const sanitise = (val) => (typeof val === 'string' ? val.trim().slice(0, 1000) : '');

  const row = {
    name: sanitise(name),
    email: sanitise(email),
    phone: sanitise(phone),
    postcode: sanitise(postcode),
    organisation: sanitise(organisation),
    sector: sanitise(sector),
    doors: sanitise(doors),
    service: sanitise(service),
    message: typeof message === 'string' ? message.trim().slice(0, 5000) : '',
    source: sanitise(source),
  };
  const attr = attribution && typeof attribution === 'object' ? attribution : {};
  const leadSource = {
    channel: sanitise(attr.channel) || 'Unknown',
    landingPage: sanitise(attr.landing_page),
    referrer: sanitise(attr.referrer),
    campaign: sanitise(attr.campaign),
    term: sanitise(attr.term),
    gclid: sanitise(attr.gclid),
  };

  // --- Send emails via Resend ---
  const resend = new Resend(process.env.RESEND_API_KEY);
  const adminEmail = process.env.ADMIN_EMAIL || 'info@defirecompliance.co.uk';

  const sectorLabel = row.sector ? row.sector.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not specified';
  const serviceLabel = row.service ? row.service.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not specified';

  const isChecklist = row.service === 'fire-compliance-checklist';

  // Admin notification: this email is the only record of the lead, so fail if it doesn't send
  try {
    const { error: adminError } = await resend.emails.send({
      from: 'DE Fire Compliance <noreply@defirecompliance.co.uk>',
      to: adminEmail,
      replyTo: row.email,
      subject: isChecklist ? `Checklist download: ${row.name}` : `New Enquiry: ${row.name} — ${serviceLabel}`,
      html: `
        <h2 style="margin:0 0 16px">New Enquiry</h2>
        <table style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Name</td><td style="padding:6px 0">${escapeHtml(row.name)}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Email</td><td style="padding:6px 0"><a href="mailto:${escapeHtml(row.email)}">${escapeHtml(row.email)}</a></td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Phone</td><td style="padding:6px 0"><a href="tel:${escapeHtml(row.phone)}">${escapeHtml(row.phone)}</a></td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Organisation</td><td style="padding:6px 0">${escapeHtml(row.organisation || '—')}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Sector</td><td style="padding:6px 0">${escapeHtml(sectorLabel)}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Postcode</td><td style="padding:6px 0">${escapeHtml(row.postcode || '—')}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Approx Doors</td><td style="padding:6px 0">${escapeHtml(row.doors || '—')}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Service</td><td style="padding:6px 0">${escapeHtml(serviceLabel)}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Source Page</td><td style="padding:6px 0">${escapeHtml(row.source || '/')}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Lead Source</td><td style="padding:6px 0">${escapeHtml(leadSource.channel)}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">First Page Visited</td><td style="padding:6px 0">${escapeHtml(leadSource.landingPage || '—')}</td></tr>
          ${leadSource.campaign || leadSource.term ? `<tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Campaign / Term</td><td style="padding:6px 0">${escapeHtml([leadSource.campaign, leadSource.term].filter(Boolean).join(' / '))}</td></tr>` : ''}
          ${leadSource.gclid ? `<tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Google Click ID</td><td style="padding:6px 0;font-size:11px;color:#94a3b8">${escapeHtml(leadSource.gclid)}</td></tr>` : ''}
          ${estimatedPrice ? `<tr><td style="padding:6px 16px 6px 0;font-weight:bold;color:#64748b">Estimated Price</td><td style="padding:6px 0;font-size:16px;font-weight:700;color:#059669">${escapeHtml(estimatedPrice)}</td></tr>` : ''}
        </table>
        ${row.message ? `<h3 style="margin:20px 0 8px">Message</h3><p style="white-space:pre-wrap;font-size:14px;color:#1e293b">${escapeHtml(row.message)}</p>` : ''}
      `,
    });
    if (adminError) throw adminError;
  } catch (emailErr) {
    console.error('Admin email error:', JSON.stringify(emailErr));
    return res.status(500).json({ error: 'Could not send enquiry' });
  }

  // User confirmation
  try {
    const { error: userError } = await resend.emails.send({
      from: 'DE Fire Compliance <noreply@defirecompliance.co.uk>',
      replyTo: 'info@defirecompliance.co.uk',
      to: row.email,
      subject: isChecklist ? 'Your fire compliance checklist — DE Fire Compliance' : 'Thank you for your enquiry — DE Fire Compliance',
      html: isChecklist ? checklistEmail(row.name) : `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1e293b">
          <h2 style="color:#b91c1c;margin-bottom:8px">Thank You, ${escapeHtml(row.name)}</h2>
          ${estimatedPrice ? `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 20px;margin:16px 0;text-align:center"><p style="margin:0 0 4px;font-size:13px;color:#6b7280">Your estimated project cost</p><p style="margin:0;font-size:28px;font-weight:700;color:#059669">${escapeHtml(estimatedPrice)}</p><p style="margin:4px 0 0;font-size:12px;color:#9ca3af">Final price confirmed after a brief site discussion</p></div>` : ''}
          <p style="font-size:15px;line-height:1.7;color:#475569">We've received your quote request and will be in touch within <strong>24 hours</strong> with a full written quote${estimatedPrice ? ' confirming this estimate' : ''} and a <strong>sample inspection report</strong> so you can see exactly what our deliverables look like.</p>
          ${estimatedPrice ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px 20px;margin:16px 0"><p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#1e293b">What affects the final price?</p><ul style="margin:0;padding:0 0 0 18px;font-size:13px;color:#64748b;line-height:1.8"><li>Number and distribution of doors across floors</li><li>Site access arrangements (keys, fobs, occupied units)</li><li>Building layout and complexity</li><li>Whether doors are in communal or private areas</li><li>Multi-site programme discounts for larger portfolios</li></ul></div>` : ''}
          ${row.message && row.message.includes('Callback requested: Yes') ? '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 18px;margin:16px 0"><p style="margin:0;font-size:14px;color:#15803d"><strong>&#9742; Callback requested</strong> &mdash; we will call you within 24 hours to walk through your quote and answer any questions.</p></div>' : ''}
          <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 18px;margin:16px 0"><p style="margin:0 0 4px;font-size:14px;font-weight:600;color:#b91c1c">Free on-site sample inspection</p><p style="margin:0;font-size:13px;color:#64748b;line-height:1.6">We offer a free, no-obligation sample inspection of up to 5 fire doors so you can see exactly how we work before committing. Just reply to this email or mention it when we speak.</p></div>
          <p style="font-size:14px;color:#475569;margin-top:20px"><strong>Most clients at this stage book a quick call</strong> to confirm details and lock in a date. Just reply to this email and we&rsquo;ll arrange a time.</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">
          <p style="font-size:14px;color:#475569">Email: <strong><a href="mailto:info@defirecompliance.co.uk" style="color:#b91c1c">info@defirecompliance.co.uk</a></strong></p>
          <p style="font-size:13px;color:#94a3b8;margin-top:24px">DE Fire Compliance — Fire door inspections, compartmentation surveys, and compliance support. Chartered-led reports.<br>A trading name of DE Site Solutions Ltd. Company number: 16474802.</p>
        </div>
      `,
    });
    if (userError) throw userError;
  } catch (emailErr) {
    console.error('User confirmation email error:', JSON.stringify(emailErr));
    // Non-blocking — the lead has already reached the admin inbox
  }

  return res.status(200).json({ success: true });
}

function checklistEmail(name) {
  return `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1e293b">
      <h2 style="color:#b91c1c;margin-bottom:8px">Your Fire Compliance Checklist</h2>
      <p style="font-size:15px;line-height:1.7;color:#475569">Hi ${escapeHtml(name)}, here&rsquo;s the checklist you requested. It covers fire doors, compartmentation, means of escape, signage and the records you need to keep.</p>
      <p style="margin:24px 0"><a href="https://defirecompliance.co.uk/downloads/fire-compliance-checklist.html" style="background:#b91c1c;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:6px;display:inline-block">Open the Checklist</a></p>
      <p style="font-size:13px;color:#64748b">To save it as a PDF, open it and use your browser&rsquo;s Print &rarr; &ldquo;Save as PDF&rdquo;.</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 18px;margin:24px 0"><p style="margin:0 0 4px;font-size:14px;font-weight:600;color:#b91c1c">Free on-site sample inspection</p><p style="margin:0;font-size:13px;color:#64748b;line-height:1.6">If anything on the checklist looks like a problem, we&rsquo;ll inspect up to 5 fire doors free of charge so you can see how we work. Just reply to this email.</p></div>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">
      <p style="font-size:14px;color:#475569">Email: <strong><a href="mailto:info@defirecompliance.co.uk" style="color:#b91c1c">info@defirecompliance.co.uk</a></strong></p>
      <p style="font-size:13px;color:#94a3b8;margin-top:24px">DE Fire Compliance — Fire door inspections, compartmentation surveys, and compliance support. Chartered-led reports.<br>A trading name of DE Site Solutions Ltd. Company number: 16474802.</p>
    </div>
  `;
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
