'use client';

import { Search, Upload } from 'lucide-react';
import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';

type FieldProps = {
  label: string;
  error?: string;
  helperText?: string;
  id: string;
};

export function TextField({
  label,
  error,
  helperText,
  id,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = error ? `${id}-error` : helperText ? `${id}-help` : undefined;
  return (
    <label className="dk-field" htmlFor={id}>
      <span className="dk-label">{label}</span>
      <input
        id={id}
        className="dk-input"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...props}
      />
      {error ? (
        <span id={`${id}-error`} className="dk-error-text">
          {error}
        </span>
      ) : helperText ? (
        <span id={`${id}-help`} className="dk-helper-text">
          {helperText}
        </span>
      ) : null}
    </label>
  );
}

export function SelectField({
  label,
  error,
  helperText,
  id,
  children,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const describedBy = error ? `${id}-error` : helperText ? `${id}-help` : undefined;
  return (
    <label className="dk-field" htmlFor={id}>
      <span className="dk-label">{label}</span>
      <select
        id={id}
        className="dk-select"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <span id={`${id}-error`} className="dk-error-text">
          {error}
        </span>
      ) : helperText ? (
        <span id={`${id}-help`} className="dk-helper-text">
          {helperText}
        </span>
      ) : null}
    </label>
  );
}

export function SearchBar({
  placeholder,
  value,
  onValueChange,
  onSubmit,
  variant = 'header',
  label = 'Search',
}: {
  placeholder: string;
  value?: string;
  onValueChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  variant?: 'header' | 'inline';
  label?: string;
}) {
  return (
    <form
      className="dk-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const input = event.currentTarget.querySelector('input');
        onSubmit?.(input?.value ?? value ?? '');
      }}
    >
      {variant === 'inline' ? <Search size={18} color="#064E3B" aria-hidden="true" /> : null}
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onValueChange?.(event.target.value)}
      />
      {variant === 'header' ? (
        <button type="submit" className="dk-search-submit" aria-label={label}>
          <Search size={17} aria-hidden="true" />
        </button>
      ) : null}
    </form>
  );
}

export function DateField({ label, id, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return <TextField label={label} id={id} type="date" {...props} />;
}

export function UploadField({
  label,
  id,
  accept = 'image/png,image/jpeg,image/webp',
  helperText,
  error,
  onFileSelect,
}: {
  label: string;
  id: string;
  accept?: string;
  helperText?: string;
  error?: string;
  onFileSelect?: (files: FileList | null) => void;
}) {
  return (
    <label className="dk-field" htmlFor={id}>
      <span className="dk-label">{label}</span>
      <span
        className="dk-input"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 12px',
          borderStyle: 'dashed',
          background: '#F8FAFC',
          cursor: 'pointer',
        }}
      >
        <Upload size={16} color="#064E3B" aria-hidden="true" />
        <input
          id={id}
          type="file"
          accept={accept}
          style={{ fontSize: 13, width: '100%' }}
          onChange={(event) => onFileSelect?.(event.target.files)}
        />
      </span>
      {error ? (
        <span className="dk-error-text">{error}</span>
      ) : helperText ? (
        <span className="dk-helper-text">{helperText}</span>
      ) : null}
    </label>
  );
}
