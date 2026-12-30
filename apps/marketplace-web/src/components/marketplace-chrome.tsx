'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Globe,
  Heart,
  Menu,
  Send,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import type { AuthUser, CategoryDto, ProductSummaryDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { Logo, SearchBar } from '@dukaamo/ui';
import { isLocale, translate, type Locale, type MessageKey } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../lib/auth-client';

const NAV_LINKS: Array<{ href: string; labelKey: MessageKey }> = [
  { href: '/', labelKey: 'home' },
  { href: '/products', labelKey: 'products' },
  { href: '/wholesale', labelKey: 'wholesale' },
  { href: '/shops', labelKey: 'shops' },
  { href: '/restaurants', labelKey: 'restaurants' },
];

type TranslateFn = (key: MessageKey) => string;

type MarketplaceChromeContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslateFn;
  authUser: AuthUser | null;
  cityLabel: string | null;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  searchSubmission: { term: string; nonce: number } | null;
  categories: CategoryDto[];
  cartCount: number;
  refreshCartCount: () => Promise<void>;
  wishlistProductIds: Set<string>;
  toggleWishlist: (product: ProductSummaryDto) => Promise<void>;
  addProductToCart: (product: ProductSummaryDto) => Promise<void>;
  showToast: (message: string) => void;
};

const MarketplaceChromeContext = createContext<MarketplaceChromeContextValue | null>(null);

export function useMarketplaceChrome() {
  const context = useContext(MarketplaceChromeContext);
  if (!context) {
    throw new Error('useMarketplaceChrome must be used inside MarketplaceChrome');
  }
  return context;
}

