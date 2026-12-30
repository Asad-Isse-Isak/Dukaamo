'use client';

import Link from 'next/link';
import { type ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  Plus,
  ShieldAlert,
  UploadCloud,
  X,
} from 'lucide-react';
import type {
  BrandDto,
  CategoryDto,
  ProductStatus,
  ProductSummaryDto,
  SellerBusinessDetailDto,
  SellerProductDetailDto,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { uploadFileToCloudinary } from '../../../lib/media-upload';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { buildSellerNav, DashboardAuthGate } from '../../../components/dashboard-shell';

type ImageDraft = { assetKey: string; secureUrl: string | null; altText: string; isPrimary: boolean };
type VariantDraft = {
  sku: string;
  name: string;
  retailPrice: string;
  wholesalePrice: string;
  stockQty: string;
  isDefault: boolean;
  isActive: boolean;
};

const SELLER_STATUS_LABEL: Record<ProductStatus, string> = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Review',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
  REJECTED: 'Rejected',
  PAUSED: 'Paused',
  OUT_OF_STOCK: 'Out of Stock',
  ARCHIVED: 'Archived',
};

function statusBadgeClass(status: ProductStatus): string {
  switch (status) {
    case 'PUBLISHED':
      return 'dk-badge dk-badge-verified';
    case 'PENDING_REVIEW':
    case 'APPROVED':
      return 'dk-badge dk-badge-wholesale';
    case 'REJECTED':
      return 'dk-badge';
    case 'PAUSED':
    case 'OUT_OF_STOCK':
      return 'dk-badge';
    default:
      return 'dk-badge';
  }
}

