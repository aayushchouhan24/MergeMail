require('dotenv').config();
const express = require('express');
const path = require('path');
const multer = require('multer');
const nodemailer = require('nodemailer');

// MergeMail: one HTML template + one CSV = one personalised mail per row.
// SMTP login comes from the form (so anyone can use it as a tool); .env is only a fallback for self-hosting.
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

app.use(express.static(path.join(__dirname, 'public')));

// Small CSV parser: handles quoted fields with commas and "" escapes.
function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) {
            if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') q = false;
            else cell += c;
        } else if (c === '"') q = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); rows.push(row); row = []; cell = '';
        } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const [head = [], ...body] = rows.filter((r) => r.some((x) => x.trim()));
    return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])));
}
const fill = (s, rec) => Object.keys(rec).reduce((o, k) => o.replace(new RegExp(`{{\\s*${k.replace(/\W/g, '\\$&')}\\s*}}`, 'gi'), rec[k]), s);

app.post(['/send', '/api/send'], upload.fields([{ name: 'template', maxCount: 1 }, { name: 'csvData', maxCount: 1 }]), async (req, res) => {
    const b = req.body || {};
    const user = b.smtpUser || process.env.EMAIL_USER;
    const pass = b.smtpPass || process.env.EMAIL_APP_PASSWORD;
    if (!user || !pass) return res.status(400).json({ success: false, message: 'Add your SMTP email and app password.' });
    const tf = req.files?.template?.[0], cf = req.files?.csvData?.[0];
    if (!tf || !cf) return res.status(400).json({ success: false, message: 'Pick a template and a CSV.' });

    const template = tf.buffer.toString('utf8');
    const rows = parseCsv(cf.buffer.toString('utf8')).filter((r) => r.email);
    if (!rows.length) return res.status(400).json({ success: false, message: 'The CSV needs an "email" column with at least one row.' });

    const host = b.smtpHost || 'smtp.gmail.com';
    const port = Number(b.smtpPort) || 465;
    const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    try {
        await transporter.verify();
    } catch (err) {
        return res.status(401).json({ success: false, message: 'SMTP login failed: ' + err.message });
    }

    const senderName = b.senderName || process.env.FROM_NAME || 'MergeMail';
    const subject = b.subject || 'Hello {{name}}';
    const useCsvSubject = b.useCsvSubject === 'on';
    const failed = [];
    let sent = 0;
    for (const r of rows) {
        try {
            await transporter.sendMail({
                from: `"${senderName}" <${user}>`,
                to: r.email,
                subject: fill(useCsvSubject && r.subject ? r.subject : subject, r),
                html: fill(template, r),
            });
            sent++;
        } catch (err) {
            failed.push(`${r.email}: ${err.message}`);
        }
    }
    transporter.close();
    res.json({ success: sent > 0, message: `Sent ${sent} of ${rows.length} mails.`, failed });
});

module.exports = app;
if (require.main === module) {
    const port = process.env.PORT || 3000;
    app.listen(port, () => console.log(`MergeMail on http://localhost:${port}`));
}
