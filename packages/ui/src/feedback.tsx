'use client';

import { useState } from 'react';
import { AlertCircle, Inbox, X } from 'lucide-react';
import { Button } from './button';

export function Skeleton({
  height = 16,
  width = '100%',
  variant = 'rect',
}: {
  height?: number;
  width?: number | string;
  variant?: 'rect' | 'circle' | 'text';
}) {
  const borderRadius = variant === 'circle' ? 999 : variant === 'text' ? 6 : undefined;
  return (
    <div
      className="dk-skeleton"
      style={{ height, width, borderRadius }}
      aria-hidden="true"
    />
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="dk-card" style={{ padding: 32, textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 8 }} role="status">
      <span
        style={{
          width: 44,
          height: 44,
          borderRadius: 999,
          background: '#F0FDF4',
          color: '#064E3B',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <Inbox size={20} aria-hidden="true" />
      </span>
      <h2 style={{ margin: 0, fontSize: 18, color: '#0F172A' }}>{title}</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#64748B' }}>{body}</p>
    </div>
  );
}

export function ErrorState({
  title,
  body,
  retryLabel,
  onRetry,
}: {
  title: string;
  body: string;
  retryLabel: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="dk-card"
      style={{ padding: 32, textAlign: 'center', borderColor: '#FECACA', display: 'grid', justifyItems: 'center', gap: 10 }}
      role="alert"
    >
      <span
        style={{
          width: 44,
          height: 44,
          borderRadius: 999,
          background: '#FEF2F2',
          color: '#DC2626',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <AlertCircle size={20} aria-hidden="true" />
      </span>
      <h2 style={{ margin: 0, fontSize: 18, color: '#DC2626' }}>{title}</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#64748B' }}>{body}</p>
      {onRetry ? (
        <Button variant="primary" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function Toast({
  message,
  tone = 'info',
  onClose,
}: {
  message: string;
  tone?: 'info' | 'success' | 'error';
  onClose: () => void;
}) {
  const toneClass =
    tone === 'success' ? 'dk-toast dk-toast-success' : tone === 'error' ? 'dk-toast dk-toast-error' : 'dk-toast';
  return (
    <div className={toneClass} role="status">
      <span style={{ fontSize: 14, fontWeight: 500 }}>{message}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={onClose}
        style={{
          background: 'transparent',
          color: 'white',
          border: 0,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
        }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast() {
  const [state, setState] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  return {
    message: state?.message ?? null,
    tone: state?.tone ?? 'info',
    show: (message: string, tone: 'info' | 'success' | 'error' = 'info') => setState({ message, tone }),
    clear: () => setState(null),
  };
}
