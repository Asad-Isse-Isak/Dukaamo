'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Award, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { BrandDto } from '@dukaamo/types';
import { Button, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminBrandsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<BrandDto | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'brands.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.adminListBrands({ limit: 100 });
      setBrands(res.items);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load brands'));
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
    setName('');
    setSlug('');
    setDescription('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        description: description.trim() || undefined,
      };
      if (editing) {
        await adminApi.adminUpdateBrand(editing.id, payload);
        setNotice(`Brand "${payload.name}" updated.`);
      } else {
        await adminApi.adminCreateBrand(payload);
        setNotice(`Brand "${payload.name}" created.`);
      }
      resetForm();
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to save brand'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(brand: BrandDto) {
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.adminDeleteBrand(brand.id);
      setNotice(`Brand "${brand.name}" deleted.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to delete brand'));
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
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/brands', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">BRAND REGISTRY</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Brands</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Manage verified marketplace brands for catalog filtering.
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
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>brands.manage</code>
          </div>
        ) : (
          <div className="dk-admin-split">
            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>{editing ? `Edit: ${editing.name}` : 'Add Brand'}</h2>
              <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10 }}>
                <TextField id="brand-name" label="Brand Name" value={name} onChange={(e) => setName(e.target.value)} required />
                <TextField id="brand-slug" label="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated if empty" />
                <TextField id="brand-desc" label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button type="submit" variant="primary" size="sm" disabled={saving}>
                    <Plus size={14} aria-hidden="true" /> {editing ? 'Update' : 'Create'}
                  </Button>
                  {editing ? <Button type="button" variant="secondary" size="sm" onClick={resetForm}>Cancel</Button> : null}
                </div>
              </form>
            </section>

            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>All Brands ({brands.length})</h2>
              {loading ? (
                <Skeleton height={180} />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="dk-table" style={{ width: '100%' }}>
                    <thead>
                      <tr><th>Name</th><th>Slug</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {brands.map((b) => (
                        <tr key={b.id}>
                          <td style={{ fontWeight: 700 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <Award size={14} color="#0E5A43" aria-hidden="true" /> {b.name}
                            </span>
                          </td>
                          <td><code>{b.slug}</code></td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <Button variant="secondary" size="sm" onClick={() => { setEditing(b); setName(b.name); setSlug(b.slug); setDescription(b.description ?? ''); }}>
                                Edit
                              </Button>
                              <Button variant="danger" size="sm" onClick={() => void handleDelete(b)}>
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
