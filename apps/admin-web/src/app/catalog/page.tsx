'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  Package,
  Plus,
  ShieldAlert,
  Store,
  Tags,
  XCircle,
} from 'lucide-react';
import type {
  AccessControlSummary,
  BrandDto,
  CategoryDto,
  ProductStatus,
  ProductSummaryDto,
  SellerProductDetailDto,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';

type Tab = 'moderation' | 'categories' | 'brands';

const REVIEW_STATUSES: ProductStatus[] = ['PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'REJECTED', 'PAUSED', 'OUT_OF_STOCK', 'ARCHIVED', 'DRAFT'];

export default function AdminCatalogPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [tab, setTab] = useState<Tab>('moderation');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Moderation
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<ProductStatus | ''>('PENDING_REVIEW');
  const [search, setSearch] = useState('');
  const [moderationNotes, setModerationNotes] = useState<Record<string, string>>({});
  const [selectedProduct, setSelectedProduct] = useState<SellerProductDetailDto | null>(null);

  // Categories
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameSo, setCatNameSo] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catParentId, setCatParentId] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [editingCategory, setEditingCategory] = useState<CategoryDto | null>(null);

  // Brands
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [brandName, setBrandName] = useState('');
  const [brandSlug, setBrandSlug] = useState('');
  const [brandDescription, setBrandDescription] = useState('');
  const [brandVerified, setBrandVerified] = useState(false);
  const [editingBrand, setEditingBrand] = useState<BrandDto | null>(null);
  const [saving, setSaving] = useState(false);

  const canModerate = hasPermission(access, 'products.moderate');
  const canManageCategories = hasPermission(access, 'categories.manage');
  const canManageBrands = hasPermission(access, 'brands.manage');

  const loadModeration = useCallback(async () => {
    try {
      const res = await adminApi.adminListCatalogProducts({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 50,
      });
      setProducts(res.items);
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load product moderation queue'));
    }
  }, [statusFilter, search]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await adminApi.adminListCategories({ limit: 100 });
      setCategories(res.items);
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load categories'));
    }
  }, []);

  const loadBrands = useCallback(async () => {
    try {
      const res = await adminApi.adminListBrands({ limit: 100 });
      setBrands(res.items);
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load brands'));
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setLoading(false);
      return;
    }
    const tasks: Promise<unknown>[] = [];
    if (hasPermission(accessRes, 'products.moderate')) tasks.push(loadModeration());
    if (hasPermission(accessRes, 'categories.manage')) tasks.push(loadCategories());
    if (hasPermission(accessRes, 'brands.manage')) tasks.push(loadBrands());
    await Promise.allSettled(tasks);
    setLoading(false);
  }, [loadModeration, loadCategories, loadBrands]);

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (canModerate && tab === 'moderation') {
      void loadModeration();
    }
  }, [tab, canModerate, loadModeration]);

  // Default to the first permitted tab.
  useEffect(() => {
    if (!access) return;
    if (tab === 'moderation' && !canModerate && canManageCategories) setTab('categories');
    else if (tab === 'categories' && !canManageCategories && canManageBrands) setTab('brands');
  }, [access, tab, canModerate, canManageCategories, canManageBrands]);

  async function handleModerate(productId: string, decision: 'APPROVE' | 'REJECT') {
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await adminApi.adminModerateProduct(productId, {
        decision,
        ...(moderationNotes[productId]?.trim() ? { note: moderationNotes[productId].trim() } : {}),
      });
      setNotice(`Product "${updated.name}" ${decision === 'APPROVE' ? 'approved' : 'rejected'} (${updated.status}).`);
      await loadModeration();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to apply moderation decision'));
    }
  }

  async function handleForceStatus(productId: string, status: 'PUBLISHED' | 'PAUSED' | 'ARCHIVED') {
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await adminApi.adminUpdateProductStatus(productId, {
        status,
        reason: `Admin force-set status to ${status}`,
      });
      setNotice(`Product "${updated.name}" force-set to ${updated.status}.`);
      await loadModeration();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to update product status'));
    }
  }

  async function handleViewProduct(productId: string) {
    setErrorMessage(null);
    try {
      setSelectedProduct(await adminApi.adminGetCatalogProduct(productId));
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load product details'));
    }
  }

  function resetCategoryForm() {
    setCatNameEn('');
    setCatNameSo('');
    setCatSlug('');
    setCatParentId('');
    setCatDescription('');
    setCatSortOrder('0');
    setEditingCategory(null);
  }

  async function handleSaveCategory() {
    if (!catNameEn.trim() || !catNameSo.trim()) {
      setErrorMessage('Both English and Somali category names are required.');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const payload = {
        nameEn: catNameEn.trim(),
        nameSo: catNameSo.trim(),
        ...(catSlug.trim() ? { slug: catSlug.trim() } : {}),
        ...(catParentId ? { parentId: catParentId } : {}),
        ...(catDescription.trim() ? { description: catDescription.trim() } : {}),
        sortOrder: Number(catSortOrder) || 0,
      };
      if (editingCategory) {
        const updated = await adminApi.adminUpdateCategory(editingCategory.id, payload);
        setNotice(`Category "${updated.nameEn}" updated.`);
      } else {
        const created = await adminApi.adminCreateCategory(payload);
        setNotice(`Category "${created.nameEn}" created.`);
      }
      resetCategoryForm();
      await loadCategories();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to save category'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCategory(categoryId: string, name: string) {
    if (!window.confirm(`Delete category "${name}"? Categories with children or active products are protected.`)) return;
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.adminDeleteCategory(categoryId);
      setNotice(`Category "${name}" deleted.`);
      await loadCategories();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to delete category'));
    }
  }

  function resetBrandForm() {
    setBrandName('');
    setBrandSlug('');
    setBrandDescription('');
    setBrandVerified(false);
    setEditingBrand(null);
  }

  async function handleSaveBrand() {
    if (!brandName.trim()) {
      setErrorMessage('Brand name is required.');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const payload = {
        name: brandName.trim(),
        ...(brandSlug.trim() ? { slug: brandSlug.trim() } : {}),
        ...(brandDescription.trim() ? { description: brandDescription.trim() } : {}),
        isVerified: brandVerified,
      };
      if (editingBrand) {
        const updated = await adminApi.adminUpdateBrand(editingBrand.id, payload);
        setNotice(`Brand "${updated.name}" updated.`);
      } else {
        const created = await adminApi.adminCreateBrand(payload);
        setNotice(`Brand "${created.name}" created.`);
      }
      resetBrandForm();
      await loadBrands();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to save brand'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBrand(brandId: string, name: string) {
    if (!window.confirm(`Delete brand "${name}"? Brands currently assigned to products are protected.`)) return;
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.adminDeleteBrand(brandId);
      setNotice(`Brand "${name}" deleted.`);
      await loadBrands();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to delete brand'));
    }
  }

  const sidebarItems = buildAdminNav('/catalog', access);

  const tabs: Array<{ id: Tab; label: string; allowed: boolean }> = [
    { id: 'moderation', label: translate('en', 'moderationQueue'), allowed: canModerate },
    { id: 'categories', label: translate('en', 'categoryManagement'), allowed: canManageCategories },
    { id: 'brands', label: translate('en', 'brandManagement'), allowed: canManageBrands },
  ];

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={sidebarItems} />
      <main style={{ flex: 1, padding: 'clamp(20px, 3vw, 32px)', display: 'grid', gap: 20, alignContent: 'start' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              Catalog Governance
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Moderate product listings, curate categories, and manage brands across the DUKAAMO
              marketplace.
            </p>
          </div>
          <VerifiedBadge label="Catalog Admin" />
        </header>

        {notice ? (
          <div style={{ padding: '12px 16px', borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}
        {errorMessage ? (
          <div role="alert" style={{ padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {loading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : !access ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              Admin Sign-In Required
            </div>
            <Link href="/login" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              {translate('en', 'adminPortalLogin')}
            </Link>
          </div>
        ) : !canModerate && !canManageCategories && !canManageBrands ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {translate('en', 'accessDeniedBody')} Required: <code>products.moderate</code>,{' '}
              <code>categories.manage</code> or <code>brands.manage</code>.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {tabs
                .filter((t) => t.allowed)
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={tab === t.id ? 'dk-btn dk-btn-primary dk-btn-sm' : 'dk-btn dk-btn-secondary dk-btn-sm'}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
            </div>

            {tab === 'moderation' && canModerate ? (
              <section style={{ display: 'grid', gap: 14 }}>
                <div className="dk-card" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
                  <div style={{ minWidth: 200 }}>
                    <SelectField
                      id="mod-status"
                      label={translate('en', 'availabilityLabel')}
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as ProductStatus | '')}
                    >
                      <option value="">All statuses</option>
                      {REVIEW_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div style={{ flex: '1 1 240px', minWidth: 200 }}>
                    <TextField id="mod-search" label={translate('en', 'search')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU" />
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => void loadModeration()}>
                    {translate('en', 'search')}
                  </Button>
                </div>

                {products.length === 0 ? (
                  <div className="dk-card" style={{ padding: 24 }}>
                    <p className="dk-caption" style={{ margin: 0 }}>
                      No products in this moderation view.
                    </p>
                  </div>
                ) : (
                  products.map((product) => (
                    <div key={product.id} className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                          <div className="dk-h3" style={{ margin: 0 }}>
                            {product.name}
                          </div>
                          <div className="dk-caption">
                            {product.category?.nameEn ?? 'Uncategorised'}
                            {product.brand ? ` · ${product.brand.name}` : ''}
                            {product.sku ? ` · ${translate('en', 'skuLabel')} ${product.sku}` : ''}
                          </div>
                        </div>
                        <span className={product.status === 'PUBLISHED' ? 'dk-badge dk-badge-verified' : 'dk-badge dk-badge-wholesale'}>
                          {product.status}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, color: '#334155' }}>
                        <span>
                          <strong>Retail:</strong> {product.currency} {product.retailPrice ?? '—'}
                        </span>
                        <span>
                          <strong>Wholesale:</strong> {product.currency} {product.wholesalePrice ?? '—'}
                        </span>
                        <span>
                          <strong>Available:</strong> {product.availableQty}
                        </span>
                        <span>
                          <strong>Business:</strong> {product.businessId.slice(0, 8)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Button variant="secondary" size="sm" onClick={() => void handleViewProduct(product.id)}>
                          {selectedProduct?.id === product.id ? 'Refresh details' : 'View details'}
                        </Button>
                      </div>

                      {selectedProduct?.id === product.id ? (
                        <div className="dk-card" style={{ padding: 14, display: 'grid', gap: 4 }}>
                          <span className="dk-caption">
                            Images: {selectedProduct.images.length} · Variants: {selectedProduct.variants.length} · Attributes:{' '}
                            {selectedProduct.attributes.length}
                          </span>
                          <span className="dk-caption">
                            Description: {selectedProduct.description ?? selectedProduct.shortDescription ?? '—'}
                          </span>
                          <span className="dk-caption">
                            Tags: {selectedProduct.tags.join(', ') || '—'} · Moderation note:{' '}
                            {selectedProduct.moderationNote ?? '—'}
                          </span>
                        </div>
                      ) : null}

                      <TextField
                        id={`mod-note-${product.id}`}
                        label={translate('en', 'moderationNoteLabel')}
                        value={moderationNotes[product.id] ?? ''}
                        onChange={(e) => setModerationNotes((prev) => ({ ...prev, [product.id]: e.target.value }))}
                        placeholder="Reason or compliance note"
                      />

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Button variant="primary" size="sm" onClick={() => void handleModerate(product.id, 'APPROVE')}>
                          <CheckCircle2 size={14} aria-hidden="true" />
                          {translate('en', 'approveLabel')}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => void handleModerate(product.id, 'REJECT')}>
                          <XCircle size={14} aria-hidden="true" />
                          {translate('en', 'rejectLabel')}
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => void handleForceStatus(product.id, 'PAUSED')}>
                          {translate('en', 'pauseLabel')}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => void handleForceStatus(product.id, 'ARCHIVED')}>
                          {translate('en', 'archiveLabel')}
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            ) : null}

            {tab === 'categories' && canManageCategories ? (
              <section style={{ display: 'grid', gap: 14 }}>
                <div className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Tags size={18} color="#064E3B" aria-hidden="true" />
                    {editingCategory ? `Edit: ${editingCategory.nameEn}` : translate('en', 'newCategory')}
                  </h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <TextField id="c-en" label={translate('en', 'categoryNameEnLabel')} value={catNameEn} onChange={(e) => setCatNameEn(e.target.value)} />
                    <TextField id="c-so" label={translate('en', 'categoryNameSoLabel')} value={catNameSo} onChange={(e) => setCatNameSo(e.target.value)} />
                    <TextField id="c-slug" label="Slug (optional)" value={catSlug} onChange={(e) => setCatSlug(e.target.value)} placeholder="auto-generated" />
                    <SelectField id="c-parent" label={translate('en', 'parentCategoryLabel')} value={catParentId} onChange={(e) => setCatParentId(e.target.value)}>
                      <option value="">{translate('en', 'noneOption')}</option>
                      {categories
                        .filter((c) => c.id !== editingCategory?.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameEn}
                          </option>
                        ))}
                    </SelectField>
                    <TextField id="c-sort" label="Sort order" value={catSortOrder} onChange={(e) => setCatSortOrder(e.target.value)} inputMode="numeric" />
                  </div>
                  <TextField id="c-desc" label={translate('en', 'descriptionLabel')} value={catDescription} onChange={(e) => setCatDescription(e.target.value)} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="primary" size="sm" onClick={() => void handleSaveCategory()} disabled={saving}>
                      {saving ? 'Saving...' : editingCategory ? 'Save Category' : translate('en', 'newCategory')}
                    </Button>
                    {editingCategory ? (
                      <Button variant="secondary" size="sm" onClick={resetCategoryForm}>
                        {translate('en', 'cancel')}
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="dk-card" style={{ padding: 18, display: 'grid', gap: 10 }}>
                  <h2 className="dk-h3" style={{ margin: 0 }}>
                    {translate('en', 'categoryManagement')} ({categories.length})
                  </h2>
                  {categories.length === 0 ? (
                    <p className="dk-caption" style={{ margin: 0 }}>
                      No categories yet.
                    </p>
                  ) : (
                    categories.map((category) => (
                      <div
                        key={category.id}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: '10px 0', borderBottom: '1px solid #E2E8F0' }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {category.nameEn} <span className="dk-caption">/ {category.nameSo}</span>
                          </div>
                          <div className="dk-caption">
                            {category.slug}
                            {category.parentId ? ' · child' : ' · top-level'} ·{' '}
                            {category.isActive ? translate('en', 'activeLabel') : translate('en', 'inactiveLabel')}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingCategory(category);
                              setCatNameEn(category.nameEn);
                              setCatNameSo(category.nameSo);
                              setCatSlug(category.slug);
                              setCatParentId(category.parentId ?? '');
                              setCatDescription(category.description ?? '');
                              setCatSortOrder(String(category.sortOrder));
                            }}
                          >
                            Edit
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => void handleDeleteCategory(category.id, category.nameEn)}>
                            {translate('en', 'deleteLabel')}
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            ) : null}

            {tab === 'brands' && canManageBrands ? (
              <section style={{ display: 'grid', gap: 14 }}>
                <div className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Plus size={18} color="#064E3B" aria-hidden="true" />
                    {editingBrand ? `Edit: ${editingBrand.name}` : translate('en', 'newBrand')}
                  </h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <TextField id="b-name" label={translate('en', 'brandNameLabel')} value={brandName} onChange={(e) => setBrandName(e.target.value)} />
                    <TextField id="b-slug" label="Slug (optional)" value={brandSlug} onChange={(e) => setBrandSlug(e.target.value)} placeholder="auto-generated" />
                  </div>
                  <TextField id="b-desc" label={translate('en', 'descriptionLabel')} value={brandDescription} onChange={(e) => setBrandDescription(e.target.value)} />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#064E3B' }}>
                    <input type="checkbox" checked={brandVerified} onChange={(e) => setBrandVerified(e.target.checked)} />
                    Verified brand
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="primary" size="sm" onClick={() => void handleSaveBrand()} disabled={saving}>
                      {saving ? 'Saving...' : editingBrand ? 'Save Brand' : translate('en', 'newBrand')}
                    </Button>
                    {editingBrand ? (
                      <Button variant="secondary" size="sm" onClick={resetBrandForm}>
                        {translate('en', 'cancel')}
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="dk-card" style={{ padding: 18, display: 'grid', gap: 10 }}>
                  <h2 className="dk-h3" style={{ margin: 0 }}>
                    {translate('en', 'brandManagement')} ({brands.length})
                  </h2>
                  {brands.length === 0 ? (
                    <p className="dk-caption" style={{ margin: 0 }}>
                      No brands yet.
                    </p>
                  ) : (
                    brands.map((brand) => (
                      <div
                        key={brand.id}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: '10px 0', borderBottom: '1px solid #E2E8F0' }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {brand.name} {brand.isVerified ? <span className="dk-badge dk-badge-verified">Verified</span> : null}
                          </div>
                          <div className="dk-caption">
                            {brand.slug} · {brand.isActive ? translate('en', 'activeLabel') : translate('en', 'inactiveLabel')}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingBrand(brand);
                              setBrandName(brand.name);
                              setBrandSlug(brand.slug);
                              setBrandDescription(brand.description ?? '');
                              setBrandVerified(brand.isVerified);
                            }}
                          >
                            Edit
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => void handleDeleteBrand(brand.id, brand.name)}>
                            {translate('en', 'deleteLabel')}
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
