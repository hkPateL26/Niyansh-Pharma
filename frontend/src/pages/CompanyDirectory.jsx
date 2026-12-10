import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import SkeletonLoader from '../components/SkeletonLoader';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import { EnterpriseReveal, SplitWordReveal, ScrollProgressBar } from '../components/EnterpriseMotion';
import { gsap, ScrollTrigger, ensureScrollTrigger, isReducedMotion } from '../utils/scrollEngine';
import { 
  Building2, Search, ExternalLink, ShieldCheck, MapPin, 
  Layers, Package, ChevronLeft, ChevronRight, X, ArrowUpDown,
  Filter, CheckCircle2
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { queryClient } from '../utils/queryClient';
import usePageSeo from '../hooks/usePageSeo';

function CompanyDirectory() {
  const { t } = useLanguage();
  usePageSeo({
    title: 'Pharmaceutical Manufacturers & Brands Directory | Niyansh Pharma',
    description:
      'Authorized wholesale stockist for top Indian & multinational pharma companies including Abbott, Cipla, Sun Pharma, Mankind, Alkem, Zydus, and Lupin.',
    path: '/companies',
  });
  const dirRootRef = useRef(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('priority');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(24);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const categories = [
    'All',
    'Diagnostics & Formulations',
    'Formulations & Cosmeceuticals',
    'Respiratory & Multi-Specialty',
    'Cardiovascular & Biologicals',
    'Biosimilars & Critical Care',
    'NDDS & Pain Management',
    'Critical Care & Injectables',
    'Ophthalmology & Dermatology',
    'Anti-infectives & Gynecology',
    'Gastroenterology & Generics',
    'Cardiovascular & CNS',
    'Surgical & Medical Supplies',
    'Pharmaceutical Formulations'
  ];

  const getCleanLogoUrl = (company) => {
    if (company.logoUrl && !company.logoUrl.includes('ui-avatars.com')) {
      return company.logoUrl;
    }
    const clean = (company.name || '').replace(/\([^)]*\)/g, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const initials = words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(initials || 'NP')}&background=0284c7&color=ffffff&size=120&bold=true`;
  };

  // Fetch companies from backend with 0ms TanStack Query cache hydration
  const fetchCompanies = useCallback(async (isSilent = false) => {
    const queryParams = new URLSearchParams({
      page,
      limit,
      sort: sortOrder === 'priority' ? 'newest' : sortOrder,
    });
    if (searchTerm.trim()) queryParams.set('search', searchTerm.trim());
    if (selectedCategory !== 'All') queryParams.set('category', selectedCategory);
    const queryStr = queryParams.toString();

    const cached = queryClient.getQueryData(['companies', queryStr]);
    if (!isSilent && cached && cached.success) {
      let comps = [...(cached.companies || [])];
      if (sortOrder === 'productsDesc') {
        comps.sort((a, b) => (b.productCount || 0) - (a.productCount || 0));
      } else if (sortOrder === 'nameAsc') {
        comps.sort((a, b) => a.name.localeCompare(b.name));
      } else if (sortOrder === 'nameDesc') {
        comps.sort((a, b) => b.name.localeCompare(a.name));
      }
      setCompanies(comps);
      setTotal(cached.total || comps.length);
      setTotalPages(cached.pages || 1);
      setLoading(false);
    } else if (!isSilent) {
      setLoading(true);
    }

    try {
      const data = await queryClient.fetchQuery({
        queryKey: ['companies', queryStr],
        staleTime: isSilent ? 0 : 60000,
        queryFn: async () => {
          const res = await fetch(`/api/companies?${queryStr}`, {
            headers: (isSilent || cached) ? { 'x-silent-request': 'true' } : {}
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        }
      });

      if (data.success) {
        let comps = [...(data.companies || [])];
        if (sortOrder === 'productsDesc') {
          comps.sort((a, b) => (b.productCount || 0) - (a.productCount || 0));
        } else if (sortOrder === 'nameAsc') {
          comps.sort((a, b) => a.name.localeCompare(b.name));
        } else if (sortOrder === 'nameDesc') {
          comps.sort((a, b) => b.name.localeCompare(a.name));
        }
        setCompanies(comps);
        setTotal(data.total || comps.length);
        setTotalPages(data.pages || 1);
      }
    } catch (err) {
      console.error('Error fetching company directory:', err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [page, limit, sortOrder, selectedCategory, searchTerm]);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  // Live multi-tab sync for companies directory
  useLiveSync((event) => {
    if (event.type === SYNC_EVENTS.COMPANY_MUTATED || event.type === 'TAB_FOCUSED_REVALIDATE') {
      fetchCompanies(true);
    }
  }, [fetchCompanies]);

  useEffect(() => {
    if (loading || companies.length === 0 || isReducedMotion() || !dirRootRef.current) return undefined;
    ensureScrollTrigger();
    const mm = gsap.matchMedia();

    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const cards = dirRootRef.current.querySelectorAll('.np-batch-company');
        if (!cards.length) return;
        gsap.set(cards, { opacity: 0, y: 14 });
        ScrollTrigger.batch(cards, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.34,
              stagger: 0.045,
              ease: 'power2.out',
              overwrite: true,
            }),
        });
      }, dirRootRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [loading, companies]);

  return (
    <div ref={dirRootRef} style={{ backgroundColor: 'var(--bg-light)', minHeight: '80dvh', padding: '16px 0 44px' }}>
      <ScrollProgressBar />
      <div className="container">
        
        {/* Header Hero Section */}
        <EnterpriseReveal>
          <div style={{ textAlign: 'center', marginBottom: '16px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', color: 'var(--primary-blue)', padding: '5px 12px', borderRadius: '6px', fontSize: 'clamp(0.74rem, 2.4vw, 0.82rem)', fontWeight: '700', marginBottom: '10px', maxWidth: '100%' }}>
              <Building2 size={16} style={{ flexShrink: 0 }} /> <span>{t('companies.title', 'Authorized Manufacturers & Partners Directory')}</span>
            </div>
            <SplitWordReveal
              as="h1"
              text={t('companies.title', 'Browse Pharmaceutical Companies & Brands')}
              style={{ fontSize: 'clamp(1.55rem, 4.5vw, 2.4rem)', color: 'var(--text-dark)', margin: '0 0 8px', fontWeight: '800', lineHeight: 1.2 }}
            />
            <p style={{ color: 'var(--text-medium)', fontSize: 'clamp(0.9rem, 2.5vw, 1.05rem)', maxWidth: '720px', margin: '0 auto', lineHeight: 1.6 }}>
              {t('companies.subtitle', 'Discover authorized formulation manufacturers, critical care laboratories, and certified medical surgical suppliers distributed wholesale across Gujarat by Niyansh Pharma.')}
            </p>
          </div>
        </EnterpriseReveal>

        {/* Search & Filter Toolbar */}
        <div className="card" style={{ padding: '16px 20px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', flex: '1 1 260px', width: '100%', maxWidth: '520px' }}>
              <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
              <input 
                type="text" 
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder={t('companies.searchPlaceholder', 'Search companies, location, or specialty...')}
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                style={{ width: '100%', padding: '10px 16px 10px 42px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none' }}
              />
              {searchTerm && (
                <button 
                  onClick={() => { setSearchTerm(''); setPage(1); }}
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}
                  aria-label={t('hero.clearSearchAria', 'Clear search')}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Sort & Limit Dropdowns */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', width: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ArrowUpDown size={15} color="var(--text-medium)" />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-medium)', fontWeight: '600' }}>{t('products.sortBy', 'Sort by')}:</span>
                <select
                  value={sortOrder}
                  onChange={(e) => { setSortOrder(e.target.value); setPage(1); }}
                  style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: '#fff', color: 'var(--text-dark)' }}
                >
                  <option value="priority">{t('products.sortPopular', 'Featured & Priority')}</option>
                  <option value="productsDesc">{t('companies.productsCount', 'Most Products First')}</option>
                  <option value="nameAsc">{t('products.sortNameAsc', 'Name: A to Z')}</option>
                  <option value="nameDesc">{t('products.sortNameDesc', 'Name: Z to A')}</option>
                </select>
              </div>

              <select
                value={limit}
                onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: '#fff', color: 'var(--text-dark)' }}
              >
                <option value={24}>{t('companies.perPage', '{{count}} / page', { count: 24 })}</option>
                <option value={48}>{t('companies.perPage', '{{count}} / page', { count: 48 })}</option>
                <option value={96}>{t('companies.perPage', '{{count}} / page', { count: 96 })}</option>
              </select>
            </div>
          </div>

          {/* Category Filter Pills - App-like Touch Scroll with No Ugly Scrollbar */}
          <div 
            className="no-scrollbar touch-scroll-row"
            style={{ 
              display: 'flex', 
              gap: '8px', 
              overflowX: 'auto', 
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              paddingBottom: '4px', 
              marginTop: '14px', 
              borderTop: '1px solid #f1f5f9', 
              paddingTop: '12px',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => { setSelectedCategory(cat); setPage(1); }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: active ? '700' : '500',
                    whiteSpace: 'nowrap',
                    border: active ? '1px solid var(--primary-blue)' : '1px solid #e2e8f0',
                    backgroundColor: active ? 'var(--primary-blue)' : '#fff',
                    color: active ? '#fff' : 'var(--text-medium)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    flexShrink: 0
                  }}
                >
                  {cat === 'All' ? t('companies.allCompanies', 'All Companies') : t(`companies.specialties.${cat}`, cat)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Filters Summary */}
        {(searchTerm || selectedCategory !== 'All' || sortOrder !== 'priority') && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', fontSize: '0.9rem', color: 'var(--text-medium)' }}>
            <div>
              {t('products.showing', 'Showing')} <strong>{total}</strong> {t('companies.productsCount', 'companies')}
            </div>
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('All');
                setSortOrder('priority');
                setPage(1);
              }}
              style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem' }}
            >
              <X size={14} /> {t('products.resetFilters', 'Clear all filters')}
            </button>
          </div>
        )}

        {/* Company Cards Grid */}
        {loading ? (
          <SkeletonLoader variant="company-grid" count={limit > 12 ? 8 : limit} />
        ) : companies.length === 0 ? (
          <div className="card" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <Building2 size={40} color="var(--text-light)" style={{ margin: '0 auto 15px' }} />
            <h3 style={{ margin: '0 0 8px', color: 'var(--text-dark)' }}>{t('companies.noCompaniesFound', 'No pharmaceutical companies found')}</h3>
            <p style={{ color: 'var(--text-medium)', margin: 0, fontSize: '0.9rem' }}>
              {t('companies.searchFilterHint', 'No companies match your search criteria. Try clearing the filter or search keyword.')}
            </p>
          </div>
        ) : (
          <div className="responsive-company-grid">
            {companies.map((company) => {
              const targetUrl = `/companies/${company.slug || company._id}`;

              return (
                <div 
                  key={company._id} 
                  className="card card-hover-pharma np-batch-company"
                  style={{
                    padding: '0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                    border: '1px solid var(--border-light)'
                  }}
                >
                  {/* Card Header Media */}
                  <div style={{ padding: '18px 18px 12px', backgroundColor: 'var(--bg-surface-alt)', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{
                      width: '58px',
                      height: '58px',
                      borderRadius: '12px',
                      backgroundColor: '#fff',
                      border: '1px solid var(--border-light)',
                      padding: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                      boxShadow: '0 2px 4px rgba(0,0,0,0.04)'
                    }}>
                      <img 
                        src={getCleanLogoUrl(company)}
                        alt={t('companies.logoAlt', { name: company.name })}
                        loading="lazy"
                        style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        onError={(e) => {
                          e.target.onerror = null;
                          const clean = (company.name || '').replace(/\([^)]*\)/g, '').trim();
                          const words = clean.split(/\s+/).filter(Boolean);
                          const initials = words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
                          e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(initials || 'NP')}&background=0A365C&color=ffffff&size=120&bold=true`;
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
                        <Link 
                          to={targetUrl}
                          style={{ textDecoration: 'none', color: 'var(--text-dark)', flex: 1 }}
                        >
                          <h3 
                            style={{ 
                              fontSize: '1.02rem', 
                              margin: 0, 
                              fontWeight: '700', 
                              lineHeight: 1.35, 
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              wordBreak: 'break-word',
                              minHeight: '2.6rem'
                            }} 
                            title={company.name}
                          >
                            {company.name}
                          </h3>
                        </Link>
                        {company.isVerified !== false && (
                          <span title={t('companies.verifiedPartnerTitle', 'Verified Wholesale Partner')} style={{ flexShrink: 0, marginTop: '2px' }}>
                            <ShieldCheck size={16} color="#0284c7" fill="#e0f2fe" />
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontSize: '0.8rem', color: 'var(--text-medium)' }}>
                        <MapPin size={13} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {company.location || 'India'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--primary-blue)', backgroundColor: 'rgba(26, 86, 160, 0.08)', padding: '3px 8px', borderRadius: '6px', lineHeight: 1.3, whiteSpace: 'normal', wordBreak: 'break-word' }}>
                        {company.category || 'Pharmaceuticals'}
                      </span>

                      <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--pharma-teal, #0f766e)', backgroundColor: '#f0fdfa', border: '1px solid #ccfbf1', padding: '3px 9px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: 'var(--font-family-mono)' }}>
                        <Package size={12} /> {company.productCount || 0} {t('companies.productsCount', 'Products')}
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-medium)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {company.description || t('companies.directProcurement', 'Supplying certified pharmaceuticals and healthcare formulations across Gujarat.')}
                    </p>

                    {company.specialties && company.specialties.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: 'auto', paddingTop: '4px' }}>
                        {company.specialties.slice(0, 3).map((spec, i) => (
                          <span key={i} style={{ fontSize: '0.68rem', color: '#475569', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                            {spec}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions (Uniform Layout Regardless of Product Count) */}
                  <div style={{ padding: '12px 16px', backgroundColor: 'var(--bg-card)', borderTop: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '20px' }}>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-light)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={12} color="#059669" />
                        {t('companies.featuredBadge', 'Authorized Distributor')}
                      </span>

                      {company.websiteUrl && (
                        <a
                          href={company.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', color: 'var(--primary-blue)', textDecoration: 'none', fontWeight: '700', whiteSpace: 'nowrap', flexShrink: 0 }}
                          title={t('companies.visitWebsiteTitle', 'Visit official website')}
                        >
                          Site <ExternalLink size={12} />
                        </a>
                      )}
                    </div>

                    <Link
                      to={targetUrl}
                      className="btn btn-primary btn-sm"
                      style={{ width: '100%', fontSize: '0.82rem', padding: '8px 14px', textDecoration: 'none', textAlign: 'center', justifyContent: 'center', boxSizing: 'border-box' }}
                    >
                      {t('companies.viewProducts', 'View All Products')} ({company.productCount || 0})
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="card" style={{ padding: '16px 24px', marginTop: '35px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-medium)' }}>
              {t('products.showing', 'Showing')} {page} / {totalPages} ({total} {t('companies.productsCount', 'companies')})
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                disabled={page === 1}
                className="btn btn-outline btn-sm"
                style={{ padding: '6px 12px', opacity: page === 1 ? 0.5 : 1, cursor: page === 1 ? 'not-allowed' : 'pointer', gap: '4px' }}
              >
                <ChevronLeft size={16} /> {t('products.prevPage', 'Previous')}
              </button>

              <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)', padding: '0 8px' }}>
                {page} / {totalPages}
              </span>

              <button
                onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                disabled={page >= totalPages}
                className="btn btn-outline btn-sm"
                style={{ padding: '6px 12px', opacity: page >= totalPages ? 0.5 : 1, cursor: page >= totalPages ? 'not-allowed' : 'pointer', gap: '4px' }}
              >
                {t('products.nextPage', 'Next')} <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export default CompanyDirectory;
