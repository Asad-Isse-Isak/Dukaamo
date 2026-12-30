'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { Menu as MenuIcon, X } from 'lucide-react';
import { Logo } from './logo';

export function TopNav({
  links,
  leading,
  action,
}: {
  links: { href: string; label: string; current?: boolean }[];
  leading?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <nav className="dk-nav" aria-label="Primary">
      <div
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          display: 'flex',
          gap: 20,
          alignItems: 'center',
          padding: '10px 24px',
          overflowX: 'auto',
        }}
      >
        {leading}
        {links.map((link) => (
          <a
            key={link.href + link.label}
            href={link.href}
            aria-current={link.current ? 'page' : undefined}
          >
            {link.label}
          </a>
        ))}
        {action ? <span style={{ marginLeft: 'auto', flexShrink: 0 }}>{action}</span> : null}
      </div>
    </nav>
  );
}

export function Sidebar({
  title,
  items,
  footer,
}: {
  title: string;
  items: { href: string; label: string; icon?: ReactNode; current?: boolean }[];
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div
        className="dk-sidebar-toggle"
        style={{
          padding: '12px 16px',
          background: '#064E3B',
          color: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
        }}
      >
        <Logo inverted size="sm" showTagline={false} />
        <button
          type="button"
          className="dk-btn dk-btn-sm dk-btn-accent"
          aria-expanded={open}
          aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? <X size={16} aria-hidden="true" /> : <MenuIcon size={16} aria-hidden="true" />}
          <span>{title}</span>
        </button>
      </div>
      <aside className="dk-sidebar" data-open={open ? 'true' : 'false'} aria-label={title}>
        <Logo inverted size="sm" />
        <p style={{ margin: '10px 12px 12px', fontSize: 12, fontWeight: 600, color: '#A7F3D0', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          {title}
        </p>
        {items.map((item) => (
          <a key={item.href + item.label} href={item.href} aria-current={item.current ? 'page' : undefined}>
            {item.icon}
            <span>{item.label}</span>
          </a>
        ))}
        {footer ? <div style={{ marginTop: 'auto', paddingTop: 16 }}>{footer}</div> : null}
      </aside>
    </div>
  );
}

export function BottomNav({
  items,
}: {
  items: { href: string; label: string; icon?: ReactNode; badge?: number; current?: boolean }[];
}) {
  return (
    <nav className="dk-bottom-nav" aria-label="Mobile">
      {items.map((item) => (
        <a
          key={item.href + item.label}
          href={item.href}
          aria-current={item.current ? 'page' : undefined}
          style={{
            color: item.current ? '#064E3B' : '#64748B',
          }}
        >
          {item.icon}
          <span>{item.label}</span>
          {typeof item.badge === 'number' && item.badge > 0 ? (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: 6,
                minWidth: 16,
                height: 16,
                borderRadius: 999,
                background: '#DC2626',
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: 700,
                display: 'grid',
                placeItems: 'center',
                padding: '0 4px',
              }}
            >
              {item.badge}
            </span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="dk-crumbs" aria-label="Breadcrumb">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {item.href ? <a href={item.href}>{item.label}</a> : <span style={{ color: '#0F172A', fontWeight: 600 }}>{item.label}</span>}
          {index < items.length - 1 ? <span aria-hidden="true"> / </span> : null}
        </span>
      ))}
    </nav>
  );
}
