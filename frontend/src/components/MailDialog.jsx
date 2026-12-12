import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';

export default function MailDialog({ title, onClose, children, wide = false, extra }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className={`mail-dialog ${wide ? 'wide' : ''}`} ref={ref} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="dialog-frame">
        <header className="dialog-heading">
          <h2 id={titleId}>{title}</h2>
          {extra}
          <button className="quiet-icon" onClick={onClose} aria-label={`Close ${title}`}><Icon name="close" /></button>
        </header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  );
}
