# Hawk Mail

Hawk Mail is a shared mailbox app for registered users. A friend signs up with an email address, verifies it, and can send messages to your registered address inside Hawk Mail. Both inboxes use the same database. The app does not deliver ordinary messages to an external Gmail or Outlook inbox.

## Open and share

On the host laptop, open PowerShell in this directory and run `.\start-mail.ps1 -Share`. It prints the current HTTPS link. Share that link with your testers. The app also runs locally at [127.0.0.1:3001](http://127.0.0.1:3001). Keep the laptop awake and online. The temporary Cloudflare address can change when the tunnel restarts.

## Verify a new account

1. The visitor opens **Create an account**, enters their username, email and password, then requests a verification code.
2. With manual delivery, double-click **verify-email.cmd** on the host laptop. Enter the address that requested verification. Your default mail app opens an addressed draft. Send it to that same inbox. The six-digit code is valid for ten minutes and works once.
3. The visitor enters the code to finish signup. Returning users sign in with their email and password. The browser can remember the email and offer to save the password in its password manager. Each session expires after 30 minutes.

For automatic delivery, configure a verified sender in Resend, then set `RESEND_API_KEY` and `MAIL_FROM` in `backend/.env` and restart the backend. An existing account from an older version verifies its address the next time it signs in. There is no universal test password or publicly readable code.

## Storage and backups

Local MongoDB binds to loopback port 27028 and stores accounts, mail, tasks, and local file bytes in `.runtime/data`. Clearing a browser cache leaves the mailbox intact. Each local attachment may be up to 8 MB, with up to ten per message. The original S3 upload paths are available when configured. Text in an open, unsent compose window lasts for the current page session.

Run `node mail-database.cjs backup` to create a compressed archive in `.runtime/backups`. To protect against laptop loss, copy a backup to a private second drive. Backups contain private mail and password hashes. `node mail-database.cjs restore "C:\path\to\backup.jsonl.gz"` restores into a separate local database and prints its name.

Keep `backend/.env` and `.runtime/database-auth.json` private. Groq uses `GROQ_API_KEY` on the backend and defaults to `openai/gpt-oss-120b`. AI actions send the selected text to Groq. The chat-shared key should be rotated in Groq and replaced locally.

## Start on a fresh Windows installation

Use Node.js 22.12 or later and 64-bit Windows. Run from this directory:

```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd run build --prefix frontend
.\install-mail-runtime.ps1
```

Create `backend/.env` with a random `JWT_SECRET` of at least 32 characters. Use `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` in your private terminal to generate one. Set `PORT=3001` and optionally configure Groq or automatic verification email. Run `.\start-mail.ps1` for local use, or add `-Share` for an HTTPS test link. The launcher provisions a dedicated MongoDB application user. It leaves other MongoDB installations alone.

## Move to Atlas later

Before switching, stop mail writes and take a backup. Migrate and verify the existing database and indexes using MongoDB Database Tools, including the stored files collection. Set the Atlas **connection string** for a dedicated database user in `backend/.env` as `MONGODB_URL` and restart the app. Changing the connection string alone starts reading the destination database. It does not transfer local records. The bundled backup archive is for the local restore helper and uses a different format from mongodump.

## Existing features

Compose, reply, search, filter unread mail, view sent messages, upload and download files, edit profiles, and create, edit, complete and delete tasks. Caffeena can summarize messages, draft replies, extract tasks, draft mail from instructions and improve wording. Voice input and read-aloud depend on browser support.
