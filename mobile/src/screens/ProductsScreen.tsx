import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  createProduct,
  deleteProduct,
  formatMoney,
  normalizeText,
  updateProduct,
} from '../services/firestoreService';
import { COLORS } from '../theme';
import {
  PRODUCT_CURRENCIES,
  type BusinessRecord,
  type ProductCurrencyCode,
  type ProductRecord,
} from '../types';

interface ProductsScreenProps {
  business: BusinessRecord;
  products: ProductRecord[];
}

function ProductThumb({ uri, size = 64 }: { uri?: string; size?: number }) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <View style={[styles.thumbFallback, { width: size, height: size }]}>
        <Ionicons name="cube-outline" size={22} color={COLORS.placeholder} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={[styles.thumbImage, { width: size, height: size }]}
      onError={() => setFailed(true)}
    />
  );
}

export function ProductsScreen({ business, products }: ProductsScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | ProductCurrencyCode>('all');
  const [errorMsg, setErrorMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<ProductCurrencyCode>('EUR');
  const [imageUrl, setImageUrl] = useState('');
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [inStock, setInStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canEdit =
    business.subscriptionStatus === 'active' || business.subscriptionStatus === 'trial';

  const filteredProducts = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    return products.filter((p) => {
      if (currencyFilter !== 'all' && p.currency !== currencyFilter) return false;
      if (!q) return true;
      return (
        normalizeText(p.name).includes(q) ||
        normalizeText(p.category || '').includes(q) ||
        normalizeText(p.sku || '').includes(q)
      );
    });
  }, [products, searchQuery, currencyFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPrice('');
    setCurrency('EUR');
    setImageUrl('');
    setCategory('');
    setSku('');
    setDescription('');
    setInStock(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (product: ProductRecord) => {
    setEditing(product);
    setName(product.name);
    setPrice(String(product.price));
    setCurrency(product.currency);
    setImageUrl(product.imageUrl || '');
    setCategory(product.category || '');
    setSku(product.sku || '');
    setDescription(product.description || '');
    setInStock(product.inStock);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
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
        price: parsedPrice,
        currency,
        imageUrl: imageUrl.trim(),
        category: category.trim(),
        sku: sku.trim(),
        description: description.trim(),
        inStock,
      };
      if (editing) {
        await updateProduct(business.id, editing.id, payload);
      } else {
        await createProduct(business.id, payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ruajtja dështoi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMsg('');
    try {
      await deleteProduct(business.id, id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fshirja dështoi.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <View style={styles.flex}>
      <View style={styles.headerSection}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Kërko produkt, kategori..."
              placeholderTextColor={COLORS.placeholder}
              style={styles.searchInput}
            />
            {searchQuery ? (
              <Pressable onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>
          {canEdit ? (
            <Pressable onPress={openCreate} style={styles.addBtn} accessibilityLabel="Shto produkt">
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: 'all', label: 'Të gjitha' },
              { key: 'ALL', label: 'Lekë (ALL)' },
              { key: 'EUR', label: 'Euro (EUR)' },
              { key: 'MKD', label: 'Denarë (MKD)' },
            ] as const
          ).map((item) => {
            const active = currencyFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setCurrencyFilter(item.key)}
                style={[styles.filterTab, active && styles.filterTabActive]}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Pressable onPress={() => setErrorMsg('')}>
            <Ionicons name="close" size={16} color={COLORS.danger} />
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="cube-outline" size={32} color={COLORS.placeholder} />
            <Text style={styles.emptyText}>
              {products.length === 0
                ? 'Ende nuk ka produkte. Shtoni të parin me çmim në Lekë, Euro ose Denarë.'
                : 'Nuk u gjetën produkte për këtë filtër.'}
            </Text>
            {products.length === 0 && canEdit ? (
              <Pressable onPress={openCreate} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Shto produkt</Text>
              </Pressable>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <ProductThumb uri={item.imageUrl} size={68} />
            <View style={styles.cardInfo}>
              <Text style={styles.productName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.productMeta} numberOfLines={1}>
                {[item.category || 'Pa kategori', item.sku ? `SKU ${item.sku}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <View style={styles.priceRow}>
                <Text style={styles.priceText}>{formatMoney(item.price, item.currency)}</Text>
                <Text
                  style={[
                    styles.stockText,
                    { color: item.inStock ? COLORS.accent : COLORS.textMuted },
                  ]}
                >
                  {item.inStock ? 'Në stok' : 'Pa stok'}
                </Text>
              </View>
            </View>

            {canEdit ? (
              confirmDeleteId === item.id ? (
                <View style={styles.deleteConfirmCol}>
                  <Pressable
                    onPress={() => void handleDelete(item.id)}
                    disabled={deletingId === item.id}
                    style={styles.confirmDelBtn}
                  >
                    <Text style={styles.confirmDelText}>Fshi</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setConfirmDeleteId(null)}
                    style={styles.cancelDelBtn}
                  >
                    <Text style={styles.cancelDelText}>Anulo</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.actionsCol}>
                  <Pressable onPress={() => openEdit(item)} style={styles.iconBtn}>
                    <Ionicons name="create-outline" size={18} color={COLORS.textSecondary} />
                  </Pressable>
                  <Pressable onPress={() => setConfirmDeleteId(item.id)} style={styles.iconBtn}>
                    <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                  </Pressable>
                </View>
              )
            ) : null}
          </View>
        )}
      />

      <Modal
        visible={modalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editing ? 'Ndrysho produktin' : 'Shto produkt'}
            </Text>
            <Pressable onPress={() => setModalOpen(false)} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={COLORS.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <View style={styles.previewRow}>
              <ProductThumb uri={imageUrl} size={76} />
              <View style={styles.flex}>
                <Text style={styles.fieldLabel}>URL e fotos (ose foto nga web)</Text>
                <TextInput
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChangeText={setImageUrl}
                  placeholder="https://..."
                  placeholderTextColor={COLORS.placeholder}
                  autoCapitalize="none"
                  style={styles.input}
                />
                {imageUrl ? (
                  <Pressable onPress={() => setImageUrl('')}>
                    <Text style={styles.removePhotoText}>Hiq foton</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <Text style={styles.fieldLabel}>Emri i produktit</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="p.sh. Këmishë lino"
              placeholderTextColor={COLORS.placeholder}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Çmimi</Text>
            <TextInput
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={COLORS.placeholder}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Valuta</Text>
            <View style={styles.currencyRow}>
              {PRODUCT_CURRENCIES.map((cur) => (
                <Pressable
                  key={cur.code}
                  onPress={() => setCurrency(cur.code)}
                  style={[
                    styles.currencyBtn,
                    currency === cur.code && styles.currencyBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.currencyText,
                      currency === cur.code && styles.currencyTextActive,
                    ]}
                  >
                    {cur.label} ({cur.symbol})
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Text style={styles.fieldLabel}>Kategoria</Text>
                <TextInput
                  value={category}
                  onChangeText={setCategory}
                  placeholder="Veshje"
                  placeholderTextColor={COLORS.placeholder}
                  style={styles.input}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.fieldLabel}>SKU</Text>
                <TextInput
                  value={sku}
                  onChangeText={setSku}
                  placeholder="KM-01"
                  placeholderTextColor={COLORS.placeholder}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Përshkrimi</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Detaje të shkurtra..."
              placeholderTextColor={COLORS.placeholder}
              style={[styles.input, styles.textArea]}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Produkti është në stok</Text>
              <Switch
                value={inStock}
                onValueChange={setInStock}
                trackColor={{ false: '#CBD5E1', true: COLORS.accent }}
              />
            </View>

            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={[styles.saveBtn, saving && styles.disabledBtn]}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>
                  {editing ? 'Ruaj ndryshimet' : 'Shto produktin'}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerSection: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 0,
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 16,
  },
  filterTab: {
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterTabActive: {
    borderBottomColor: COLORS.accent,
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  filterTabTextActive: {
    color: COLORS.text,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.dangerBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.dangerBorder,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  listContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 28,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  thumbFallback: {
    borderRadius: 9,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: {
    borderRadius: 9,
    backgroundColor: COLORS.bg,
  },
  cardInfo: {
    flex: 1,
    gap: 3,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  productMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  priceText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  stockText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionsCol: {
    gap: 2,
  },
  iconBtn: {
    padding: 7,
    borderRadius: 7,
  },
  deleteConfirmCol: {
    gap: 4,
  },
  confirmDelBtn: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
  },
  confirmDelText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  cancelDelBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
  },
  cancelDelText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  modalContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 36,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  removePhotoText: {
    fontSize: 12,
    color: COLORS.danger,
    marginTop: 6,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    color: COLORS.text,
  },
  textArea: {
    height: 76,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  currencyRow: {
    flexDirection: 'row',
    gap: 6,
  },
  currencyBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
  },
  currencyText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  currencyTextActive: {
    color: COLORS.accent,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
  },
  formError: {
    fontSize: 12,
    color: COLORS.danger,
  },
  saveBtn: {
    backgroundColor: COLORS.accent,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  disabledBtn: {
    opacity: 0.55,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
