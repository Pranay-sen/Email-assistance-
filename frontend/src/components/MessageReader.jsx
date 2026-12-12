import { useEffect, useState } from 'react';
import axios from 'axios';
import Icon from './Icon';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function MessageReader({ mail, sent, personLabel, onBack, onDelete, onReply, onSummary,
  onExtract, onGenerate, onDownload }) {
  const [pending, setPending] = useState('');
  const [thread, setThread] = useState([]);
  const [threadError, setThreadError] = useState(false);
  const [expanded, setExpanded] = useState({});
  const threadId = mail.threadId || mail._id;

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const { data } = await axios.get('/api/mail/thread/' + threadId, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setThread(data.mails);
          setThreadError(false);
        }
      } catch {
        if (!controller.signal.aborted) setThreadError(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [threadId]);

  async function run(label, action, message) {
    setPending(message._id + label);
    try { await action(message); } finally { setPending(''); }
  }

  const messages = thread.length ? thread : [mail];
  return <article className="message-reader">
    <div className="reader-tools">
      <button className="mail-button plain" onClick={onBack}><Icon name="back" size={17} />{sent ? 'Sent' : 'Inbox'}</button>
    </div>
    <h1>{messages[0].subject.replace(/^(re:\s*)+/i, '') || messages[0].subject}</h1>
    {threadError && <p role="status">Conversation could not refresh. Retrying…</p>}
    <div className="thread-stack">
      {messages.map((message, index) => {
        const name = personLabel(message.sender);
        const open = expanded[message._id] ?? index === messages.length - 1;
        const preview = message.body.replace(/\s+/g, ' ').trim();
        return <section className="thread-card" key={message._id}>
          <button className="thread-toggle" aria-expanded={open} aria-controls={'message-' + message._id}
            onClick={() => setExpanded(state => ({ ...state, [message._id]: !open }))}>
            {message.sender?.avatarUrl ? <img src={message.sender.avatarUrl} className="person-mark" alt="" />
              : <span className="person-mark" aria-hidden="true">{name[0]}</span>}
            <span className="thread-sender"><strong>{name}</strong>
              <span>{open ? message.sender?.email : preview}</span>
            </span>
            <time dateTime={message.createdAt}>{dateFormat.format(new Date(message.createdAt))}</time>
            <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          </button>
          <div id={'message-' + message._id} hidden={!open} className="thread-content">
            <details className="thread-meta">
              <summary>To {message.recipient?.email || personLabel(message.recipient)}</summary>
              <p>From: {message.sender?.email}</p>
              <p>To: {message.recipient?.email}</p>
              <p>Subject: {message.subject}</p>
              <p>Date: {dateFormat.format(new Date(message.createdAt))}</p>
              {message.replyTo && <p>Reply in this conversation</p>}
            </details>
            <div className="message-body">{message.body}</div>
            {message.attachments?.length > 0 && <section className="reader-files"><h2>Attachments</h2>
              {message.attachments.map(file => <button className="mail-button secondary attachment-name" key={file._id}
                onClick={() => onDownload(message._id, file._id)}><Icon name="attachment" size={16} />{file.name}</button>)}
            </section>}
            <div className="reader-actions">
              <button className="mail-button primary" onClick={() => onReply(message)}><Icon name="reply" size={16} />Reply</button>
              {[['Summarize','file',onSummary],['Extract tasks','tasks',onExtract],['Suggest reply','assistant',onGenerate]].map(([label, icon, action]) =>
                <button className="mail-button secondary" key={label} disabled={Boolean(pending)}
                  onClick={() => run(label, action, message)}><Icon name={icon} size={16} />{pending === message._id + label ? 'Working…' : label}</button>)}
              <button className="quiet-icon danger" title="Delete message" aria-label="Delete message"
                onClick={() => onDelete(message)}><Icon name="trash" size={18} /></button>
            </div>
          </div>
        </section>;
      })}
    </div>
  </article>;
}
