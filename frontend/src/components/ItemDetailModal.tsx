import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ClosetItem, compareImages, deleteClosetItem, updateClosetItem } from '../services/api';
import Button from './Button';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const CATEGORY_LABELS = [
  'Tops', 'Pants', 'Dresses', 'Outerwear',
  'Shoes', 'Accessories', 'Activewear', 'Other',
];

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  score: number;
}

interface ItemDetailModalProps {
  item: ClosetItem | null;
  visible: boolean;
  accessToken: string;
  allItems: ClosetItem[];
  onClose: () => void;
  onDeleted: (s3Key: string) => void;
  onUpdated: (item: ClosetItem) => void;
  onDeleteFailed: () => void;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Unknown date';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
    });
  } catch {
    return 'Unknown date';
  }
}

function getSimilarityLabel(score: number): { label: string; color: string } {
  if (score >= 0.95) return { label: 'Nearly Identical', color: '#ef4444' };
  if (score >= 0.90) return { label: 'Very Similar',     color: '#f97316' };
  if (score >= 0.85) return { label: 'Similar',          color: '#f59e0b' };
  if (score >= 0.75) return { label: 'Somewhat Similar', color: '#eab308' };
  return                     { label: 'Slightly Similar', color: '#84cc16' };
}

export default function ItemDetailModal({
  item,
  visible,
  accessToken,
  allItems,
  onClose,
  onDeleted,
  onUpdated,
  onDeleteFailed,
}: ItemDetailModalProps) {
  // ── Local item copy for optimistic updates ──
  const [localItem, setLocalItem] = useState<ClosetItem | null>(item);

  useEffect(() => {
    if (item) {
      // Only wipe similarity results when switching to a different item
      if (item.s3_key !== localItem?.s3_key) {
        setSimilarItems([]);
        setShowSimilar(false);
      }
      setLocalItem(item);
    }
  }, [item]);

  // ── Similarity ──
  const [comparing, setComparing]     = useState(false);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [showSimilar, setShowSimilar] = useState(false);

  // ── Edit state ──
  const [editVisible, setEditVisible]   = useState(false);
  const [editName, setEditName]         = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [saving, setSaving]             = useState(false);
  const nameInputRef = useRef<TextInput>(null);

  // ── Delete confirmation state + animation ──
  const [deleteSheetMounted, setDeleteSheetMounted] = useState(false);
  const [deleting, setDeleting]                     = useState(false);
  const sheetTranslateY = useRef(new Animated.Value(320)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  // ── Open edit sheet ──
  const openEdit = () => {
    setEditName(localItem?.name ?? '');
    setEditCategory(localItem?.category ?? 'Clothing');
    setEditVisible(true);
    setTimeout(() => nameInputRef.current?.focus(), 150);
  };

  // ── Delete sheet animation helpers ──
  const openDeleteSheet = () => {
    sheetTranslateY.setValue(320);
    backdropOpacity.setValue(0);
    setDeleteSheetMounted(true);
    Animated.parallel([
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
        mass: 0.8,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeDeleteSheet = (onDone?: () => void) => {
    Animated.parallel([
      Animated.timing(sheetTranslateY, {
        toValue: 320,
        duration: 240,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setDeleteSheetMounted(false);
      onDone?.();
    });
  };

  // ── Save edit (optimistic) ──
  const handleSaveEdit = async () => {
    if (!localItem) return;
    const trimmedName = editName.trim();
    const updated: ClosetItem = {
      ...localItem,
      category: editCategory,
      name: trimmedName || undefined,
    };

    // Snapshot for potential revert
    const previous = localItem;

    // Optimistic
    setLocalItem(updated);
    onUpdated(updated);
    setEditVisible(false);
    setSaving(true);

    try {
      await updateClosetItem(
        localItem.s3_key,
        { name: trimmedName || null, category: editCategory },
        accessToken,
      );
    } catch {
      // Revert
      setLocalItem(previous);
      onUpdated(previous);
      Alert.alert('Error', 'Failed to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Delete (optimistic) ──
  const confirmDelete = () => {
    if (!localItem) return;
    const target = localItem;
    closeDeleteSheet(async () => {
      setDeleting(true);
      onDeleted(target.s3_key);
      onClose();
      try {
        await deleteClosetItem(target.s3_key, accessToken);
      } catch {
        Alert.alert('Error', 'Failed to delete item. Please try again.');
        onDeleteFailed();
      } finally {
        setDeleting(false);
      }
    });
  };

  // ── Find similar ──
  const handleFindSimilar = async () => {
    if (!localItem) return;
    setComparing(true);
    setSimilarItems([]);
    setShowSimilar(false);

    try {
      // Send the item's presigned URL as the query image for ANN search
      const response = await compareImages(localItem.url, accessToken, allItems.length);
      const closetByKey = Object.fromEntries(allItems.map(i => [i.s3_key, i]));

      const similar: SimilarItem[] = response.results
        .filter(r => r.id !== localItem.s3_key && r.score >= 0.7)
        .map(r => {
          const other = closetByKey[r.id];
          if (!other) return null;
          return { filename: other.filename, s3_key: other.s3_key, url: other.url, score: r.score };
        })
        .filter((x): x is SimilarItem => x !== null);

      similar.sort((a, b) => b.score - a.score);
      setSimilarItems(similar);
      setShowSimilar(true);
    } catch {
      Alert.alert('Error', 'Failed to compare items');
    } finally {
      setComparing(false);
    }
  };

  if (!localItem) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <SafeAreaView edges={['top']} style={styles.flex}>

          {/* ── Header ── */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={18} color="#6b7280" />
            </TouchableOpacity>

            <Text style={styles.headerTitle} numberOfLines={1}>
              {localItem.name ?? 'Item Detail'}
            </Text>

            <TouchableOpacity
              onPress={openEdit}
              style={styles.iconBtn}
              activeOpacity={0.7}
              disabled={saving || comparing}
            >
              {saving
                ? <ActivityIndicator size="small" color="#10b981" />
                : <Ionicons name="pencil-outline" size={18} color="#10b981" />
              }
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Full image */}
            <View style={styles.imageContainer}>
              <Image source={{ uri: localItem.url }} style={styles.image} resizeMode="cover" />
            </View>

            {/* Name block */}
            {localItem.name ? (
              <View style={styles.nameBlock}>
                <Text style={styles.nameText}>{localItem.name}</Text>
              </View>
            ) : null}

            {/* Meta row */}
            <View style={styles.metaRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{localItem.category ?? 'Clothing'}</Text>
              </View>
              <Text style={styles.dateText}>{formatDate(localItem.uploaded_at)}</Text>
            </View>

            {/* Similarity results */}
            {showSimilar && (
              <View style={styles.similarSection}>
                <Text style={styles.similarTitle}>
                  {similarItems.length > 0
                    ? `${similarItems.length} Similar Item${similarItems.length > 1 ? 's' : ''} Found`
                    : 'No Similar Items Found'}
                </Text>
                {similarItems.length === 0 && (
                  <View style={styles.noMatchCard}>
                    <Text style={styles.noMatchText}>✓ This item is unique in your closet</Text>
                  </View>
                )}
                {similarItems.map((sim, idx) => {
                  const { label, color } = getSimilarityLabel(sim.score);
                  return (
                    <View key={idx} style={styles.similarCard}>
                      <View style={styles.similarImageWrap}>
                        {sim.url
                          ? <Image source={{ uri: sim.url }} style={styles.similarImage} resizeMode="cover" />
                          : <View style={[styles.similarImage, styles.placeholder]} />
                        }
                      </View>
                      <View style={styles.similarInfo}>
                        <Text style={[styles.simLabel, { color }]}>{label}</Text>
                        <Text style={styles.simPct}>{Math.round(sim.score * 100)}% match</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Actions */}
            <View style={styles.actions}>
              <Button
                title={comparing ? 'Checking…' : showSimilar ? 'RE-RUN SIMILARITY' : 'FIND SIMILAR ITEMS'}
                onPress={handleFindSimilar}
                disabled={comparing || deleting}
              />
              <TouchableOpacity
                style={[styles.deleteButton, (comparing || deleting) && styles.disabledButton]}
                onPress={openDeleteSheet}
                activeOpacity={0.85}
                disabled={comparing || deleting}
              >
                <Text style={styles.deleteButtonText}>DELETE ITEM</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>

        {/* ── Delete confirmation overlay ── */}
        {deleteSheetMounted && (
          <View style={styles.overlay}>
            {/* Animated backdrop */}
            <Animated.View
              style={[styles.overlayBackdrop, { opacity: backdropOpacity }]}
              pointerEvents="box-only"
            >
              <TouchableOpacity
                style={StyleSheet.absoluteFill}
                activeOpacity={1}
                onPress={() => closeDeleteSheet()}
              />
            </Animated.View>

            {/* Animated sheet */}
            <Animated.View
              style={{ transform: [{ translateY: sheetTranslateY }] }}
            >
              <SafeAreaView edges={['bottom']} style={styles.confirmSheet}>
                <View style={styles.confirmHandle} />
                <Text style={styles.confirmTitle}>Delete this item?</Text>
                <Text style={styles.confirmSub}>
                  It will be permanently removed from your closet.
                </Text>
                <TouchableOpacity
                  style={styles.confirmDeleteBtn}
                  onPress={confirmDelete}
                  activeOpacity={0.85}
                >
                  <Text style={styles.confirmDeleteText}>Delete</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.confirmCancelBtn}
                  onPress={() => closeDeleteSheet()}
                  activeOpacity={0.7}
                >
                  <Text style={styles.confirmCancelText}>Cancel</Text>
                </TouchableOpacity>
              </SafeAreaView>
            </Animated.View>
          </View>
        )}
      </View>

      {/* ── Edit sheet (nested modal) ── */}
      <Modal
        visible={editVisible}
        animationType="slide"
        presentationStyle="formSheet"
        onRequestClose={() => setEditVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.editRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <SafeAreaView edges={['top', 'bottom']} style={styles.flex}>
            {/* Edit header */}
            <View style={styles.editHeader}>
              <TouchableOpacity onPress={() => setEditVisible(false)} activeOpacity={0.7}>
                <Text style={styles.editCancelText}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.editTitle}>Edit Item</Text>
              <TouchableOpacity onPress={handleSaveEdit} activeOpacity={0.7}>
                <Text style={styles.editSaveText}>Save</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.editScroll}
              keyboardShouldPersistTaps="handled"
            >
              {/* Name field */}
              <Text style={styles.editLabel}>Name</Text>
              <TextInput
                ref={nameInputRef}
                style={styles.editInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="e.g. Blue linen shirt"
                placeholderTextColor="#9ca3af"
                maxLength={60}
                returnKeyType="done"
              />

              {/* Category picker */}
              <Text style={[styles.editLabel, { marginTop: 24 }]}>Category</Text>
              <View style={styles.categoryGrid}>
                {CATEGORY_LABELS.map((label) => {
                  const active = editCategory === label;
                  return (
                    <TouchableOpacity
                      key={label}
                      style={[styles.categoryChip, active && styles.categoryChipActive]}
                      onPress={() => setEditCategory(label)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: { flex: 1 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    textAlign: 'center',
    marginHorizontal: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Scroll content ──
  scrollContent: { paddingBottom: 48 },
  imageContainer: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH,
    backgroundColor: '#f3f4f6',
  },
  image: { width: '100%', height: '100%' },

  nameBlock: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 2,
  },
  nameText: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  categoryBadge: {
    backgroundColor: '#dcfce7',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  categoryText: {
    fontSize: 13,
    fontFamily: 'Ubuntu-Bold',
    color: '#10b981',
  },
  dateText: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Regular',
    color: '#9ca3af',
  },

  // ── Similarity ──
  similarSection: { marginHorizontal: 24, marginTop: 24 },
  similarTitle: {
    fontSize: 18,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 16,
  },
  noMatchCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#10b981',
    marginBottom: 8,
  },
  noMatchText: {
    fontSize: 15,
    fontFamily: 'Ubuntu-Medium',
    color: '#10b981',
  },
  similarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
  },
  similarImageWrap: {
    width: 80,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  similarImage: { width: '100%', height: '100%' },
  placeholder: { backgroundColor: '#e5e7eb' },
  similarInfo: { flex: 1 },
  simLabel: { fontSize: 16, fontFamily: 'Ubuntu-Bold', marginBottom: 4 },
  simPct:   { fontSize: 14, fontFamily: 'Ubuntu-Medium', color: '#6b7280' },

  // ── Actions ──
  actions: { paddingHorizontal: 24, paddingTop: 28, gap: 12 },
  deleteButton: {
    paddingVertical: 22,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 6,
    backgroundColor: '#ef4444',
    borderBottomColor: '#b91c1c',
  },
  deleteButtonText: {
    fontSize: 20,
    fontFamily: 'Ubuntu-Bold',
    color: '#ffffff',
    letterSpacing: 1,
  },
  disabledButton: { opacity: 0.5 },

  // ── Delete confirmation overlay ──
  overlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'flex-end',
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 0,
  },
  confirmSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingBottom: 12,
    paddingTop: 16,
  },
  confirmHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d1d5db',
    alignSelf: 'center',
    marginBottom: 20,
  },
  confirmTitle: {
    fontSize: 20,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  confirmSub: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 24,
  },
  confirmDeleteBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    borderBottomWidth: 4,
    borderBottomColor: '#b91c1c',
    marginBottom: 12,
  },
  confirmDeleteText: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    color: '#fff',
  },
  confirmCancelBtn: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 15,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
  },

  // ── Edit sheet ──
  editRoot: {
    flex: 1,
    backgroundColor: '#fff',
  },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  editTitle: {
    fontSize: 17,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
  },
  editCancelText: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
  },
  editSaveText: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    color: '#10b981',
  },
  editScroll: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
  },
  editLabel: {
    fontSize: 13,
    fontFamily: 'Ubuntu-Bold',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  editInput: {
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#111827',
    backgroundColor: '#f9fafb',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryChip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
  },
  categoryChipActive: {
    backgroundColor: '#f0fdf4',
    borderColor: '#10b981',
  },
  categoryChipText: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Bold',
    color: '#6b7280',
  },
  categoryChipTextActive: {
    color: '#10b981',
  },
});
