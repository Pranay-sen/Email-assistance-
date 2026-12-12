import { useState } from 'react';
import axios from 'axios';
import Icon from './Icon';

const priorityOrder = { high: 0, medium: 1, low: 2 };

export default function TodoSidebar({ tasks, loading, error, onReload, onAdd, onEdit, onManage }) {
  const [pending, setPending] = useState(null);
  const [actionError, setActionError] = useState('');
  const orderedTasks = [...tasks].sort((a, b) =>
    (a.dueDate || '9999').slice(0, 10).localeCompare((b.dueDate || '9999').slice(0, 10)) ||
    (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3)
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  async function complete(task) {
    setPending(task._id);
    setActionError('');
    try {
      await axios.put('/api/tasks/' + task._id + '/complete');
      await onReload();
    } catch {
      setActionError('Could not complete the task. Try again.');
    } finally {
      setPending(null);
    }
  }

  return <aside className="todo-sidebar" aria-labelledby="todo-heading">
    <header className="todo-heading">
      <div>
        <h2 id="todo-heading">To-do</h2>
        <p>{loading ? 'Loading tasks…' : `${tasks.length} open`}</p>
      </div>
      <button className="mail-button secondary" onClick={onAdd}>
        <Icon name="plus" size={16} /> New task
      </button>
    </header>
    {error && <p className="mail-error" role="alert">Could not load tasks. <button onClick={onReload}>Retry</button></p>}
    {actionError && <p role="alert" className="mail-error">{actionError}</p>}
    {!loading && !error && !tasks.length && <p className="todo-empty">No open tasks. Add one here or extract tasks from a message.</p>}
    <ul className="todo-items">
      {orderedTasks.map(task => {
        const due = task.dueDate ? new Date(task.dueDate.slice(0, 10) + 'T00:00:00') : null;
        return <li className="task-entry" key={task._id}>
          <button className="task-check" disabled={pending !== null} onClick={() => complete(task)}
            aria-label={`Complete ${task.title}`} title="Mark complete">
            <Icon name="check" size={15} />
          </button>
          <div className="task-copy">
            <h3>{task.title}</h3>
            <div className="task-facts">
              {due && <span className={due < today ? 'todo-overdue' : undefined}>
                {due < today ? 'Overdue' : 'Due'} {due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: due.getFullYear() === today.getFullYear() ? undefined : 'numeric' })}
              </span>}
              {task.priority && <span className={task.priority === 'high' ? 'todo-high' : undefined}>{task.priority} priority</span>}
              {task.assignedTo && <span>{task.assignedTo}</span>}
            </div>
          </div>
          <button className="quiet-icon" onClick={() => onEdit(task)} disabled={pending !== null}
            aria-label={`Edit ${task.title}`} title="Edit task">
            <Icon name="edit" size={16} />
          </button>
        </li>;
      })}
    </ul>
    <button className="mail-button plain todo-manage" onClick={onManage}>
      <Icon name="tasks" size={16} /> Manage tasks
    </button>
  </aside>;
}
