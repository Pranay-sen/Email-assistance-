import { useRef, useState, useEffect } from 'react';
import Brand from './Brand';
import Icon from './Icon';
import ProjectDashboard from './ProjectDashboard';

function formatDate(date) {
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return '';
  const today = new Date();
  return value.toDateString() === today.toDateString()
    ? value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : value.toLocaleDateString([], { month: 'short', day: 'numeric', ...(value.getFullYear() !== today.getFullYear() && { year: 'numeric' }) });
}

function NavItem({ icon, label, count, selected, onClick }) {
  return <button className={`rail-link ${selected ? 'selected' : ''}`} onClick={onClick} aria-current={selected ? 'page' : undefined}>
    <Icon name={icon} size={19} /><span>{label}</span>{count > 0 && <span className="rail-count">{count}</span>}
  </button>;
}

function EmptyMail({ folder, filtered, onReset, onCompose }) {
  return <section className="empty-mail">
    <div className="empty-post" aria-hidden="true">
      <div className="paper-behind" /><div className="paper-front"><i /><b /><b /><b /></div>
      <div className="envelope-front" />
    </div>
    <h2>{filtered ? 'No matching messages' : folder === 'sent' ? 'Your sent mail starts here' : 'Your inbox is ready'}</h2>
    <p>{filtered ? 'Try a different search or clear your filters.' : folder === 'sent'
      ? 'Messages you send from Mail will appear here.' : 'Messages from other Mail users will appear here.'}</p>
    <button className="mail-button secondary" onClick={filtered ? onReset : onCompose}>
      <Icon name={filtered ? 'filter' : 'compose'} size={16} />{filtered ? 'Clear filters' : 'Compose a message'}
    </button>
  </section>;
}

