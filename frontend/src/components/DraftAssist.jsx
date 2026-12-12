import { useState } from 'react';
import axios from 'axios';
import Icon from './Icon';

export default function DraftAssist({ onUse, disabled, hasMessage }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function generate() {
    if (!prompt.trim() || pending || disabled) return;
    if (hasMessage && !window.confirm('Replace the current subject and message with a generated draft?')) return;
    setPending(true); setError('');
    try {
      const { data } = await axios.post('/api/ai/write', { task: prompt.trim() });
      if (!data.email?.subject || !data.email?.body) throw new Error('The draft was incomplete. Try again.');
      onUse(data.email); setOpen(false); setPrompt('');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'The draft could not be prepared.');
    } finally { setPending(false); }
  }
  return <div className="draft-assist">
    <button type="button" className="mail-button plain" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="assistant" size={16}/>Draft with Assistant</button>
    {open && <div className="assist-field"><label>What would you like to write?<textarea value={prompt} rows={2} maxLength={4000} onChange={e => setPrompt(e.target.value)} placeholder="Ask for a project update by Friday…" /></label>
      {error && <p role="alert" className="mail-error">{error}</p>}
      <button type="button" className="mail-button secondary" disabled={!prompt.trim() || pending || disabled} onClick={generate}>{pending ? 'Writing…' : 'Generate draft'}</button>
    </div>}
  </div>;
}
