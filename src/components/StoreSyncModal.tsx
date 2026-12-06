import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Check,
  Webhook,
  Sparkles,
  Trash2,
  Plus,
  ClipboardPaste,
  Bookmark,
  Globe,
  ShieldCheck,
  LogIn,
} from 'lucide-react';
import { Product, ProductCategory, ProductSource } from '../types';
import {
  PAYHIP_BOOKMARKLET_CODE,
  PAYHIP_STORE_URL,
  STORE_OWNER_EMAIL,
  deleteSyncedProductFromFirestore,
  normalizeSyncedProduct,
  parseExternalStoreInput,
  saveSyncedProductsToFirestore,
} from '../utils/storeSync';
import { triggerHaptic } from '../utils/haptics';

interface StoreSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onOpenAuth: () => void;
  syncedProducts: Product[];
  onRefreshExternalCatalog: () => Promise<void>;
}

interface SyncStatusResponse {
  gumroadConfigured: boolean;
  webhookSecretConfigured: boolean;
  payhipStoreUrl: string;
  cachedExternalCount: number;
  lastAutoSyncAt: string | null;
  lastAutoSyncError: string | null;
}

export const StoreSyncModal: React.FC<StoreSyncModalProps> = ({
  isOpen,
  onClose,
  user,
  onOpenAuth,
  syncedProducts,
  onRefreshExternalCatalog,
}) => {
  const [activeTab, setActiveTab] = useState<'payhip' | 'gumroad' | 'automation' | 'manage'>('payhip');
  const [status, setStatus] = useState<SyncStatusResponse | null>(null);
  const [payhipUrlInput, setPayhipUrlInput] = useState(PAYHIP_STORE_URL);
  const [pasteInput, setPasteInput] = useState('');
  const [previewProducts, setPreviewProducts] = useState<Product[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Manual / Single product quick-publish fields
  const [singleTitle, setSingleTitle] = useState('');
  const [singlePrice, setSinglePrice] = useState('9.00');
  const [singleUrl, setSingleUrl] = useState('');
  const [singleImage, setSingleImage] = useState('');
  const [singleCategory, setSingleCategory] = useState<ProductCategory>('planners-organization');
  const [singleSource, setSingleSource] = useState<ProductSource>('payhip');
  const [singleDesc, setSingleDesc] = useState('');

  const isStoreOwner = Boolean(user?.email && user.emailVerified && user.email === STORE_OWNER_EMAIL);
  const webhookEndpoint = typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/store-sync` : '/api/webhooks/store-sync';

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/sync/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setStatus(data);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'auto';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      triggerHaptic('light');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback({ type: 'warning', message: 'Clipboard permission denied. Please select and copy manually.' });
    }
  };

  const handleFetchPayhipLive = async () => {
    if (!user || !isStoreOwner) {
      onOpenAuth();
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    triggerHaptic('medium');
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/sync/payhip-fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ storeUrl: payhipUrlInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ type: 'error', message: data.error || 'Could not reach Payhip fetch service.' });
        return;
      }
      if (data.cloudflareBlocked) {
        setFeedback({
          type: 'warning',
          message:
            'Payhip shields its storefront against cloud server requests (Cloudflare check). Use the 1-Click Bookmarklet or Paste Storefront HTML below — it takes 10 seconds and pulls every product cleanly.',
        });
        return;
      }
      if (Array.isArray(data.products) && data.products.length > 0) {
        const normalized = data.products.map((p: any) => normalizeSyncedProduct(p));
        setPreviewProducts(normalized);
        setFeedback({
          type: 'success',
          message: `Found ${normalized.length} Payhip product(s)! Review below and click "Publish Live to Website".`,
        });
      } else {
        setFeedback({
          type: 'warning',
          message: data.message || 'No product cards detected automatically. Try the 1-Click Bookmarklet or Paste Storefront HTML below.',
        });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error while attempting live Payhip sync.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setFeedback({ type: 'warning', message: 'Clipboard is empty. Run the Payhip bookmarklet or copy your Payhip page source first.' });
        return;
      }
      setPasteInput(clipText);
      const parsed = parseExternalStoreInput(clipText, 'payhip');
      setPreviewProducts(parsed);
      if (parsed.length > 0) {
        setFeedback({
          type: 'success',
          message: `Extracted ${parsed.length} product(s) from clipboard! Review and click "Publish Live to Website".`,
        });
      } else {
        setFeedback({
          type: 'warning',
          message: 'Could not find Payhip products in clipboard text. Make sure you ran the bookmarklet on payhip.com/KARTHIKRESI or copied the storefront HTML.',
        });
      }
    } catch {
      setFeedback({
        type: 'warning',
        message: 'Browser blocked automatic clipboard read — please click inside the text box below and press Ctrl+V (or Cmd+V).',
      });
    }
  };

  const handleParseManualText = () => {
    const parsed = parseExternalStoreInput(pasteInput, 'payhip');
    setPreviewProducts(parsed);
    if (parsed.length > 0) {
      setFeedback({
        type: 'success',
        message: `Parsed ${parsed.length} product(s). Review details below and publish live!`,
      });
    } else {
      setFeedback({
        type: 'warning',
        message: 'No Payhip/Gumroad products recognized. Paste Bookmarklet JSON, storefront HTML, or direct https://payhip.com/b/... links.',
      });
    }
  };

  const handlePublishPreview = async () => {
    if (!isStoreOwner) {
      onOpenAuth();
      return;
    }
    if (previewProducts.length === 0) return;
    setIsBusy(true);
    setFeedback(null);
    triggerHaptic('medium');
    try {
      const saved = await saveSyncedProductsToFirestore(previewProducts);
      await onRefreshExternalCatalog();
      setPreviewProducts([]);
      setPasteInput('');
      setFeedback({
        type: 'success',
        message: `Published ${saved} product(s) live to your EDSER website! Visitors can browse them immediately.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save synced products.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncGumroad = async () => {
    if (!user || !isStoreOwner) {
      onOpenAuth();
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    triggerHaptic('medium');
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/sync/gumroad', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ type: 'error', message: data.error || 'Gumroad sync failed.' });
        return;
      }
      const list: Product[] = Array.isArray(data.products) ? data.products.map((p: any) => normalizeSyncedProduct(p)) : [];
      if (list.length > 0) {
        await saveSyncedProductsToFirestore(list);
      }
      await onRefreshExternalCatalog();
      setFeedback({
        type: 'success',
        message: `Synced ${list.length} published product(s) from Gumroad straight to your live catalog!`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Failed to communicate with Gumroad sync endpoint.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleQuickAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStoreOwner) {
      onOpenAuth();
      return;
    }
    if (!singleTitle.trim() || !singleUrl.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const product = normalizeSyncedProduct({
        title: singleTitle.trim(),
        price: singlePrice,
        externalUrl: singleUrl.trim(),
        image: singleImage.trim(),
        category: singleCategory,
        source: singleSource,
        description: singleDesc.trim(),
      });
      await saveSyncedProductsToFirestore([product]);
      await onRefreshExternalCatalog();
      setSingleTitle('');
      setSingleUrl('');
      setSingleImage('');
      setSingleDesc('');
      setFeedback({ type: 'success', message: `"${product.title}" is now live on your website!` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Could not publish product.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteSynced = async (productId: string, title: string) => {
    if (!isStoreOwner) {
      onOpenAuth();
      return;
    }
    triggerHaptic('medium');
    try {
      await deleteSyncedProductFromFirestore(productId);
      setFeedback({ type: 'success', message: `Removed "${title}" from synced store catalog.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to delete product.' });
    }
  };

  const handleToggleProductCategory = async (product: Product) => {
    if (!isStoreOwner) return;
    const nextCat: ProductCategory =
      product.category === 'planners-organization' ? 'kids-activities' : 'planners-organization';
    const updated = normalizeSyncedProduct({ ...product, category: nextCat }, product.createdAt);
    await saveSyncedProductsToFirestore([updated]);
    triggerHaptic('light');
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-sync-title"
    >
      <div className="relative w-full max-w-4xl bg-[#FAF8F5] rounded-2xl shadow-2xl border border-[#EFE9E1] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Header */}
        <div className="px-6 py-5 bg-[#FFFDF9] border-b border-[#EFE9E1] flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#70826E]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Multi-Store Automation Hub</span>
            </div>
            <h2 id="store-sync-title" className="text-xl sm:text-2xl font-serif font-bold text-[#2D2A26] mt-0.5">
              Payhip & Gumroad Auto-Sync
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full text-stone-500 hover:text-[#2D2A26] hover:bg-[#F3EFEA] transition-colors"
            aria-label="Close Store Sync Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Owner Auth Gate Notice */}
        {!isStoreOwner && (
          <div className="mx-6 mt-4 p-4 rounded-xl bg-[#EEF2ED] border border-[#D5E0D4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-[#2D2A26]">
              <ShieldCheck className="w-4 h-4 text-[#70826E] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Store Owner Verification Required to Publish</span>
                <span className="text-stone-600">
                  Sign in with your verified Google account (<strong>{STORE_OWNER_EMAIL}</strong>) to sync and publish Payhip or Gumroad products live.
                </span>
              </div>
            </div>
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 bg-[#2D2A26] text-white rounded-lg font-semibold flex items-center gap-1.5 shrink-0 hover:bg-[#403C36]"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-6 pt-4 border-b border-[#EFE9E1] bg-[#FFFDF9] flex gap-2 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => {
              setActiveTab('payhip');
              setFeedback(null);
            }}
            className={`px-4 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'payhip'
                ? 'border-[#70826E] text-[#2D2A26]'
                : 'border-transparent text-stone-500 hover:text-[#2D2A26]'
            }`}
          >
            1. Sync Payhip Store
          </button>
          <button
            onClick={() => {
              setActiveTab('gumroad');
              setFeedback(null);
            }}
            className={`px-4 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'gumroad'
                ? 'border-[#70826E] text-[#2D2A26]'
                : 'border-transparent text-stone-500 hover:text-[#2D2A26]'
            }`}
          >
            2. Gumroad Live API
          </button>
          <button
            onClick={() => {
              setActiveTab('automation');
              setFeedback(null);
            }}
            className={`px-4 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'automation'
                ? 'border-[#70826E] text-[#2D2A26]'
                : 'border-transparent text-stone-500 hover:text-[#2D2A26]'
            }`}
          >
            3. Auto-Publish Webhooks
          </button>
          <button
            onClick={() => {
              setActiveTab('manage');
              setFeedback(null);
            }}
            className={`px-4 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'manage'
                ? 'border-[#70826E] text-[#2D2A26]'
                : 'border-transparent text-stone-500 hover:text-[#2D2A26]'
            }`}
          >
            Live Synced ({syncedProducts.length})
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-[#EEF2ED] border-[#C6D6C4] text-[#2D4A2B]'
                  : feedback.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#70826E]" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{feedback.message}</span>
            </div>
          )}

          {/* TAB 1: PAYHIP SYNC */}
          {activeTab === 'payhip' && (
            <div className="space-y-6">
              {/* Step A: Direct URL Check */}
              <div className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif font-bold text-base text-[#2D2A26] flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#70826E]" />
                    Fetch from Your Payhip Storefront
                  </h3>
                  <a
                    href={PAYHIP_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-[#70826E] hover:underline flex items-center gap-1"
                  >
                    <span>Open Store</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={payhipUrlInput}
                    onChange={(e) => setPayhipUrlInput(e.target.value)}
                    placeholder="https://payhip.com/KARTHIKRESI"
                    className="flex-1 px-3.5 py-2.5 bg-white border border-[#EFE9E1] rounded-lg text-xs sm:text-sm text-[#2D2A26] outline-none focus:border-[#70826E]"
                  />
                  <button
                    onClick={handleFetchPayhipLive}
                    disabled={isBusy}
                    className="px-5 py-2.5 bg-[#2D2A26] text-white text-xs font-semibold rounded-lg hover:bg-[#403C36] disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                    <span>Fetch Payhip Products</span>
                  </button>
                </div>
              </div>

              {/* Step B: 1-Click Bookmarklet (Passes Cloudflare in owner's browser) */}
              <div className="bg-[#EEF2ED]/70 border border-[#D5E0D4] rounded-xl p-5 space-y-3">
                <h3 className="font-serif font-bold text-base text-[#2D2A26] flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[#70826E]" />
                  1-Click Payhip Browser Sync (Recommended — Bypasses Cloudflare)
                </h3>
                <p className="text-xs text-[#4A453E] leading-relaxed">
                  Because Payhip blocks automated server requests with Cloudflare security, this bookmarklet runs directly inside your own browser while you are viewing{' '}
                  <strong>payhip.com/KARTHIKRESI</strong> and captures every product title, price, thumbnail, and checkout link in 1 click.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={PAYHIP_BOOKMARKLET_CODE}
                    onClick={(e) => {
                      e.preventDefault();
                      copyText(PAYHIP_BOOKMARKLET_CODE, 'bookmarklet');
                    }}
                    className="px-4 py-2 bg-[#70826E] text-white text-xs font-semibold rounded-lg hover:bg-[#5E6E5D] inline-flex items-center gap-2 cursor-grab"
                    title="Drag this button to your browser bookmarks bar, or click to copy"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Drag to Bookmarks Bar: Sync Payhip to EDSER</span>
                  </a>

                  <button
                    onClick={() => copyText(PAYHIP_BOOKMARKLET_CODE, 'bookmarklet')}
                    className="px-3.5 py-2 bg-white border border-[#D5E0D4] text-[#2D2A26] text-xs font-semibold rounded-lg hover:bg-[#FAF8F5] flex items-center gap-1.5"
                  >
                    {copiedKey === 'bookmarklet' ? <Check className="w-3.5 h-3.5 text-[#70826E]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'bookmarklet' ? 'Copied Code' : 'Copy Bookmarklet URL'}</span>
                  </button>
                </div>

                <ol className="text-[11px] text-[#4A453E] list-decimal list-inside space-y-1 pt-1">
                  <li>Drag the green button above to your bookmarks bar (or create a bookmark and paste the copied URL).</li>
                  <li>Open <a href={PAYHIP_STORE_URL} target="_blank" rel="noopener noreferrer" className="underline font-medium">payhip.com/KARTHIKRESI</a> in a browser tab and click the bookmark.</li>
                  <li>Return here and click <strong>Paste Captured Products</strong> below!</li>
                </ol>
              </div>

              {/* Step C: Paste Clipboard / HTML / Links */}
              <div className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif font-bold text-sm text-[#2D2A26]">
                    Import from Clipboard, Payhip Page HTML, or Product URLs
                  </h3>
                  <button
                    onClick={handlePasteFromClipboard}
                    className="px-3.5 py-1.5 bg-[#70826E] text-white text-xs font-semibold rounded-lg hover:bg-[#5E6E5D] flex items-center gap-1.5"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste Captured Products</span>
                  </button>
                </div>

                <textarea
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  rows={4}
                  placeholder="Paste Bookmarklet JSON, Payhip storefront page HTML source (Ctrl+U -> Ctrl+A -> Ctrl+C), or product links (https://payhip.com/b/...)"
                  className="w-full p-3 bg-white border border-[#EFE9E1] rounded-lg text-xs font-mono text-[#2D2A26] outline-none focus:border-[#70826E]"
                />

                <div className="flex justify-end">
                  <button
                    onClick={handleParseManualText}
                    disabled={!pasteInput.trim()}
                    className="px-4 py-2 bg-[#2D2A26] text-white text-xs font-semibold rounded-lg hover:bg-[#403C36] disabled:opacity-40"
                  >
                    Parse & Preview Products
                  </button>
                </div>
              </div>

              {/* Parsed Preview List */}
              {previewProducts.length > 0 && (
                <div className="bg-[#FFFDF9] border-2 border-[#70826E] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-serif font-bold text-base text-[#2D2A26]">
                        Ready to Publish ({previewProducts.length} products)
                      </h4>
                      <p className="text-xs text-stone-500">
                        Verify titles, prices, and categories before making them live on your storefront.
                      </p>
                    </div>
                    <button
                      onClick={handlePublishPreview}
                      disabled={isBusy}
                      className="px-5 py-2.5 bg-[#70826E] text-white text-xs font-semibold rounded-lg hover:bg-[#5E6E5D] disabled:opacity-50 flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isBusy ? 'Publishing...' : 'Publish Live to Website'}</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {previewProducts.map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={p.image}
                            alt=""
                            className="w-12 h-12 rounded-md object-cover bg-stone-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#2D2A26] truncate">{p.title}</p>
                            <p className="text-stone-500 truncate">{p.externalUrl}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-[#2D2A26]">${p.price.toFixed(2)}</span>
                          <select
                            value={p.category}
                            onChange={(e) => {
                              const nextCat = e.target.value as ProductCategory;
                              setPreviewProducts((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        category: nextCat,
                                        categoryLabel:
                                          nextCat === 'kids-activities'
                                            ? 'Kids’ Activities'
                                            : 'Planners & Organization',
                                      }
                                    : item
                                )
                              );
                            }}
                            className="px-2 py-1 bg-white border border-[#EFE9E1] rounded text-xs"
                          >
                            <option value="planners-organization">Planners & Org</option>
                            <option value="kids-activities">Kids’ Activities</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step D: Quick Single Product Add */}
              <form onSubmit={handleQuickAddSingle} className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-5 space-y-4">
                <h3 className="font-serif font-bold text-sm text-[#2D2A26] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#70826E]" />
                  Or Add a Payhip / Gumroad Product Directly
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={singleTitle}
                    onChange={(e) => setSingleTitle(e.target.value)}
                    placeholder="Product Title (e.g. Monthly Budget Planner)"
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  />
                  <input
                    type="url"
                    required
                    value={singleUrl}
                    onChange={(e) => setSingleUrl(e.target.value)}
                    placeholder="Product Link (https://payhip.com/b/... or Gumroad link)"
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={singlePrice}
                    onChange={(e) => setSinglePrice(e.target.value)}
                    placeholder="Price USD (e.g. 9.00)"
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  />
                  <input
                    type="url"
                    value={singleImage}
                    onChange={(e) => setSingleImage(e.target.value)}
                    placeholder="Cover Image HTTPS URL (optional)"
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  />
                  <select
                    value={singleCategory}
                    onChange={(e) => setSingleCategory(e.target.value as ProductCategory)}
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  >
                    <option value="planners-organization">Planners & Organization</option>
                    <option value="kids-activities">Kids’ Activities</option>
                  </select>
                  <select
                    value={singleSource}
                    onChange={(e) => setSingleSource(e.target.value as ProductSource)}
                    className="px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg outline-none focus:border-[#70826E]"
                  >
                    <option value="payhip">Payhip Store</option>
                    <option value="gumroad">Gumroad Store</option>
                  </select>
                </div>

                <textarea
                  value={singleDesc}
                  onChange={(e) => setSingleDesc(e.target.value)}
                  rows={2}
                  placeholder="Short description of what is included..."
                  className="w-full px-3 py-2 bg-white border border-[#EFE9E1] rounded-lg text-xs outline-none focus:border-[#70826E]"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="px-4 py-2 bg-[#2D2A26] text-white text-xs font-semibold rounded-lg hover:bg-[#403C36] disabled:opacity-50"
                  >
                    Publish Product Live
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: GUMROAD LIVE API */}
          {activeTab === 'gumroad' && (
            <div className="space-y-5">
              <div className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif font-bold text-lg text-[#2D2A26]">
                      Gumroad REST API Auto-Poller
                    </h3>
                    <p className="text-xs text-stone-600 mt-1">
                      When configured, your server automatically checks Gumroad every 5 minutes and makes any newly published Gumroad products live on EDSER automatically.
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-md text-xs font-semibold ${
                      status?.gumroadConfigured
                        ? 'bg-[#EEF2ED] text-[#2D4A2B]'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {status?.gumroadConfigured ? 'Token Connected' : 'Setup Required'}
                  </span>
                </div>

                {status?.gumroadConfigured ? (
                  <div className="space-y-3 pt-2">
                    {status.lastAutoSyncAt && (
                      <p className="text-xs text-stone-500">
                        Last automatic sync: {new Date(status.lastAutoSyncAt).toLocaleString()}
                      </p>
                    )}
                    <button
                      onClick={handleSyncGumroad}
                      disabled={isBusy}
                      className="px-5 py-2.5 bg-[#70826E] text-white text-xs font-semibold rounded-lg hover:bg-[#5E6E5D] disabled:opacity-50 flex items-center gap-2"
                    >
                      <RefreshCw className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>Sync All Gumroad Products Now</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg p-4 space-y-2 text-xs text-[#4A453E]">
                    <p className="font-semibold text-[#2D2A26]">How to enable automatic Gumroad sync:</p>
                    <ol className="list-decimal list-inside space-y-1.5">
                      <li>In Gumroad, open <strong>Settings → Advanced → Applications</strong>, create an app, and generate your Access Token.</li>
                      <li>In your hosting dashboard (Render Environment Variables or AI Studio Secrets), add <code className="bg-white px-1.5 py-0.5 rounded border">GUMROAD_ACCESS_TOKEN</code> with your token.</li>
                      <li>Restart or redeploy — your server will immediately pull all published Gumroad products and keep checking every 5 minutes automatically.</li>
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: AUTO-PUBLISH WEBHOOKS */}
          {activeTab === 'automation' && (
            <div className="space-y-5">
              <div className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif font-bold text-lg text-[#2D2A26] flex items-center gap-2">
                    <Webhook className="w-5 h-5 text-[#70826E]" />
                    Real-Time Automation Webhook (Payhip, Gumroad, Make, Zapier)
                  </h3>
                  <span
                    className={`px-3 py-1 rounded-md text-xs font-semibold ${
                      status?.webhookSecretConfigured
                        ? 'bg-[#EEF2ED] text-[#2D4A2B]'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {status?.webhookSecretConfigured ? 'Webhook Secret Active' : 'Add STORE_SYNC_WEBHOOK_SECRET'}
                  </span>
                </div>

                <p className="text-xs text-[#4A453E] leading-relaxed">
                  To automatically publish products to your website the moment you add them to Payhip or Gumroad, connect a free automation trigger (in <strong>Make.com</strong>, <strong>Zapier</strong>, <strong>OttoKit</strong>, or <strong>Pipedream</strong>) to POST new product data to this endpoint:
                </p>

                <div className="flex items-center gap-2 bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg p-3">
                  <code className="text-xs font-mono text-[#2D2A26] flex-1 break-all">
                    POST {webhookEndpoint}
                  </code>
                  <button
                    onClick={() => copyText(webhookEndpoint, 'webhook')}
                    className="px-3 py-1.5 bg-white border border-[#EFE9E1] rounded text-xs font-semibold hover:bg-stone-50 flex items-center gap-1 shrink-0"
                  >
                    {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-[#70826E]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'webhook' ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-[#2D2A26]">1. Configure Secret Header</p>
                    <p className="text-stone-600 leading-relaxed">
                      Set <code className="bg-white px-1 py-0.5 rounded border">STORE_SYNC_WEBHOOK_SECRET</code> in your Render / AI Studio environment variables, then send that secret in the{' '}
                      <code className="bg-white px-1 py-0.5 rounded border">x-webhook-secret</code> request header.
                    </p>
                  </div>

                  <div className="bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-[#2D2A26]">2. Connect Payhip & Gumroad</p>
                    <p className="text-stone-600 leading-relaxed">
                      • <strong>Gumroad</strong>: Built-in 5-minute server auto-polling works without Zapier once <code className="bg-white px-1 py-0.5 rounded border">GUMROAD_ACCESS_TOKEN</code> is set.<br />
                      • <strong>Payhip</strong>: Trigger Make.com / Zapier / Pipedream when you create a product (or email notification parser) and POST JSON to this webhook.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#2D2A26]">Example JSON Payload:</p>
                  <pre className="p-3 bg-stone-900 text-stone-100 rounded-lg text-[11px] overflow-x-auto">
{`{
  "title": "Spring Botanical Daily Planner",
  "price": 12.00,
  "description": "Printable A4 & US Letter daily reflection templates",
  "image": "https://payhip.com/cdn-cgi/...",
  "externalUrl": "https://payhip.com/b/yourSlug",
  "source": "payhip",
  "category": "planners-organization"
}`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MANAGE LIVE SYNCED PRODUCTS */}
          {activeTab === 'manage' && (
            <div className="space-y-4">
              {syncedProducts.length === 0 ? (
                <div className="text-center py-12 bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl space-y-2">
                  <Globe className="w-8 h-8 text-stone-400 mx-auto" />
                  <h3 className="font-serif font-bold text-base text-[#2D2A26]">No External Store Products Synced Yet</h3>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Import products from Payhip, connect your Gumroad API token, or trigger an automation webhook to see them listed live here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {syncedProducts.map((product) => (
                    <div
                      key={product.id}
                      className="bg-[#FFFDF9] border border-[#EFE9E1] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={product.image}
                          alt={product.title}
                          className="w-14 h-14 rounded-lg object-cover bg-stone-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#70826E]">
                            <span>{product.source || 'synced'}</span>
                            <span>·</span>
                            <span>${product.price.toFixed(2)}</span>
                          </div>
                          <h4 className="font-serif font-bold text-sm text-[#2D2A26] truncate">{product.title}</h4>
                          {product.externalUrl && (
                            <a
                              href={product.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-stone-500 hover:text-[#70826E] inline-flex items-center gap-1 truncate max-w-xs"
                            >
                              <span className="truncate">{product.externalUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isStoreOwner && (
                          <>
                            <button
                              onClick={() => handleToggleProductCategory(product)}
                              className="px-3 py-1.5 bg-[#FAF8F5] border border-[#EFE9E1] rounded-lg text-xs font-medium text-[#2D2A26] hover:bg-[#EEF2ED]"
                              title="Switch catalog category"
                            >
                              {product.category === 'kids-activities' ? 'Kids’ Activities' : 'Planners & Org'}
                            </button>
                            <button
                              onClick={() => handleDeleteSynced(product.id, product.title)}
                              className="p-2 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                              aria-label={`Remove ${product.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
