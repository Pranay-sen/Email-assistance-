import { useEffect, useState } from 'react';
import axios from 'axios';
import Icon from './Icon';
import MailDialog from './MailDialog';

const emptyTask = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: '' };

function taskFields(task) {
  return task ? {
    title: task.title,
    description: task.description || '',
    priority: task.priority || 'medium',
    dueDate: task.dueDate?.slice(0, 10) || '',
    assignedTo: task.assignedTo || '',
  } : { ...emptyTask };
}

export default function TaskPanel({ onClose, onChange, startNew, initialTask }) {
  const [completed, setCompleted] = useState(false);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(() => startNew || initialTask ? taskFields(initialTask) : null);
  const [editId, setEditId] = useState(initialTask?._id || null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    axios.get(completed ? '/api/tasks/completed' : '/api/tasks', { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setItems(response.data.tasks); })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Tasks could not be loaded.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [completed, revision]);

  async function change(operation) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await operation();
      setForm(null); setRevision(v => v + 1); await onChange();
    } catch (err) {
      setError(err.response?.data?.message || 'Your change could not be saved.');
    } finally { setBusy(false); }
  }
  function save(event) {
    event.preventDefault();
    const value = { ...form, title: form.title.trim(), description: form.description.trim() || form.title.trim(), dueDate: form.dueDate || null, assignedTo: form.assignedTo.trim() || null };
    if (!value.title) { setError('Enter a task title.'); return; }
    change(() => editId ? axios.put(`/api/tasks/${editId}`, value) : axios.post('/api/tasks', value));
  }
  function edit(task) {
    setError('');
    setEditId(task?._id || null);
    setForm(taskFields(task));
  }
  const field = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  return <MailDialog title="Tasks" onClose={onClose} wide>
    {error && <p className="mail-error" role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Retry list</button></p>}
    {form ? <form className="workspace-form" onSubmit={save}>
      <h3>{editId ? 'Edit task' : 'New task'}</h3>
      <label>Title<input required maxLength={200} autoFocus value={form.title} onChange={e => field('title', e.target.value)} /></label>
      <label>Details<textarea value={form.description} rows={3} maxLength={4000} onChange={e => field('description', e.target.value)} /></label>
      <div className="fields-pair"><label>Priority<select value={form.priority} onChange={e => field('priority', e.target.value)}>
        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
        <label>Due date<input type="date" value={form.dueDate} onChange={e => field('dueDate', e.target.value)} /></label></div>
      <label>Assigned to<input value={form.assignedTo} maxLength={120} onChange={e => field('assignedTo', e.target.value)} /></label>
      <div className="dialog-actions"><button type="button" className="mail-button secondary" disabled={busy} onClick={() => setForm(null)}>Cancel</button>
        <button className="mail-button primary" disabled={busy}>{busy ? 'Saving…' : 'Save task'}</button></div>
    </form> : <>
      <div className="task-toolbar"><div className="folder-tabs">
        <button className={!completed ? 'on' : ''} onClick={() => setCompleted(false)} aria-pressed={!completed}>Active</button>
        <button className={completed ? 'on' : ''} onClick={() => setCompleted(true)} aria-pressed={completed}>Completed</button>
      </div><button className="mail-button secondary" onClick={() => edit(null)}><Icon name="plus" size={16} />New task</button></div>
      {loading ? <p className="quiet-state" role="status">Loading tasks…</p> :
        !items.length && !error ? <div className="quiet-state"><Icon name="tasks" size={27} /><h3>{completed ? 'No completed tasks yet' : 'No active tasks'}</h3>
          <p>{completed ? 'Completed tasks will appear here.' : 'Create a task here or extract one from a message.'}</p></div> :
        items.map(task => <article className="task-entry" key={task._id}>
          {!completed && <button className="task-check" disabled={busy} aria-label={`Complete ${task.title}`} title="Mark complete" onClick={() => change(() => axios.put(`/api/tasks/${task._id}/complete`))}><Icon name="check" size={15} /></button>}
          <div className="task-copy"><h3>{task.title}</h3>{task.description !== task.title && <p>{task.description}</p>}
            <div className="task-facts"><span>{task.priority} priority</span>{task.dueDate && <span>Due {new Date(task.dueDate.slice(0,10) + 'T12:00:00').toLocaleDateString()}</span>}
              {task.assignedTo && <span>{task.assignedTo}</span>}</div>
          </div>
          {!completed && <button className="quiet-icon" aria-label={`Edit ${task.title}`} title="Edit task" disabled={busy} onClick={() => edit(task)}><Icon name="edit" size={16} /></button>}
          <button className="quiet-icon danger" disabled={busy} aria-label={`Delete ${task.title}`} title="Delete task" onClick={() => {
            if (window.confirm('Permanently delete this task?')) change(() => axios.delete(`/api/tasks/${task._id}`));
          }}><Icon name="trash" size={16} /></button>
        </article>)}
    </>}
  </MailDialog>;
}
