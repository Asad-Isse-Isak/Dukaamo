'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

export function DataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: string[][];
}) {
  return (
    <div className="dk-card" style={{ overflowX: 'auto' }}>
      <table className="dk-table">
        <thead>
          <tr>
            {columns.map((column, colIdx) => (
              <th key={`${column}-${colIdx}`}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr key={`row-${rowIdx}`}>
              {row.map((cell, cellIdx) => (
                <td key={`cell-${rowIdx}-${cellIdx}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  page,
  pages,
  onPage,
  previousLabel = 'Previous',
  nextLabel = 'Next',
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  previousLabel?: string;
  nextLabel?: string;
}) {
  return (
    <nav aria-label="Pagination" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <button
        type="button"
        className="dk-page-btn"
        aria-label={previousLabel}
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      {Array.from({ length: pages }, (_, index) => {
        const number = index + 1;
        return (
          <button
            key={number}
            type="button"
            className="dk-page-btn"
            aria-current={number === page ? 'page' : undefined}
            onClick={() => onPage(number)}
          >
            {number}
          </button>
        );
      })}
      <button
        type="button"
        className="dk-page-btn"
        aria-label={nextLabel}
        disabled={page >= pages}
        onClick={() => onPage(Math.min(pages, page + 1))}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}

export function FilterChips({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value?: string;
  onChange?: (id: string) => void;
}) {
  const [internal, setInternal] = useState(options[0]?.id);
  const active = value ?? internal;

  return (
    <div className="dk-tabs" role="listbox" aria-label="Filters">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="option"
          className="dk-tab"
          aria-selected={active === option.id}
          onClick={() => {
            setInternal(option.id);
            onChange?.(option.id);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  return (
    <div>
      <div className="dk-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="dk-tab"
            role="tab"
            aria-selected={tab.id === active}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" style={{ color: '#0F172A', marginTop: 12, fontSize: 14 }}>
        {current?.content}
      </div>
    </div>
  );
}

export function Menu({
  label,
  items,
  onSelect,
}: {
  label: string;
  items: string[];
  onSelect?: (item: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="dk-dropdown">
      <button
        type="button"
        className="dk-btn dk-btn-secondary"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div className="dk-dropdown-panel" role="menu">
          {items.map((item) => (
            <button
              key={item}
              type="button"
              role="menuitem"
              className="dk-btn dk-btn-ghost dk-btn-sm"
              style={{ justifyContent: 'flex-start', width: '100%' }}
              onClick={() => {
                onSelect?.(item);
                setOpen(false);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
