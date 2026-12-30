'use client';

import type { ReactNode } from 'react';
import { useRef } from 'react';
import { Button } from './button';

export function Dialog({
  title,
  children,
  triggerLabel,
  closeLabel = 'Close',
}: {
  title: string;
  children: ReactNode;
  triggerLabel: string;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog
        ref={ref}
        className="dk-dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => {
          if (event.target === ref.current) ref.current?.close();
        }}
      >
        <h2 style={{ marginTop: 0, color: '#0F172A', fontSize: 18 }}>{title}</h2>
        <div style={{ color: '#475569', fontSize: 14, lineHeight: 1.5 }}>{children}</div>
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="ghost" onClick={() => ref.current?.close()}>
            {closeLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  triggerLabel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  triggerLabel?: string;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="danger" onClick={() => ref.current?.showModal()}>
        {triggerLabel ?? title}
      </Button>
      <dialog
        ref={ref}
        className="dk-dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => {
          if (event.target === ref.current) ref.current?.close();
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>{title}</h2>
        <p style={{ color: '#64748B', fontSize: 14, lineHeight: 1.5 }}>{body}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
          <Button variant="secondary" onClick={() => ref.current?.close()}>
            {cancelLabel}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm();
              ref.current?.close();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}

export function Drawer({
  title,
  children,
  triggerLabel,
  closeLabel = 'Close',
}: {
  title: string;
  children: ReactNode;
  triggerLabel: string;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog
        ref={ref}
        className="dk-dialog dk-drawer"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => {
          if (event.target === ref.current) ref.current?.close();
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
          <Button variant="ghost" size="sm" onClick={() => ref.current?.close()}>
            {closeLabel}
          </Button>
        </div>
        <div style={{ color: '#475569', fontSize: 14, lineHeight: 1.5 }}>{children}</div>
      </dialog>
    </>
  );
}
