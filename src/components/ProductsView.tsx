import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ImagePlus,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRODUCT_CURRENCIES,
  type BusinessRecord,
  type ProductCurrencyCode,
  type ProductRecord,
} from '../types.ts';
import {
  createProduct,
  deleteProduct,
  formatMoney,
  MAX_PRODUCT_IMAGE_LENGTH,
  updateProduct,
} from '../lib/firestoreService.ts';

interface ProductsViewProps {
  business: BusinessRecord;
  products: ProductRecord[];
}

function ProductImage({
  src,
  alt,
  className,
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F1F5F9] text-[#94A3B8] ${className || ''}`}
      >
        <Package className="w-6 h-6 mb-1" />
        <span className="text-[11px] font-medium px-2 text-center line-clamp-1 text-[#64748B]">
          Pa foto
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className || ''}`}
    />
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Skedari i fotos nuk u lexua dot.'));
      el.src = objectUrl;
    });

    const attempts = [
      { maxDim: 640, quality: 0.78 },
      { maxDim: 520, quality: 0.7 },
      { maxDim: 420, quality: 0.62 },
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height, 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Shfletuesi nuk mbështet përpunimin e fotos.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (dataUrl.length <= MAX_PRODUCT_IMAGE_LENGTH) {
        return dataUrl;
      }
    }

    throw new Error('Fotoja është shumë e rëndë pas ngjeshjes. Zgjidhni një foto më të vogël.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProductsView({ business, products }: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | ProductCurrencyCode>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'out'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<ProductCurrencyCode>('EUR');
  const [imageUrl, setImageUrl] = useState('');
  const [inStock, setInStock] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [pageError, setPageError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [deletingId, setDeletingId] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const canEdit =
    business.subscriptionStatus === 'active' || business.subscriptionStatus === 'trial';

  const stats = useMemo(() => {
    const inStockCount = products.filter((p) => p.inStock).length;
    const outStockCount = products.length - inStockCount;
    const byAll = products.filter((p) => p.currency === 'ALL').length;
    const byEur = products.filter((p) => p.currency === 'EUR').length;
    const byMkd = products.filter((p) => p.currency === 'MKD').length;
    return { inStockCount, outStockCount, byAll, byEur, byMkd };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (currencyFilter !== 'all' && p.currency !== currencyFilter) return false;
      if (stockFilter === 'in' && !p.inStock) return false;
      if (stockFilter === 'out' && p.inStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, currencyFilter, stockFilter]);

  function openCreate() {
    setEditing(null);
    setName('');
    setDescription('');
    setCategory('');
    setSku('');
    setPrice('');
    setCurrency('EUR');
    setImageUrl('');
    setInStock(true);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(product: ProductRecord) {
    setEditing(product);
    setName(product.name);
    setDescription(product.description || '');
    setCategory(product.category || '');
    setSku(product.sku || '');
    setPrice(String(product.price));
    setCurrency(product.currency);
    setImageUrl(product.imageUrl || '');
    setInStock(product.inStock);
    setFormError('');
    setModalOpen(true);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setFormError('Lejohen vetëm imazhe JPG, PNG ose WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFormError('Skedari i fotos nuk duhet të kalojë 10 MB.');
      return;
    }
    setFormError('');
    setUploadingImage(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ngarkimi i fotos dështoi.');
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const parsedPrice = Number(price.replace(',', '.'));
    if (!name.trim()) {
      setFormError('Shkruani emrin e produktit.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0 || parsedPrice > 100000000) {
      setFormError('Vendosni një çmim të vlefshëm.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category: category.trim(),
        sku: sku.trim(),
        price: parsedPrice,
        currency,
        imageUrl: imageUrl.trim(),
        inStock,
      };
      if (editing) {
        await updateProduct(business.id, editing.id, payload);
      } else {
        await createProduct(business.id, payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ruajtja e produktit dështoi.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(productId: string) {
    setPageError('');
    setDeletingId(productId);
    try {
      await deleteProduct(business.id, productId);
      setConfirmDeleteId('');
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Fshirja e produktit dështoi.');
    } finally {
      setDeletingId('');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Produktet
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
            Katalogu me çmim dhe foto në Lekë (ALL), Euro (EUR) dhe Denarë (MKD)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={!canEdit}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Shto produkt
        </button>
      </div>

      {!canEdit ? (
        <div className="px-4 py-3 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl">
          Abonimi i biznesit është i pezulluar ose i skaduar. Shtimi dhe modifikimi i produkteve
          janë përkohësisht të bllokuara.
        </div>
      ) : null}

      {pageError ? (
        <div className="px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl">
          {pageError}
        </div>
      ) : null}

      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B] mb-1">Total produkte</p>
          <p className="text-2xl font-mono tabular-nums font-semibold text-[#0F172A]">
            {products.length}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B] mb-1">Në stok</p>
          <p className="text-2xl font-mono tabular-nums font-semibold text-[#0F6A4A]">
            {stats.inStockCount}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B] mb-1">Pa stok</p>
          <p className="text-2xl font-mono tabular-nums font-semibold text-[#64748B]">
            {stats.outStockCount}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <p className="text-xs text-[#64748B] mb-1">Sipas valutës</p>
          <p className="text-xs font-mono tabular-nums font-medium text-[#0F172A] mt-2 leading-relaxed">
            {stats.byAll} Lekë · {stats.byEur} EUR · {stats.byMkd} den
          </p>
        </div>
      </div>

      {/* Filter & search toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-xs">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kërko produkt, kategori, SKU..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(['all', 'ALL', 'EUR', 'MKD'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrencyFilter(cur)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    currencyFilter === cur
                      ? 'bg-white text-[#0F172A]'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {cur === 'all' ? 'Të gjitha' : cur === 'ALL' ? 'Lekë' : cur === 'MKD' ? 'Denarë' : 'Euro'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(
                [
                  { id: 'all', label: 'Të gjitha' },
                  { id: 'in', label: 'Në stok' },
                  { id: 'out', label: 'Pa stok' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStockFilter(st.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    stockFilter === st.id
                      ? 'bg-white text-[#0F172A]'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Pamje kartash"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Pamje liste"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <Package className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" />
            <p className="text-sm font-medium text-[#0F172A] mb-1">
              {products.length === 0 ? 'Ende nuk ka produkte' : 'Nuk u gjetën produkte për këtë filtër'}
            </p>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto mb-5">
              {products.length === 0
                ? 'Shtoni produktet tuaja me foto dhe çmim në Lekë, Euro ose Denarë.'
                : 'Ndryshoni kërkimin ose filtrin e valutës për të parë produktet.'}
            </p>
            {products.length === 0 && canEdit ? (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                Shto produktin e parë
              </button>
            ) : null}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((product) => (
              <div
                key={product.id}
                className="border border-[#E4E7EC] rounded-xl overflow-hidden flex flex-col bg-white"
              >
                <div className="aspect-[4/3] w-full bg-[#F8FAFC] overflow-hidden border-b border-[#E4E7EC]">
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.name}
                    className="w-full h-full"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-[#0F172A] leading-snug line-clamp-1">
                      {product.name}
                    </h3>
                  </div>

                  <p className="text-xs text-[#64748B] truncate mb-2">
                    {[
                      product.category || 'Pa kategori',
                      product.sku ? `SKU ${product.sku}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  {product.description ? (
                    <p className="text-xs text-[#475569] line-clamp-2 mb-3 leading-relaxed">
                      {product.description}
                    </p>
                  ) : null}

                  <div className="mt-auto pt-3 border-t border-[#E4E7EC] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-mono tabular-nums font-semibold text-[#0F172A]">
                        {formatMoney(product.price, product.currency)}
                      </p>
                      <p
                        className={`text-[11px] font-medium ${
                          product.inStock ? 'text-[#0F6A4A]' : 'text-[#64748B]'
                        }`}
                      >
                        {product.inStock ? 'Në stok' : 'Pa stok'} · {product.currency}
                      </p>
                    </div>

                    {canEdit ? (
                      confirmDeleteId === product.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDelete(product.id)}
                            disabled={deletingId === product.id}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-[#DC2626] rounded-md cursor-pointer disabled:opacity-50"
                          >
                            Fshi
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId('')}
                            className="px-2 py-1 text-[11px] font-medium text-[#475569] border border-[#E4E7EC] rounded-md cursor-pointer"
                          >
                            Anulo
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            aria-label={`Ndrysho ${product.name}`}
                            className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(product.id)}
                            aria-label={`Fshi ${product.name}`}
                            className="p-2 text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-4">Produkti</th>
                  <th className="py-2.5 px-4">Kategoria / SKU</th>
                  <th className="py-2.5 px-4 text-right">Çmimi</th>
                  <th className="py-2.5 px-4">Valuta</th>
                  <th className="py-2.5 px-4">Stoku</th>
                  <th className="py-2.5 px-4 text-right">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-sm">
                {filtered.map((product) => (
                  <tr key={product.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E4E7EC] shrink-0">
                          <ProductImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A] truncate max-w-[260px]">
                            {product.name}
                          </p>
                          {product.description ? (
                            <p className="text-xs text-[#64748B] truncate max-w-[260px]">
                              {product.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {[product.category || '—', product.sku || null].filter(Boolean).join(' · ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                      {formatMoney(product.price, product.currency)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#475569]">{product.currency}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          product.inStock ? 'text-[#0F6A4A]' : 'text-[#64748B]'
                        }`}
                      >
                        {product.inStock ? 'Në stok' : 'Pa stok'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canEdit ? (
                        confirmDeleteId === product.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(product.id)}
                              disabled={deletingId === product.id}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#DC2626] rounded-md cursor-pointer disabled:opacity-50"
                            >
                              Konfirmo
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId('')}
                              className="px-2.5 py-1 text-xs font-medium text-[#475569] border border-[#E4E7EC] rounded-md cursor-pointer"
                            >
                              Anulo
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(product)}
                              aria-label={`Ndrysho ${product.name}`}
                              className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(product.id)}
                              aria-label={`Fshi ${product.name}`}
                              className="p-2 text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0F172A]/45"
            onClick={() => {
              if (!saving) setModalOpen(false);
            }}
          />
          <div className="relative bg-white border border-[#E4E7EC] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                {editing ? 'Ndrysho produktin' : 'Shto produkt të ri'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="Mbyll dritaren"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {/* Photo uploader */}
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Fotoja e produktit
                </label>
                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 rounded-xl overflow-hidden border border-[#E4E7EC] shrink-0 bg-[#F8FAFC]">
                    <ProductImage src={imageUrl} alt={name || 'Foto'} className="w-full h-full" />
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleFileChange(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                        {uploadingImage ? 'Po ngarkohet...' : 'Ngarko foto'}
                      </button>
                      {imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setImageUrl('')}
                          className="px-2.5 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Hiq foton
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      value={imageUrl.startsWith('data:') ? '' : imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="ose ngjit URL të fotos (https://...)"
                      className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                    />
                    <p className="text-[11px] text-[#64748B]">
                      JPG, PNG ose WebP. Fotoja ngjeshet automatikisht për ruajtje të shpejtë.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="product-name" className="block text-xs font-medium text-[#334155] mb-1">
                  Emri i produktit
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="p.sh. Këmishë lino bezhë"
                  className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="product-price" className="block text-xs font-medium text-[#334155] mb-1">
                    Çmimi
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Valuta
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                    {PRODUCT_CURRENCIES.map((cur) => (
                      <button
                        key={cur.code}
                        type="button"
                        onClick={() => setCurrency(cur.code)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          currency === cur.code
                            ? 'bg-white text-[#0F6A4A]'
                            : 'text-[#64748B] hover:text-[#0F172A]'
                        }`}
                      >
                        {cur.code === 'ALL' ? 'Lekë' : cur.code === 'MKD' ? 'Denarë' : 'Euro'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="product-category" className="block text-xs font-medium text-[#334155] mb-1">
                    Kategoria (opsionale)
                  </label>
                  <input
                    id="product-category"
                    type="text"
                    maxLength={80}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="p.sh. Veshje"
                    className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                </div>
                <div>
                  <label htmlFor="product-sku" className="block text-xs font-medium text-[#334155] mb-1">
                    SKU / Kodi (opsional)
                  </label>
                  <input
                    id="product-sku"
                    type="text"
                    maxLength={60}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="p.sh. KM-01"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="product-desc" className="block text-xs font-medium text-[#334155] mb-1">
                  Përshkrimi (opsional)
                </label>
                <textarea
                  id="product-desc"
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detaje të shkurtra për produktin..."
                  className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                  className="w-4 h-4 accent-[#0F6A4A] rounded"
                />
                <span>Produkti është në stok</span>
              </label>

              {formError ? (
                <div className="px-3.5 py-2.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                  {formError}
                </div>
              ) : null}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-[#475569] border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Po ruhet...' : editing ? 'Ruaj ndryshimet' : 'Shto produktin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
