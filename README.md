# MergeMail

One HTML template + one CSV = one personalised mail per row. Every `{{column}}` in the template and the subject is filled from that row, then sent through your own SMTP account (Gmail app password by default).

- **Preview** builds every mail in the browser, nothing sent.
- **Send** posts the files and your SMTP login to `/send`; the login is used for that request only and never stored.
- The CSV needs an `email` column. A `subject` column can override the subject per row.

Built first for Not Your College event winner mails.

## Run

```bash
npm install
npm start   # http://localhost:3000
```

Self-hosting: put `EMAIL_USER`, `EMAIL_APP_PASSWORD` and `FROM_NAME` in `.env` to use them when the form fields are empty.

By [Aayush Chouhan](https://github.com/aayushchouhan24)
