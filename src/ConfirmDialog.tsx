import { showBackDialog } from './modal-history.js';
import { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackdropDismiss } from './dialog-dismiss';

export function ConfirmDialog({title, message, confirmLabel, onConfirm, onCancel}:{
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const messageId = useId();
  const backdrop = useBackdropDismiss(onCancel);
  // Close before React removes the element, or the browser cannot restore focus.
  useLayoutEffect(() => {
    const element = dialog.current!;
    showBackDialog(element);
    cancel.current?.focus({preventScroll:true});
    return () => { element.close(); };
  }, []);
  return createPortal(
    <dialog ref={dialog} className="settings-dialog confirmation-dialog" aria-labelledby={heading}
      aria-describedby={messageId} onCancel={event => { event.preventDefault(); onCancel(); }} {...backdrop}>
      <header className="settings-dialog-header">
        <h2 id={heading}>{title}</h2>
        <button className="icon-button" type="button" aria-label="Close confirmation" onClick={onCancel}><X size={21}/></button>
      </header>
      <p id={messageId}>{message}</p>
      <div className="dialog-actions">
        <button className="secondary" type="button" ref={cancel} onClick={onCancel}>Cancel</button>
        <button className="primary" type="button" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>, document.body);
}