function isActivePath(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MarketplaceChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthRoute = pathname?.startsWith('/auth') ?? false;
  const isDashboardRoute =
    pathname === '/seller' ||
    Boolean(pathname?.startsWith('/seller/')) ||
    pathname === '/account' ||
    Boolean(pathname?.startsWith('/account/'));
  const hideStorefrontChrome = isAuthRoute || isDashboardRoute;

  const [locale, setLocaleState] = useState<Locale>('en');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [cityLabel, setCityLabel] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSubmission, setSearchSubmission] = useState<{ term: string; nonce: number } | null>(null);
  const searchNonce = useRef(0);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistItemByProduct, setWishlistItemByProduct] = useState<Record<string, string>>({});

  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setCategoriesOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setCategoriesOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Load real backend categories for header dropdown (cached to avoid slow reloads)
  useEffect(() => {
    if (hideStorefrontChrome) return;
    let active = true;
    marketplaceApi
      .listCatalogCategories({ limit: 40 })
      .then((res) => {
        if (!active) return;
        setCategories(res.items);
      })
      .catch(() => {
        if (!active) return;
        setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [hideStorefrontChrome]);

  const refreshCartCount = useCallback(async () => {
    try {
      const cart = await marketplaceApi.getCart();
      setCartCount(cart.totalItemCount ?? 0);
    } catch {
      setCartCount(0);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const wishlist = await marketplaceApi.getWishlist();
      const map: Record<string, string> = {};
      for (const item of wishlist.items) {
        map[item.productId] = item.id;
      }
      setWishlistItemByProduct(map);
    } catch {
      setWishlistItemByProduct({});
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await marketplaceApi.getProfile();
      setAuthUser(res.user);
      if (isLocale(res.preferences.preferredLocale)) {
        setLocaleState(res.preferences.preferredLocale);
      }
      setCityLabel(res.preferences.preferredCity ?? null);
      void refreshCartCount();
      void refreshWishlist();
    } catch {
      setAuthUser(null);
      setCityLabel(null);
      setCartCount(0);
      setWishlistItemByProduct({});
    }
  }, [refreshCartCount, refreshWishlist]);

  const sessionLoadedRef = useRef(false);

  useEffect(() => {
    if (isAuthRoute || sessionLoadedRef.current) return;
    sessionLoadedRef.current = true;
    void refreshSession();
  }, [isAuthRoute, refreshSession]);

  useEffect(() => {
    if (pathname !== '/search' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const query = params.get('q') ?? params.get('search') ?? '';
    if (query) setSearchQuery(query);
  }, [pathname]);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      if (authUser) {
        void marketplaceApi.updateProfile({ locale: next }).catch(() => undefined);
      }
    },
    [authUser],
  );

  const submitSearch = useCallback(
    (value = searchQuery) => {
      const term = value.trim();
      setSearchQuery(term);
      searchNonce.current += 1;
      setSearchSubmission({ term, nonce: searchNonce.current });
      router.push(term ? `/search?q=${encodeURIComponent(term)}` : '/search');
      setMobileMenuOpen(false);
    },
    [router, searchQuery],
  );

  const addProductToCart = useCallback(
    async (product: ProductSummaryDto) => {
      try {
        const cart = await marketplaceApi.addCartItem({
          productId: product.id,
          channel: product.supportsRetail ? 'retail' : 'wholesale',
          quantity: product.supportsRetail ? 1 : product.wholesaleMinQty ?? 1,
        });
        setCartCount(cart.totalItemCount ?? 0);
        showToast(translate(locale, 'addedToCart'));
      } catch (error) {
        if (error instanceof DukaamoApiError && error.status === 401) {
          router.push(`/auth/login?next=${encodeURIComponent(pathname || '/')}`);
          return;
        }
        showToast(extractErrorMessage(error, 'Could not add item to cart'));
      }
    },
    [locale, pathname, router, showToast],
  );

  const toggleWishlist = useCallback(
    async (product: ProductSummaryDto) => {
      const existingItemId = wishlistItemByProduct[product.id];
      try {
        if (existingItemId) {
          const updated = await marketplaceApi.removeWishlistItem(existingItemId);
          const map: Record<string, string> = {};
          for (const item of updated.items) map[item.productId] = item.id;
          setWishlistItemByProduct(map);
          showToast(translate(locale, 'removedFromWishlist'));
        } else {
          const updated = await marketplaceApi.addWishlistItem({ productId: product.id });
          const map: Record<string, string> = {};
          for (const item of updated.items) map[item.productId] = item.id;
          setWishlistItemByProduct(map);
          showToast(translate(locale, 'savedToWishlist'));
        }
      } catch (error) {
        if (error instanceof DukaamoApiError && error.status === 401) {
          router.push(`/auth/login?next=${encodeURIComponent(pathname || '/')}`);
          return;
        }
        showToast(extractErrorMessage(error, 'Could not update wishlist'));
      }
    },
    [locale, pathname, router, showToast, wishlistItemByProduct],
  );

  const t = useCallback<TranslateFn>((key) => translate(locale, key), [locale]);

  const wishlistProductIds = useMemo(
    () => new Set(Object.keys(wishlistItemByProduct)),
    [wishlistItemByProduct],
  );
  const wishlistCount = wishlistProductIds.size;

  const topCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories],
  );

  const contextValue = useMemo<MarketplaceChromeContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      authUser,
      cityLabel,
      searchQuery,
      setSearchQuery,
      searchSubmission,
      categories,
      cartCount,
      refreshCartCount,
      wishlistProductIds,
      toggleWishlist,
      addProductToCart,
      showToast,
    }),
    [
      locale,
      setLocale,
      t,
      authUser,
      cityLabel,
      searchQuery,
      searchSubmission,
      categories,
      cartCount,
      refreshCartCount,
      wishlistProductIds,
      toggleWishlist,
      addProductToCart,
      showToast,
    ],
  );

  function handleNewsletter(event: FormEvent) {
    event.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterDone(true);
    setNewsletterEmail('');
    showToast(locale === 'so' ? 'Waad ku mahadsan tahay is-diiwaangelinta!' : 'Subscribed to Dukaamo updates!');
  }

  return (
    <MarketplaceChromeContext.Provider value={contextValue}>
      {hideStorefrontChrome ? (
        children
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: '#FFFFFF' }}>
          <header className="dk-store-header">
            <div className="dk-marketplace-container dk-store-header-inner">
              <Link href="/" className="dk-marketplace-brand" aria-label={t('home')}>
                <Logo size="sm" showTagline={false} />
              </Link>

              <nav className="dk-store-nav dk-nav" aria-label="Primary">
                <Link
                  href="/"
                  className="dk-store-nav-link"
                  aria-current={isActivePath(pathname, '/') ? 'page' : undefined}
                >
                  {t('home')}
                </Link>
                <Link
                  href="/products"
                  className="dk-store-nav-link"
                  aria-current={isActivePath(pathname, '/products') ? 'page' : undefined}
                >
                  {t('products')}
                </Link>

                {/* Live Backend Categories Dropdown */}
                <div className="dk-store-dropdown" ref={dropdownRef}>
                  <button
                    type="button"
                    className="dk-store-nav-link"
                    data-open={categoriesOpen ? 'true' : 'false'}
                    aria-expanded={categoriesOpen}
                    aria-haspopup="menu"
                    onClick={() => setCategoriesOpen((prev) => !prev)}
                  >
                    <span>{t('categories')}</span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      style={{
                        transform: categoriesOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 160ms ease',
                      }}
                    />
                  </button>
                  {categoriesOpen ? (
                    <div className="dk-store-dropdown-panel" role="menu">
                      <Link
                        href="/categories"
                        className="dk-store-dropdown-item"
                        style={{ fontWeight: 700, color: '#0E5A43' }}
                        onClick={() => setCategoriesOpen(false)}
                      >
                        <span>{t('allCategories')}</span>
                        <ChevronRight size={14} aria-hidden="true" />
                      </Link>
                      {topCategories.map((cat) => (
                        <Link
                          key={cat.id}
                          href={`/products?category=${encodeURIComponent(cat.slug)}`}
                          className="dk-store-dropdown-item"
                          onClick={() => setCategoriesOpen(false)}
                        >
                          <span>{locale === 'so' ? cat.nameSo : cat.nameEn}</span>
                          <ChevronRight size={13} color="#8BA098" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>

                <Link
                  href="/wholesale"
                  className="dk-store-nav-link"
                  aria-current={isActivePath(pathname, '/wholesale') ? 'page' : undefined}
                >
                  {t('wholesale')}
                </Link>
                <Link
                  href="/shops"
                  className="dk-store-nav-link"
                  aria-current={isActivePath(pathname, '/shops') ? 'page' : undefined}
                >
                  {t('shops')}
                </Link>
                <Link
                  href="/restaurants"
                  className="dk-store-nav-link"
                  aria-current={isActivePath(pathname, '/restaurants') ? 'page' : undefined}
                >
                  {t('restaurants')}
                </Link>
              </nav>

              <div className="dk-store-search-wrap">
                <SearchBar
                  variant="inline"
                  placeholder={t('searchPlaceholder')}
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  onSubmit={submitSearch}
                  label={t('search')}
                />
              </div>

              <div className="dk-store-actions">
                <label className="dk-store-lang" title={t('language')}>
                  <Globe size={13} aria-hidden="true" />
                  <select
                    aria-label={t('language')}
                    value={locale}
                    onChange={(event) => {
                      const next = event.target.value;
                      if (isLocale(next)) setLocale(next);
                    }}
                  >
                    <option value="en">EN</option>
                    <option value="so">SO</option>
                  </select>
                </label>

                <Link
                  href={
                    authUser
                      ? authUser.accountType === 'SELLER'
                        ? '/seller'
                        : '/account'
                      : '/auth/login'
                  }
                  className="dk-store-icon-btn"
                  aria-label={authUser ? `${authUser.fullName} Dashboard` : t('signIn')}
                  title={authUser ? `${authUser.fullName} Dashboard` : t('signIn')}
                >
                  <User size={19} strokeWidth={1.8} aria-hidden="true" />
                </Link>

                <Link
                  href="/wishlist"
                  className="dk-store-icon-btn"
                  aria-label={t('wishlistTitle')}
                  title={t('wishlistTitle')}
                >
                  <Heart size={19} strokeWidth={1.8} aria-hidden="true" />
                  {wishlistCount > 0 ? (
                    <span className="dk-store-badge-count">{wishlistCount > 9 ? '9+' : wishlistCount}</span>
                  ) : null}
                </Link>

                <Link
                  href="/cart"
                  className="dk-store-icon-btn"
                  aria-label={t('cartTitle')}
                  title={t('cartTitle')}
                >
                  <ShoppingCart size={19} strokeWidth={1.8} aria-hidden="true" />
                  {cartCount > 0 ? (
                    <span className="dk-store-badge-count">{cartCount > 9 ? '9+' : cartCount}</span>
                  ) : null}
                </Link>

                <button
                  type="button"
                  className="dk-store-mobile-toggle"
                  aria-label={mobileMenuOpen ? t('closeMenu') : t('openMenu')}
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                >
                  {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
                </button>
              </div>
            </div>

            {mobileMenuOpen ? (
              <div className="dk-store-mobile-drawer">
                <div className="dk-store-mobile-links">
                  {NAV_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
                    >
                      <span>{t(item.labelKey)}</span>
                      <ChevronRight size={15} color="#8BA098" />
                    </Link>
                  ))}
                  <Link href="/categories">
                    <span>{t('allCategories')}</span>
                    <ChevronRight size={15} color="#8BA098" />
                  </Link>
                  <Link href="/seller" style={{ color: '#0E5A43' }}>
                    <span>{t('sell')}</span>
                    <ChevronRight size={15} color="#0E5A43" />
                  </Link>
                </div>
              </div>
            ) : null}
          </header>

          <div style={{ flex: 1 }}>{children}</div>

          {/* Organic Wave Deep Forest Footer */}
          <div className="dk-store-footer-wrap">
            <svg
              className="dk-store-footer-wave"
              viewBox="0 0 1440 80"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0,48 C240,86 480,10 720,42 C960,74 1200,8 1440,36 L1440,80 L0,80 Z"
                fill="currentColor"
              />
            </svg>
            <footer className="dk-store-footer">
              {/* Subtle organic decorative glow */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: -80,
                  bottom: -80,
                  width: 300,
                  height: 300,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0) 70%)',
                  pointerEvents: 'none',
                }}
              />
              <div className="dk-marketplace-container dk-store-footer-grid" style={{ position: 'relative' }}>
                <div>
                  <Logo inverted size="md" showTagline={false} />
                  <p style={{ margin: '12px 0 0', fontSize: 13.5, color: '#9FC7B8', maxWidth: 240, lineHeight: 1.55 }}>
                    {locale === 'so' ? t('taglineSo') : t('taglineEn')} — {t('heroSubhead')}
                  </p>
                </div>

                <div>
                  <h2>{locale === 'so' ? 'Xiriirro muhiim ah' : 'Useful Links'}</h2>
                  <Link href="/">{t('home')}</Link>
                  <Link href="/products">{t('products')}</Link>
                  <Link href="/wholesale">{t('wholesale')}</Link>
                  <Link href="/shops">{t('shops')}</Link>
                  <Link href="/restaurants">{t('restaurants')}</Link>
                  <Link href="/seller">{t('sellerCenter')}</Link>
                </div>

                <div>
                  <h2>{locale === 'so' ? 'Na raac' : 'Follow Us'}</h2>
                  <div className="dk-store-social-row">
                    <a href="#facebook" aria-label="Facebook">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                      </svg>
                    </a>
                    <a href="#instagram" aria-label="Instagram">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <rect x="2" y="2" width="20" height="20" rx="5" />
                        <circle cx="12" cy="12" r="4" />
                        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                      </svg>
                    </a>
                    <a href="#youtube" aria-label="YouTube">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.8 12 4.8 12 4.8s-5.93 0-7.64.44a2.75 2.75 0 0 0-1.94 1.95A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.44 7.64.44 7.64.44s5.93 0 7.64-.44a2.75 2.75 0 0 0 1.94-1.95A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15.1V8.9l5.2 3.1-5.2 3.1Z" />
                      </svg>
                    </a>
                    <a href="#x" aria-label="X">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    </a>
                  </div>
                  <Link href={authUser?.accountType === 'SELLER' ? '/seller' : '/account'}>
                    {authUser?.accountType === 'SELLER' ? t('sellerCenter') : 'Buyer Dashboard'}
                  </Link>
                  <Link href="/orders">{t('orders')}</Link>
                  <Link href="/wishlist">{t('wishlistTitle')}</Link>
                  <Link href="/account/profile">{t('profile')}</Link>
                  <Link href="/account/rfqs">{t('myRfqs')}</Link>
                </div>

                <div>
                  <h2>Newsletter</h2>
                  <p style={{ margin: '0 0 12px', fontSize: 13, color: '#9FC7B8', lineHeight: 1.5 }}>
                    {locale === 'so'
                      ? 'Hel wararkii ugu dambeeyay iyo qiimo-dhimista gaarka ah'
                      : 'Receive our latest updates and exclusive offers'}
                  </p>
                  <form onSubmit={handleNewsletter} className="dk-store-newsletter">
                    <input
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(event) => setNewsletterEmail(event.target.value)}
                      placeholder={locale === 'so' ? 'Cinwaanka iimaylka' : 'Your email address'}
                      aria-label="Newsletter email"
                    />
                    <button type="submit" aria-label="Subscribe">
                      <Send size={15} aria-hidden="true" />
                    </button>
                  </form>
                  {newsletterDone ? (
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: '#6EE7B7' }}>
                      {locale === 'so' ? 'Waad is-diiwaangelisay!' : 'Thanks for subscribing!'}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="dk-marketplace-container dk-store-footer-bottom" style={{ position: 'relative' }}>
                <span>© {new Date().getFullYear()} DUKAAMO. {locale === 'so' ? 'Xuquuqda oo dhan way xifdisan tahay.' : 'All rights reserved.'}</span>
                <div className="dk-store-footer-bottom-links">
                  <Link href="/products">{locale === 'so' ? 'Shuruudaha' : 'Terms & Conditions'}</Link>
                  <span aria-hidden="true">|</span>
                  <Link href="/account/security">{locale === 'so' ? 'Sirta' : 'Privacy Policy'}</Link>
                </div>
              </div>
            </footer>
          </div>

          {/* Floating Toast Feedback */}
          {toastMessage ? (
            <div role="status" aria-live="polite" className="dk-store-toast">
              <CheckCircle2 size={17} color="#34D399" aria-hidden="true" />
              <span>{toastMessage}</span>
            </div>
          ) : null}
        </div>
      )}
    </MarketplaceChromeContext.Provider>
  );
}
