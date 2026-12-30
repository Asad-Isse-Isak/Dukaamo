'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { FolderTree, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { CategoryDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminCategoriesPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameSo, setNameSo] = useState('');
  const [slug, setSlug] = useState('');
  const [parentId, setParentId] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'categories.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.adminListCategories({ limit: 100 });
      setCategories(res.items);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load categories'));
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  function resetForm() {
    setEditing(null);
    setNameEn('');
    setNameSo('');
    setSlug('');
    setParentId('');
    setDescription('');
    setSortOrder('0');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const payload = {
        nameEn: nameEn.trim(),
        nameSo: nameSo.trim() || nameEn.trim(),
        slug: slug.trim() || undefined,
        parentId: parentId || undefined,
        description: description.trim() || undefined,
        sortOrder: Number(sortOrder) || 0,
      };
      if (editing) {
        await adminApi.adminUpdateCategory(editing.id, payload);
        setNotice(`Category "${payload.nameEn}" updated.`);
      } else {
        await adminApi.adminCreateCategory(payload);
        setNotice(`Category "${payload.nameEn}" created.`);
      }
      resetForm();
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to save category'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: CategoryDto) {
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.adminDeleteCategory(cat.id);
      setNotice(`Category "${cat.nameEn}" deleted.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to delete category'));
    }
  }

  if (authLoading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/categories', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">CATALOG TAXONOMY</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Categories</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Create and maintain bilingual (EN / SO) marketplace categories.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </Button>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canManage ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>categories.manage</code>
          </div>
        ) : (
          <div className="dk-admin-split">
            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>{editing ? `Edit: ${editing.nameEn}` : 'Add Category'}</h2>
              <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10 }}>
                <TextField id="cat-en" label="Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
                <TextField id="cat-so" label="Name (Somali)" value={nameSo} onChange={(e) => setNameSo(e.target.value)} placeholder="Optional" />
                <TextField id="cat-slug" label="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated if empty" />
                <SelectField id="cat-parent" label="Parent Category" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                  <option value="">None (top-level)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameEn}</option>
                  ))}
                </SelectField>
                <TextField id="cat-desc" label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
                <TextField id="cat-sort" label="Sort Order" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button type="submit" variant="primary" size="sm" disabled={saving}>
                    <Plus size={14} aria-hidden="true" /> {editing ? 'Update' : 'Create'}
                  </Button>
                  {editing ? <Button type="button" variant="secondary" size="sm" onClick={resetForm}>Cancel</Button> : null}
                </div>
              </form>
            </section>

            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>All Categories ({categories.length})</h2>
              {loading ? (
                <Skeleton height={180} />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="dk-table" style={{ width: '100%' }}>
                    <thead>
                      <tr><th>English</th><th>Somali</th><th>Slug</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {categories.map((c) => (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 700 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <FolderTree size={14} color="#0E5A43" aria-hidden="true" /> {c.nameEn}
                            </span>
                          </td>
                          <td>{c.nameSo}</td>
                          <td><code>{c.slug}</code></td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <Button variant="secondary" size="sm" onClick={() => { setEditing(c); setNameEn(c.nameEn); setNameSo(c.nameSo); setSlug(c.slug); setParentId(c.parentId ?? ''); setDescription(c.description ?? ''); setSortOrder(String(c.sortOrder ?? 0)); }}>
                                Edit
                              </Button>
                              <Button variant="danger" size="sm" onClick={() => void handleDelete(c)}>
                                <Trash2 size={13} aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