export default function Mailbox({ user, folder, mails, unreadCount, taskCount, hasDraft, composing, reading,
  onNavigate, onCompose, onTasks, onAssistant, onProfile, onLogout, onRefresh, onRead, personLabel,
  loading, error, children, todoSidebar }) {
  const [search, setSearch] = useState('');
  const [unread, setUnread] = useState(false);
  const [menu, setMenu] = useState(false);
  const searchRef = useRef(null);
  const menuRef = useRef(null);
  const toggleRef = useRef(null);
  const dashboard = folder === 'dashboard';
  const folderLabel = dashboard ? 'Dashboard' : folder === 'sent' ? 'Sent' : 'Inbox';
  const userLabel = user?.nickname || user?.username || user?.email || 'Account';
  const title = composing ? 'New message' : reading ? 'Message' : folderLabel;
  const query = search.trim().toLocaleLowerCase();
  const matches = mails.filter(mail => {
    if (folder === 'inbox' && unread && mail.isRead) return false;
    const person = folder === 'inbox' ? mail.sender : mail.recipient;
    return !query || [personLabel(person), person?.email, mail.subject, mail.body, ...(mail.attachments || []).map(f => f.name)]
      .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(query));
  });
  const groups = new Map();
  for (const mail of matches) {
    const key = mail.threadId || mail._id;
    if (!groups.has(key)) groups.set(key, { ...mail, count: 0 });
    groups.get(key).count++;
  }
  const visible = Array.from(groups.values());
  function navigate(next) {
    setSearch(''); setUnread(false); setMenu(false); onNavigate(next);
  }
  useEffect(() => {
    function shortcut(event) {
      const editable = event.target.closest('input,textarea,[contenteditable="true"]');
      if (event.key === '/' && !editable && !document.querySelector('dialog[open]') && !composing && !reading) {
        event.preventDefault(); searchRef.current?.focus();
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [composing, reading]);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector('button')?.focus();
    function onKey(event) {
      if (event.key === 'Escape') {
        setMenu(false); toggleRef.current?.focus();
      }
      if (event.key === 'Tab') {
        const items = [...menuRef.current.querySelectorAll('button')];
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault(); items.at(-1).focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault(); items[0].focus();
        }
      }
    }
    const media = matchMedia('(min-width: 761px)');
    function onWiden() { if (media.matches) setMenu(false); }
    media.addEventListener('change', onWiden);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); media.removeEventListener('change', onWiden); };
  }, [menu]);
  return <div className="mail-shell">
    {menu && <div className="rail-shade" aria-hidden="true" onClick={() => { setMenu(false); toggleRef.current?.focus(); }} />}
    <aside id="mail-rail" ref={menuRef} className={`mail-rail ${menu ? 'open' : ''}`} aria-label="Mailbox navigation"
      role={menu ? 'dialog' : undefined} aria-modal={menu || undefined}>
      <div className="rail-brand"><Brand /><button className="quiet-icon mobile-only" aria-label="Close menu" onClick={() => { setMenu(false); toggleRef.current?.focus(); }}><Icon name="close" /></button></div>
      <button className="mail-button primary rail-compose" onClick={() => { setMenu(false); onCompose(); }}><Icon name="compose" size={18} />Compose</button>
      <nav aria-label="Folders" className="rail-group"><h2>Mailbox</h2>
        <NavItem icon="inbox" label="Inbox" count={unreadCount} selected={folder === 'inbox' && !composing} onClick={() => navigate('inbox')} />
        <NavItem icon="send" label="Sent" selected={folder === 'sent' && !composing} onClick={() => navigate('sent')} />
        {hasDraft && <NavItem icon="file" label="Current draft" selected={composing} onClick={() => { setMenu(false); onCompose(); }} />}
      </nav>
      <nav aria-label="Tools" className="rail-group"><h2>Workspace</h2>
        <NavItem icon="file" label="Dashboard" selected={dashboard && !composing && !reading} onClick={() => navigate('dashboard')} />
        <NavItem icon="tasks" label="Tasks" count={taskCount} onClick={() => { setMenu(false); onTasks(); }} />
        <NavItem icon="assistant" label="Assistant" onClick={() => { setMenu(false); onAssistant(); }} />
      </nav>
      <footer className="rail-footer">
        <button className="account-info" onClick={() => { setMenu(false); onProfile(); }} title="Account settings">
          {user?.avatarUrl ? <img className="person-mark" alt="" src={user.avatarUrl} /> : <span className="person-mark">{userLabel[0].toUpperCase()}</span>}
          <span><strong>{userLabel}</strong><small>{user?.email}</small></span>
        </button>
        <button className="quiet-icon" title="Sign out" aria-label="Sign out" onClick={onLogout}><Icon name="logout" size={18}/></button>
      </footer>
    </aside>
    <main className="mail-main">
      <header className="mail-top">
        <button ref={toggleRef} className="quiet-icon mobile-only" aria-label="Open navigation" aria-controls="mail-rail" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button>
        <div className="mail-crumb"><Icon name="mail" size={17}/><span>Mail</span><i>/</i><strong>{title}</strong></div>
        <div className="mail-top-tools">{!dashboard && !composing && !reading && <label className="mail-search"><Icon name="search" size={17} />
          <input ref={searchRef} aria-label={`Search ${folderLabel}`} placeholder={`Search ${folderLabel.toLowerCase()}`} type="search" value={search} onChange={e => setSearch(e.target.value)} />
          {!search && <kbd aria-hidden="true">/</kbd>}
        </label>}</div>
      </header>
      <section className="mail-workarea">
        {composing || reading ? children : dashboard ? <ProjectDashboard /> : <>
          <div className="mail-titlebar">
            <div><p className="mail-date">{new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric'}).format(new Date())}</p><h1>{folderLabel}</h1></div>
            <button className="mail-button secondary refresh-mail" onClick={onRefresh} disabled={loading} aria-label="Refresh messages"><Icon name="refresh" size={16}/><span>Refresh</span></button>
          </div>
          <div className="mail-filters"><div className="folder-tabs">
            <button className={!unread || folder === 'sent' ? 'on' : ''} onClick={() => setUnread(false)} aria-pressed={!unread || folder === 'sent'}>All messages</button>
            {folder === 'inbox' && <button className={unread ? 'on' : ''} onClick={() => setUnread(true)} aria-pressed={unread}>Unread{unreadCount > 0 && <span>{unreadCount}</span>}</button>}
          </div><span className="message-count">{visible.length} {visible.length === 1 ? 'message' : 'messages'}</span></div>
          {error && <p className="mail-error" role="alert">{error} <button onClick={onRefresh}>Retry</button></p>}
          {loading && !mails.length ? <p className="mail-progress" role="status">Loading messages…</p> :
            !visible.length && !error ? <EmptyMail folder={folder} filtered={Boolean(query || unread && folder === 'inbox')} onReset={() => { setSearch(''); setUnread(false); }} onCompose={onCompose} /> :
            visible.length > 0 && <div className="mail-rows"><div className="row-head" aria-hidden="true"><span>{folder === 'sent' ? 'Recipient' : 'Sender'}</span><span>Message</span><span>Date</span></div>
              {visible.map(mail => {
                const person = folder === 'inbox' ? mail.sender : mail.recipient;
                const name = personLabel(person);
                const isNew = folder === 'inbox' && !mail.isRead;
                return <button key={mail._id} className={`message-row ${isNew ? 'unread' : ''}`} onClick={() => onRead(mail)}>
                  <span className="row-person">{person?.avatarUrl ? <img className="list-avatar" src={person.avatarUrl} alt="" /> :
                    <span className={`list-avatar tint-${name.charCodeAt(0) % 4}`}>{name[0]?.toUpperCase()}</span>}
                    <span>{name}</span></span>
                  <span className="row-message"><strong>{isNew && <i aria-label="Unread" />}{mail.subject}{mail.count > 1 && <small> ({mail.count})</small>}</strong><span>{mail.body}</span></span>
                  <span className="row-date">{mail.attachments?.length > 0 && <Icon name="attachment" size={14}/>}<time dateTime={mail.createdAt}>{formatDate(mail.createdAt)}</time></span>
                </button>;
              })}
            </div>}
        </>}
      </section>
    </main>
    {todoSidebar}
  </div>;
}
