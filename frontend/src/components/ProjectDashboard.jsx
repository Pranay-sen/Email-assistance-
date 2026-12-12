import { useState } from 'react';
import './ProjectDashboard.css';

// English summaries of the project conversation. Keep account details and credentials out.
const conversation = [
  ['Mailbox design', 'Give my project a clean Gmail- or Outlook-style frontend. Keep the backend features accessible.', 'The mailbox has Inbox and Sent folders, a search field, an unread filter, a composer and a message reader. Tasks and Assistant open from the sidebar.'],
  ['Local storage', 'Keep the database on my laptop for now. I may provide a MongoDB Atlas connection later.', 'Accounts, messages, tasks and attachment data use local MongoDB. The project includes backup and restore commands. An Atlas migration is still pending.'],
  ['Sign-in', 'Verify real email addresses, support password autofill and expire the login cookie after 30 minutes.', 'Signup requires a code sent to the supplied address. The sign-in form supports browser autofill and the session lasts 30 minutes.'],
  ['Verification email', 'Where does the code go? Which email address do I enter, and what do I do if the code does not arrive?', 'Enter the inbox you can access on the registration form, request a code and enter the six digits from the verification email. Each code is valid for ten minutes. Receipt of the missing message was never confirmed.'],
  ['Sender and branding', 'Set up verification email through my Gmail account and remove extra branding such as Hawk from the interface.', 'Gmail delivery support was added for verification. The mailbox uses Mail as its display name. Internal project identifiers still use the older name.'],
  ['Sharing the site', 'Host the site again and give me a link I can share with a friend.', 'The share launcher exposes the local web app through an HTTPS tunnel. Registered users can exchange messages inside the app while the laptop and tunnel are online.'],
  ['Task sidebar', 'Show my to-do list on the right so I can manage work alongside email.', 'The mailbox includes a task sidebar with controls to add, edit and manage tasks.'],
  ['AI drafting error', 'Fix the assistant. Generating a draft for “Hi” gives me an error.', 'The screenshot showed “Error writing email”. The composer has a draft assistant backed by the Groq integration. A successful response to that exact prompt is unconfirmed.'],
  ['Conversation view', 'Keep replies to the same message together. Show earlier messages collapsed above the latest one, with details available like Gmail.', 'Replies carry a thread ID. The mailbox groups matching messages and the reader lets you expand earlier messages within the conversation.'],
  ['Attachment size', 'Can I send attachments? Is 8 MB the maximum, and can you increase it?', 'The original documented local limit was 8 MB. The attachment picker now accepts files up to 500 MiB each.'],
  ['Large-file delivery', 'Allow 100 MB files and go up to 500 MB. Upload in chunks and give the recipient one complete file.', 'The local upload path stores large files in 10 MiB chunks. The recipient downloads them as a single attachment.'],
  ['Teammate handoff', 'Give me a ZIP that my teammate can merge into the older project.', 'A source archive named email-assistance-merge.zip was created. It predates the upload-speed, notification, launcher and dashboard changes.'],
  ['Upload speed', 'Uploads feel slow. Speed them up.', 'The uploader sends up to three chunks concurrently and shows upload progress. Actual throughput depends on the connection.'],
  ['Incoming mail', 'Notify me when new mail arrives and update the inbox without flicker.', 'While the app is visible it checks the inbox every five seconds. New unread messages trigger an in-app notification and the list updates in place.'],
  ['Restart after shutdown', 'How do I host the project after turning my laptop back on? Make a Windows start file.', 'Double-click Start Mail.bat in the project folder. It runs the share launcher, starts or reuses the local services and prints the public address.'],
  ['Share-link lifetime', 'Will the site stay online, and will the link always be the same?', 'The same address works while its quick tunnel is running. Restarting the tunnel can generate a new address.'],
  ['Project dashboard', 'Put a dashboard in the sidebar. Translate my prompts into English, show each outcome and reconstruct prompts for the original code.', 'Dashboard opens from Workspace. You can search the English prompts and outcomes or switch to the entries reconstructed from source.'],
];

// These are retrospective prompts based on observable code, not historical quotations.
const reconstructed = [
  ['Message analysis', 'Summarize an email and identify its action items, deadline and priority.', 'The message assistance panel displays a summary and available analysis fields.', 'frontend/src/components/MainApp.jsx'],
  ['Suggested replies', 'Draft a professional reply to the selected email and let me edit it before sending.', 'The reader offers reply generation. Use this reply copies the suggestion into the composer.', 'frontend/src/components/MessageReader.jsx'],
  ['Extract tasks', 'Turn action items in an email into tasks I can track.', 'The AI tasks route saves extracted items with a title, priority, available due date and source message ID.', 'backend/routes/ai.js'],
  ['Profile settings', 'Let users personalize their mailbox profile.', 'Account settings includes a profile photo, display name, company and bio.', 'frontend/src/components/MainApp.jsx'],
  ['Voice assistance', 'Let me dictate a question and hear the assistant read its answer.', 'Assistant supports speech recognition and text-to-speech when the browser provides them.', 'frontend/src/components/MainApp.jsx'],
];

export default function ProjectDashboard() {
  const [source, setSource] = useState(false);
  const [query, setQuery] = useState('');
  const entries = source ? reconstructed : conversation;
  const visible = entries.filter(row => row.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="project-dashboard">
    <h1>Project dashboard</h1>
    <p>{source ? 'Prompts reconstructed from the existing code, with the file behind each outcome.' : 'English summaries of your requests and what happened. Related follow-ups are grouped together.'}</p>
    <div className="project-controls">
      <div className="folder-tabs">{['Chat prompts', 'Reconstructed prompts'].map((label, i) =>
        <button key={label} className={source === Boolean(i) ? 'on' : ''} aria-pressed={source === Boolean(i)} onClick={() => setSource(Boolean(i))}>{label}</button>)}</div>
      <input type="search" aria-label="Search prompts and outcomes" placeholder="Search prompts and outcomes" value={query} onChange={e => setQuery(e.target.value)} />
    </div>
    <p role="status">{visible.length} {visible.length === 1 ? 'prompt' : 'prompts'}</p>
    {visible.map(([title, prompt, outcome, file]) => <article key={title}>
      <h2>{title}</h2><blockquote>{prompt}</blockquote>
      <p><strong>Outcome</strong> {outcome}</p>{file && <code>{file}</code>}
    </article>)}
    {!visible.length && <button className="mail-button secondary" onClick={() => setQuery('')}>Clear search</button>}
  </section>;
}