/** Seller-available transitions mirroring the backend SELLER_TRANSITIONS state machine. */
const SELLER_TRANSITIONS: Record<ProductStatus, Array<{ status: ProductStatus; label: string }>> = {
  DRAFT: [
    { status: 'PENDING_REVIEW', label: 'Submit for Review' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  PENDING_REVIEW: [{ status: 'ARCHIVED', label: 'Archive' }],
  APPROVED: [
    { status: 'PUBLISHED', label: 'Publish' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  REJECTED: [
    { status: 'PENDING_REVIEW', label: 'Resubmit for Review' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  PUBLISHED: [
    { status: 'PAUSED', label: 'Pause' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  PAUSED: [
    { status: 'PUBLISHED', label: 'Publish' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  OUT_OF_STOCK: [
    { status: 'PUBLISHED', label: 'Publish' },
    { status: 'PAUSED', label: 'Pause' },
    { status: 'ARCHIVED', label: 'Archive' },
  ],
  ARCHIVED: [{ status: 'PENDING_REVIEW', label: 'Restore to Review' }],
};

function emptyVariant(): VariantDraft {
  return { sku: '', name: '', retailPrice: '', wholesalePrice: '', stockQty: '0', isDefault: false, isActive: true };
}

export default function SellerProductsPage() {
  const { loading: authLoading, user, access, error: authError } = useRequireAuth();
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);
  const [businesses, setBusinesses] = useState<SellerBusinessDetailDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');

  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<ProductStatus | ''>('');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [sku, setSku] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [retailPrice, setRetailPrice] = useState('0');
  const [wholesalePrice, setWholesalePrice] = useState('0');
  const [wholesaleMinQty, setWholesaleMinQty] = useState('10');
  const [supportsRetail, setSupportsRetail] = useState(true);
  const [supportsWholesale, setSupportsWholesale] = useState(false);
  const [stockQty, setStockQty] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [weightGrams, setWeightGrams] = useState('0');
  const [tags, setTags] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [attributes, setAttributes] = useState<Array<{ name: string; value: string }>>([]);

  const canRead = hasPermission(access, 'products.read');
  const canWrite = hasPermission(access, 'products.write');

  const loadProducts = useCallback(
    async (businessId: string) => {
      if (!businessId) {
        setProducts([]);
        return;
      }
      try {
        const res = await marketplaceApi.listSellerProducts({
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          limit: 50,
        });
        setProducts(res.items);
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Failed to load products'));
        setProducts([]);
      }
    },
    [statusFilter, search],
  );

  const loadWorkspace = useCallback(async () => {
    setLoadingBusinesses(true);
    setErrorMessage(null);
    try {
      const [bizList, catRes, brandRes] = await Promise.all([
        marketplaceApi.listMyBusinesses(),
        marketplaceApi.listCatalogCategories({ limit: 100 }),
        marketplaceApi.listCatalogBrands({ limit: 100 }),
      ]);
      setBusinesses(bizList);
      setCategories(catRes.items);
      setBrands(brandRes.items);
      const firstId = bizList[0]?.id ?? '';
      setSelectedBusinessId((prev) => prev || firstId);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your seller workspace'));
      setBusinesses([]);
    } finally {
      setLoadingBusinesses(false);
    }
  }, []);

  useEffect(() => {
    if (hasPermission(access, 'products.read')) {
      void loadWorkspace();
    }
  }, [access, loadWorkspace]);

  useEffect(() => {
    if (selectedBusinessId) {
      void loadProducts(selectedBusinessId);
    }
  }, [selectedBusinessId, loadProducts]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedBusinessId) ?? null,
    [businesses, selectedBusinessId],
  );

  function resetForm() {
    setName('');
    setSlug('');
    setCategoryId(categories[0]?.id ?? '');
    setBrandId('');
    setSku('');
    setShortDescription('');
    setDescription('');
    setCurrency('USD');
    setRetailPrice('0');
    setWholesalePrice('0');
    setWholesaleMinQty('10');
    setSupportsRetail(true);
    setSupportsWholesale(false);
    setStockQty('0');
    setLowStockThreshold('5');
    setWeightGrams('0');
    setTags('');
    setIsFeatured(false);
    setImages([]);
    setVariants([]);
    setAttributes([]);
  }

  function openCreate() {
    resetForm();
    setEditingId(null);
    setFormOpen(true);
    setNotice(null);
    setErrorMessage(null);
  }

  async function openEdit(productId: string) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const detail: SellerProductDetailDto = await marketplaceApi.getSellerProduct(productId);
      setName(detail.name);
      setSlug(detail.slug);
      setCategoryId(detail.categoryId);
      setBrandId(detail.brandId ?? '');
      setSku(detail.sku ?? '');
      setShortDescription(detail.shortDescription ?? '');
      setDescription(detail.description ?? '');
      setCurrency(detail.currency);
      setRetailPrice(detail.retailPrice !== null ? String(detail.retailPrice) : '0');
      setWholesalePrice(detail.wholesalePrice !== null ? String(detail.wholesalePrice) : '0');
      setWholesaleMinQty(detail.wholesaleMinQty !== null ? String(detail.wholesaleMinQty) : '10');
      setSupportsRetail(detail.supportsRetail);
      setSupportsWholesale(detail.supportsWholesale);
      setStockQty(String(detail.stockQty));
      setLowStockThreshold(String(detail.lowStockThreshold));
      setWeightGrams(detail.weightGrams !== null ? String(detail.weightGrams) : '0');
      setTags(detail.tags.join(', '));
      setIsFeatured(detail.isFeatured);
      setImages(
        detail.images.map((img) => ({
          assetKey: img.assetKey,
          secureUrl: null,
          altText: img.altText ?? '',
          isPrimary: img.isPrimary,
        })),
      );
      setVariants(
        detail.variants.map((v) => ({
          sku: v.sku,
          name: v.name,
          retailPrice: v.retailPrice !== null ? String(v.retailPrice) : '',
          wholesalePrice: v.wholesalePrice !== null ? String(v.wholesalePrice) : '',
          stockQty: String(v.stockQty),
          isDefault: v.isDefault,
          isActive: v.isActive,
        })),
      );
      setAttributes(detail.attributes.map((a) => ({ name: a.name, value: a.value })));
      setEditingId(productId);
      setFormOpen(true);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load product details'));
    }
  }

  async function handleUploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedBusinessId) return;
    setUploading(true);
    setErrorMessage(null);
    try {
      const asset = await uploadFileToCloudinary({
        file,
        purpose: 'PRODUCT_IMAGE',
        businessId: selectedBusinessId,
      });
      setImages((prev) => [
        ...prev,
        { assetKey: asset.assetKey, secureUrl: asset.secureUrl, altText: name || 'Product image', isPrimary: prev.length === 0 },
      ]);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Image upload failed'));
    } finally {
      setUploading(false);
    }
  }

  function buildBasePayload() {
    const tagList = tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    return {
      name: name.trim(),
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      categoryId,
      ...(brandId ? { brandId } : {}),
      ...(sku.trim() ? { sku: sku.trim() } : {}),
      ...(shortDescription.trim() ? { shortDescription: shortDescription.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      currency,
      retailPrice: Number(retailPrice) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      wholesaleMinQty: Number(wholesaleMinQty) || 0,
      supportsRetail,
      supportsWholesale,
      stockQty: Number(stockQty) || 0,
      lowStockThreshold: Number(lowStockThreshold) || 0,
      weightGrams: Number(weightGrams) || 0,
      tags: tagList,
      isFeatured,
      images: images.map((img, index) => ({
        assetKey: img.assetKey,
        ...(img.altText.trim() ? { altText: img.altText.trim() } : {}),
        sortOrder: index,
        isPrimary: img.isPrimary,
      })),
      variants: variants
        .filter((v) => v.sku.trim() && v.name.trim())
        .map((v, index) => ({
          sku: v.sku.trim(),
          name: v.name.trim(),
          ...(v.retailPrice ? { retailPrice: Number(v.retailPrice) } : {}),
          ...(v.wholesalePrice ? { wholesalePrice: Number(v.wholesalePrice) } : {}),
          stockQty: Number(v.stockQty) || 0,
          isDefault: v.isDefault,
          isActive: v.isActive,
          sortOrder: index,
        })),
      attributes: attributes
        .filter((a) => a.name.trim() && a.value.trim())
        .map((a, index) => ({ name: a.name.trim(), value: a.value.trim(), sortOrder: index })),
    };
  }

  async function handleSave() {
    if (!selectedBusinessId || !categoryId || !name.trim()) {
      setErrorMessage('Business, name and category are required.');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const base = buildBasePayload();
      const saved = editingId
        ? await marketplaceApi.updateSellerProduct(editingId, base)
        : await marketplaceApi.createSellerProduct({ businessId: selectedBusinessId, ...base });
      setNotice(`Product "${saved.name}" ${editingId ? 'updated' : 'created'} (${saved.status}).`);
      setFormOpen(false);
      await loadProducts(selectedBusinessId);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to save product'));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(productId: string, status: ProductStatus) {
    setErrorMessage(null);
    setNotice(null);
    try {
      if (status !== 'PENDING_REVIEW' && status !== 'PUBLISHED' && status !== 'PAUSED' && status !== 'ARCHIVED') {
        return;
      }
      const updated = await marketplaceApi.updateSellerProductStatus(productId, { status });
      setNotice(`Product moved to ${updated.status}.`);
      await loadProducts(selectedBusinessId);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to update product status'));
    }
  }

  async function handleInventory(productId: string) {
    setErrorMessage(null);
    setNotice(null);
    const nextStock = window.prompt('New stock quantity (units available):');
    if (nextStock === null) return;
    const nextThreshold = window.prompt('Low stock threshold (optional):');
    try {
      const updated = await marketplaceApi.adjustSellerInventory(productId, {
        ...(nextStock.trim() ? { stockQty: Number(nextStock) } : {}),
        ...(nextThreshold && nextThreshold.trim() ? { lowStockThreshold: Number(nextThreshold) } : {}),
      });
      setNotice(`Inventory updated: ${updated.availableQty} available (status ${updated.status}).`);
      await loadProducts(selectedBusinessId);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to adjust inventory'));
    }
  }

  async function handleDelete(productId: string, productName: string) {
    if (!window.confirm(`Delete "${productName}"? Only archived or draft products without orders can be deleted.`)) {
      return;
    }
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.deleteSellerProduct(productId);
      setNotice(`Product "${productName}" deleted.`);
      await loadProducts(selectedBusinessId);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to delete product'));
    }
  }

  const sidebarItems = buildSellerNav('/seller/products', access);

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'sellerCenter')} items={sidebarItems} />
      <main className="dk-dash-main">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {translate('en', 'productManagement')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Create catalog products, manage pricing, variants, attributes, inventory and publication
              (`products.read` / `products.write`).
            </p>
          </div>
          {canWrite ? (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus size={14} aria-hidden="true" />
              {translate('en', 'createProduct')}
            </Button>
          ) : null}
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

        {authLoading || loadingBusinesses ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : authError ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              Could not load your products
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {authError}
            </p>
          </div>
        ) : !canRead ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {translate('en', 'accessDeniedBody')} Required permission: <code>products.read</code>.
            </p>
          </div>
        ) : businesses.length === 0 ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              No seller business found
            </div>
            <p className="dk-caption" style={{ margin: 0 }}>
              Create and publish a shop or restaurant storefront before adding catalog products.
            </p>
            <Link href="/seller/shop" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              {translate('en', 'myShop')}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="dk-card" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
              <div style={{ minWidth: 220 }}>
                <SelectField
                  id="seller-products-business"
                  label={translate('en', 'selectBusinessLabel')}
                  value={selectedBusinessId}
                  onChange={(e) => setSelectedBusinessId(e.target.value)}
                >
                  {businesses.map((biz) => (
                    <option key={biz.id} value={biz.id}>
                      {biz.displayName} ({biz.businessType})
                    </option>
                  ))}
                </SelectField>
              </div>
              <div style={{ minWidth: 200 }}>
                <SelectField
                  id="seller-products-status"
                  label={translate('en', 'availabilityLabel')}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as ProductStatus | '')}
                >
                  <option value="">All statuses</option>
                  {(Object.keys(SELLER_STATUS_LABEL) as ProductStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {SELLER_STATUS_LABEL[s]}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div style={{ flex: '1 1 240px', minWidth: 200 }}>
                <TextField
                  id="seller-products-search"
                  label={translate('en', 'search')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or SKU"
                />
              </div>
              <Button variant="secondary" size="sm" onClick={() => void loadProducts(selectedBusinessId)}>
                {translate('en', 'search')}
              </Button>
            </div>

            {formOpen ? (
              <section className="dk-card" style={{ padding: 20, display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 className="dk-h3" style={{ margin: 0 }}>
                    {editingId ? translate('en', 'editProduct') : translate('en', 'createProduct')}
                  </h2>
                  <Button variant="secondary" size="sm" onClick={() => setFormOpen(false)}>
                    <X size={14} aria-hidden="true" />
                    {translate('en', 'cancel')}
                  </Button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <TextField id="p-name" label={translate('en', 'productNameLabel')} value={name} onChange={(e) => setName(e.target.value)} />
                  <TextField id="p-slug" label="Slug (optional)" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated-from-name" />
                  <SelectField id="p-category" label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField id="p-brand" label={translate('en', 'brandsLabel')} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                    <option value="">{translate('en', 'noneOption')}</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </SelectField>
                  <TextField id="p-sku" label={translate('en', 'skuLabel')} value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. RICE-25KG" />
                  <TextField id="p-currency" label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
                  <TextField id="p-retail" label={translate('en', 'retailPriceLabel')} value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} inputMode="numeric" />
                  <TextField id="p-wholesale" label={translate('en', 'wholesalePriceLabel')} value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} inputMode="numeric" />
                  <TextField id="p-wholesale-min" label="Wholesale Min Qty" value={wholesaleMinQty} onChange={(e) => setWholesaleMinQty(e.target.value)} inputMode="numeric" />
                  <TextField id="p-stock" label={translate('en', 'stockQtyLabel')} value={stockQty} onChange={(e) => setStockQty(e.target.value)} inputMode="numeric" />
                  <TextField id="p-low" label={translate('en', 'lowStockThresholdLabel')} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} inputMode="numeric" />
                  <TextField id="p-weight" label="Weight (grams)" value={weightGrams} onChange={(e) => setWeightGrams(e.target.value)} inputMode="numeric" />
                  <TextField id="p-tags" label="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="rice, staple, bulk" />
                </div>

                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, fontWeight: 600, color: '#064E3B' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={supportsRetail} onChange={(e) => setSupportsRetail(e.target.checked)} />
                    {translate('en', 'retail')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={supportsWholesale} onChange={(e) => setSupportsWholesale(e.target.checked)} />
                    {translate('en', 'wholesale')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                    Featured
                  </label>
                </div>

                <TextField id="p-short" label={translate('en', 'shortDescriptionLabel')} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} />
                <TextField id="p-desc" label={translate('en', 'fullDescriptionLabel')} value={description} onChange={(e) => setDescription(e.target.value)} />

                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 className="dk-h3" style={{ margin: 0 }}>
                      {translate('en', 'imagesLabel')}
                    </h3>
                    <label className="dk-btn dk-btn-secondary dk-btn-sm" style={{ cursor: 'pointer' }}>
                      <UploadCloud size={14} aria-hidden="true" style={{ marginRight: 6 }} />
                      {uploading ? translate('en', 'uploadingMedia') : translate('en', 'addImageLabel')}
                      <input type="file" accept="image/*" onChange={handleUploadImage} disabled={uploading} style={{ display: 'none' }} />
                    </label>
                  </div>
                  {images.length === 0 ? (
                    <p className="dk-caption" style={{ margin: 0 }}>
                      Public product images are uploaded to the secure `dukaamo/products` Cloudinary folder.
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {images.map((img, index) => (
                        <div key={`${img.assetKey}-${index}`} className="dk-card" style={{ padding: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                          {img.secureUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={img.secureUrl} alt={img.altText || 'Product'} width={54} height={54} style={{ borderRadius: 10, objectFit: 'cover' }} />
                          ) : (
                            <div style={{ width: 54, height: 54, borderRadius: 10, background: '#F0FDF4', display: 'grid', placeItems: 'center' }}>
                              <Package size={20} color="#064E3B" aria-hidden="true" />
                            </div>
                          )}
                          <span className="dk-caption" style={{ flex: 1, minWidth: 160, wordBreak: 'break-all' }}>
                            {img.assetKey}
                          </span>
                          <label style={{ fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="radio"
                              name="primary-image"
                              checked={img.isPrimary}
                              onChange={() => setImages((prev) => prev.map((it, i) => ({ ...it, isPrimary: i === index })))}
                            />
                            {translate('en', 'primaryImageLabel')}
                          </label>
                          <Button variant="danger" size="sm" onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}>
                            {translate('en', 'deleteLabel')}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 className="dk-h3" style={{ margin: 0 }}>
                      {translate('en', 'variantsLabel')}
                    </h3>
                    <Button variant="secondary" size="sm" onClick={() => setVariants((prev) => [...prev, emptyVariant()])}>
                      <Plus size={14} aria-hidden="true" />
                      Add Variant
                    </Button>
                  </div>
                  {variants.map((v, index) => (
                    <div key={`variant-${index}`} className="dk-card" style={{ padding: 12, display: 'grid', gap: 10 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                        <TextField id={`v-sku-${index}`} label={translate('en', 'skuLabel')} value={v.sku} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, sku: e.target.value } : it)))} />
                        <TextField id={`v-name-${index}`} label="Variant Name" value={v.name} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, name: e.target.value } : it)))} />
                        <TextField id={`v-retail-${index}`} label={translate('en', 'retailPriceLabel')} value={v.retailPrice} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, retailPrice: e.target.value } : it)))} />
                        <TextField id={`v-wholesale-${index}`} label={translate('en', 'wholesalePriceLabel')} value={v.wholesalePrice} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, wholesalePrice: e.target.value } : it)))} />
                        <TextField id={`v-stock-${index}`} label={translate('en', 'stockQtyLabel')} value={v.stockQty} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, stockQty: e.target.value } : it)))} />
                      </div>
                      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, fontWeight: 600 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <input type="radio" name="default-variant" checked={v.isDefault} onChange={() => setVariants((prev) => prev.map((it, i) => ({ ...it, isDefault: i === index })))} />
                          Default
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <input type="checkbox" checked={v.isActive} onChange={(e) => setVariants((prev) => prev.map((it, i) => (i === index ? { ...it, isActive: e.target.checked } : it)))} />
                          {translate('en', 'activeLabel')}
                        </label>
                        <Button variant="danger" size="sm" onClick={() => setVariants((prev) => prev.filter((_, i) => i !== index))}>
                          {translate('en', 'deleteLabel')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 className="dk-h3" style={{ margin: 0 }}>
                      {translate('en', 'specificationsLabel')}
                    </h3>
                    <Button variant="secondary" size="sm" onClick={() => setAttributes((prev) => [...prev, { name: '', value: '' }])}>
                      <Plus size={14} aria-hidden="true" />
                      Add Attribute
                    </Button>
                  </div>
                  {attributes.map((a, index) => (
                    <div key={`attr-${index}`} style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 160px' }}>
                        <TextField id={`a-name-${index}`} label="Attribute" value={a.name} onChange={(e) => setAttributes((prev) => prev.map((it, i) => (i === index ? { ...it, name: e.target.value } : it)))} placeholder="e.g. Weight" />
                      </div>
                      <div style={{ flex: '1 1 160px' }}>
                        <TextField id={`a-value-${index}`} label="Value" value={a.value} onChange={(e) => setAttributes((prev) => prev.map((it, i) => (i === index ? { ...it, value: e.target.value } : it)))} placeholder="e.g. 25kg" />
                      </div>
                      <Button variant="danger" size="sm" onClick={() => setAttributes((prev) => prev.filter((_, i) => i !== index))}>
                        {translate('en', 'deleteLabel')}
                      </Button>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <Button variant="primary" size="sm" onClick={() => void handleSave()} disabled={saving}>
                    {saving ? 'Saving...' : translate('en', 'saveProduct')}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setFormOpen(false)}>
                    {translate('en', 'cancel')}
                  </Button>
                </div>
              </section>
            ) : null}

            {products.length === 0 ? (
              <div className="dk-card" style={{ padding: 24 }}>
                <p className="dk-caption" style={{ margin: 0 }}>
                  {translate('en', 'noProductsYet')}
                  {activeBusiness ? ` for ${activeBusiness.displayName}` : ''}.
                </p>
              </div>
            ) : (
              products.map((product) => (
                <div key={product.id} className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <div style={{ width: 48, height: 48, borderRadius: 12, background: '#F0FDF4', display: 'grid', placeItems: 'center' }}>
                        <Package size={22} color="#064E3B" aria-hidden="true" />
                      </div>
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
                    </div>
                    <span className={statusBadgeClass(product.status)}>{SELLER_STATUS_LABEL[product.status]}</span>
                  </div>

                  <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13, color: '#334155' }}>
                    {product.supportsRetail ? (
                      <span>
                        <strong>{translate('en', 'retailPriceLabel')}:</strong> {product.currency} {product.retailPrice ?? '—'}
                      </span>
                    ) : null}
                    {product.supportsWholesale ? (
                      <span>
                        <strong>{translate('en', 'wholesalePriceLabel')}:</strong> {product.currency} {product.wholesalePrice ?? '—'}
                      </span>
                    ) : null}
                    <span>
                      <strong>{translate('en', 'availabilityLabel')}:</strong> {product.availableQty} / {product.stockQty} units
                    </span>
                    <span>
                      <strong>Reserved:</strong> {product.reservedQty}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {canWrite ? (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => void openEdit(product.id)}>
                          {translate('en', 'editProduct')}
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => void handleInventory(product.id)}>
                          {translate('en', 'updateInventory')}
                        </Button>
                        {(SELLER_TRANSITIONS[product.status] ?? []).map((transition) => (
                          <Button
                            key={transition.status}
                            variant={transition.status === 'ARCHIVED' ? 'danger' : 'primary'}
                            size="sm"
                            onClick={() => void handleStatus(product.id, transition.status)}
                          >
                            {transition.label}
                          </Button>
                        ))}
                        {(product.status === 'DRAFT' || product.status === 'ARCHIVED') ? (
                          <Button variant="danger" size="sm" onClick={() => void handleDelete(product.id, product.name)}>
                            {translate('en', 'deleteLabel')}
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
