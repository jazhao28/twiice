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
import { colors, fonts } from '../theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IMAGE_HEIGHT = SCREEN_WIDTH * 1.1;   // tall portrait ratio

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
  if (score >= 0.95) return { label: 'Nearly Identical', color: colors.error };
  if (score >= 0.90) return { label: 'Very Similar',     color: colors.accent1 };
  if (score >= 0.85) return { label: 'Similar',          color: colors.primary };
  if (score >= 0.75) return { label: 'Somewhat Similar', color: colors.accent1 };
  return                     { label: 'Slightly Similar', color: colors.confirmation };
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
  const [localItem, setLocalItem] = useState<ClosetItem | null>(item);

  useEffect(() => {
    if (item) {
      if (item.s3_key !== localItem?.s3_key) {
        setSimilarItems([]);
        setShowSimilar(false);
      }
      setLocalItem(item);
    }
  }, [item]);

  const [comparing, setComparing]       = useState(false);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [showSimilar, setShowSimilar]   = useState(false);

  const [editVisible, setEditVisible]         = useState(false);
  const [editName, setEditName]               = useState('');
  const [editCategory, setEditCategory]       = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [saving, setSaving]                   = useState(false);
  const nameInputRef    = useRef<TextInput>(null);
  const descriptionRef  = useRef<TextInput>(null);

  const [deleteSheetMounted, setDeleteSheetMounted] = useState(false);
  const [deleting, setDeleting]                     = useState(false);
  const sheetTranslateY = useRef(new Animated.Value(320)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const openEdit = () => {
    setEditName(localItem?.name ?? '');
    setEditCategory(localItem?.category ?? 'Clothing');
    setEditDescription(localItem?.description ?? '');
    setEditVisible(true);
    setTimeout(() => nameInputRef.current?.focus(), 150);
  };

  const openDeleteSheet = () => {
    sheetTranslateY.setValue(320);
    backdropOpacity.setValue(0);
    setDeleteSheetMounted(true);
    Animated.parallel([
      Animated.spring(sheetTranslateY, {
        toValue: 0, useNativeDriver: true,
        damping: 22, stiffness: 220, mass: 0.8,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1, duration: 220,
        easing: Easing.out(Easing.ease), useNativeDriver: true,
      }),
    ]).start();
  };

  const closeDeleteSheet = (onDone?: () => void) => {
    Animated.parallel([
      Animated.timing(sheetTranslateY, {
        toValue: 320, duration: 240,
        easing: Easing.in(Easing.ease), useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0, duration: 200,
        easing: Easing.in(Easing.ease), useNativeDriver: true,
      }),
    ]).start(() => { setDeleteSheetMounted(false); onDone?.(); });
  };

  const handleSaveEdit = async () => {
    if (!localItem) return;
    const trimmedName = editName.trim();
    const trimmedDesc = editDescription.trim();
    const updated: ClosetItem = {
      ...localItem,
      category: editCategory,
      name: trimmedName || undefined,
      description: trimmedDesc || undefined,
    };
    const previous = localItem;
    setLocalItem(updated);
    onUpdated(updated);
    setEditVisible(false);
    setSaving(true);
    try {
      await updateClosetItem(
        localItem.s3_key,
        { name: trimmedName || null, category: editCategory, description: trimmedDesc || null },
        accessToken,
      );
    } catch {
      setLocalItem(previous);
      onUpdated(previous);
      Alert.alert('Error', 'Failed to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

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

  const handleFindSimilar = async () => {
    if (!localItem) return;
    setComparing(true);
    setSimilarItems([]);
    setShowSimilar(false);
    try {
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
            <Text style={styles.headerTitle}>Item Details</Text>
            <View style={styles.headerRight}>
              <TouchableOpacity
                onPress={openEdit}
                style={styles.iconBtn}
                activeOpacity={0.7}
                disabled={saving || comparing}
              >
                {saving
                  ? <ActivityIndicator size="small" color={colors.primary} />
                  : <Ionicons name="pencil-outline" size={18} color={colors.darkGrey} />
                }
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={18} color={colors.darkGrey} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

            {/* ── Portrait image ── */}
            <View style={styles.imageContainer}>
              <Image source={{ uri: localItem.url }} style={styles.image} resizeMode="cover" />
            </View>

            <View style={styles.infoSection}>
              {/* ── Item name ── */}
              <Text style={styles.nameText}>
                {localItem.name ?? 'Unnamed Item'}
              </Text>

              {/* ── Category + date row ── */}
              <View style={styles.metaRow}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tagScroll}>
                  <View style={styles.tagRow}>
                    <View style={styles.categoryTag}>
                      <Text style={styles.categoryTagText}>{localItem.category ?? 'Clothing'}</Text>
                    </View>
                  </View>
                </ScrollView>
              </View>

              {/* ── Date added ── */}
              <View style={styles.dateRow}>
                <Ionicons name="calendar-outline" size={14} color={colors.darkGrey} />
                <Text style={styles.dateText}>
                  Added {formatDate(localItem.uploaded_at)}
                </Text>
              </View>

              {/* ── Description ── */}
              {localItem.description ? (
                <View style={styles.descriptionBox}>
                  <Text style={styles.descriptionText}>{localItem.description}</Text>
                </View>
              ) : null}

              {/* ── Similarity results ── */}
              {showSimilar && (
                <View style={styles.similarSection}>
                  <Text style={styles.similarTitle}>
                    {similarItems.length > 0
                      ? `${similarItems.length} Similar Item${similarItems.length > 1 ? 's' : ''} Found`
                      : 'No Similar Items Found'}
                  </Text>
                  {similarItems.length === 0 && (
                    <View style={styles.noMatchCard}>
                      <Text style={styles.noMatchText}>This item is unique in your closet</Text>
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

              {/* ── Actions ── */}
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
            </View>
          </ScrollView>
        </SafeAreaView>

        {/* ── Delete confirmation overlay ── */}
        {deleteSheetMounted && (
          <View style={styles.overlay}>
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
            <Animated.View style={{ transform: [{ translateY: sheetTranslateY }] }}>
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

      {/* ── Edit sheet ── */}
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
              <Text style={styles.editTitle}>Edit Item</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)} activeOpacity={0.7} style={styles.editCloseBtn}>
                <Ionicons name="close" size={18} color={colors.darkGrey} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.editScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Thumbnail */}
              <View style={styles.editThumbWrap}>
                <Image
                  source={{ uri: localItem.url }}
                  style={styles.editThumb}
                  resizeMode="cover"
                />
              </View>

              {/* Name field */}
              <Text style={styles.editFieldLabel}>Item Name</Text>
              <View style={styles.editInputWrap}>
                <TextInput
                  ref={nameInputRef}
                  style={styles.editInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="e.g. Blue linen shirt"
                  placeholderTextColor={colors.darkGrey}
                  maxLength={60}
                  returnKeyType="next"
                  onSubmitEditing={() => descriptionRef.current?.focus()}
                />
              </View>

              {/* Description field */}
              <Text style={[styles.editFieldLabel, { marginTop: 20 }]}>Description</Text>
              <View style={[styles.editInputWrap, styles.editDescWrap]}>
                <TextInput
                  ref={descriptionRef}
                  style={[styles.editInput, styles.editDescInput]}
                  value={editDescription}
                  onChangeText={setEditDescription}
                  placeholder="e.g. Slightly oversized fit, great for layering"
                  placeholderTextColor={colors.darkGrey}
                  maxLength={200}
                  returnKeyType="done"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>

              {/* Category / Tags */}
              <Text style={[styles.editFieldLabel, { marginTop: 24 }]}>Add tags</Text>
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

              {/* Save */}
              <View style={styles.editActions}>
                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={handleSaveEdit}
                  activeOpacity={0.85}
                >
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex:      { flex: 1 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGrey,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: colors.lightGrey,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.cardBorder,
  },

  // ── Image ──
  scrollContent: { paddingBottom: 48 },
  imageContainer: {
    width: SCREEN_WIDTH,
    height: IMAGE_HEIGHT,
    backgroundColor: colors.lightGrey,
  },
  image: { width: '100%', height: '100%' },

  // ── Info section ──
  infoSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  nameText: {
    fontSize: 26,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginBottom: 14,
  },
  metaRow: {
    marginBottom: 10,
  },
  tagScroll:  { flexGrow: 0 },
  tagRow:     { flexDirection: 'row', gap: 8 },
  categoryTag: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.lightGrey,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  categoryTagText: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: colors.textPrimary,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 24,
  },
  dateText: {
    fontSize: 13,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
  },

  // ── Similarity ──
  similarSection: { marginTop: 8, marginBottom: 8 },
  similarTitle: {
    fontSize: 17,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginBottom: 14,
  },
  noMatchCard: {
    backgroundColor: colors.accent2,
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: 8,
  },
  noMatchText: {
    fontSize: 14,
    fontFamily: fonts.medium,
    color: colors.primary,
  },
  similarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundMuted,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  similarImageWrap: {
    width: 72, height: 72, borderRadius: 10,
    overflow: 'hidden', marginRight: 14,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  similarImage: { width: '100%', height: '100%' },
  placeholder:  { backgroundColor: colors.lightGrey },
  similarInfo:  { flex: 1 },
  simLabel: { fontSize: 15, fontFamily: fonts.bold, marginBottom: 4 },
  simPct:   { fontSize: 13, fontFamily: fonts.medium, color: colors.darkGrey },

  // ── Actions ──
  actions: { paddingTop: 8, paddingBottom: 8, gap: 12 },
  deleteButton: {
    paddingVertical: 20,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error,
    borderBottomWidth: 4,
    borderBottomColor: '#8B0202',
  },
  deleteButtonText: {
    fontSize: 18, fontFamily: fonts.bold, color: colors.textOnPrimary, letterSpacing: 0.5,
  },
  disabledButton: { opacity: 0.5 },

  // ── Delete confirmation overlay ──
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'flex-end',
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 0,
  },
  confirmSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 24, paddingBottom: 12, paddingTop: 16,
  },
  confirmHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.darkGrey,
    alignSelf: 'center', marginBottom: 20,
  },
  confirmTitle: {
    fontSize: 20, fontFamily: fonts.bold, color: colors.textPrimary,
    textAlign: 'center', marginBottom: 8,
  },
  confirmSub: {
    fontSize: 14, fontFamily: fonts.regular, color: colors.darkGrey,
    textAlign: 'center', marginBottom: 24,
  },
  confirmDeleteBtn: {
    backgroundColor: colors.error,
    borderRadius: 16, paddingVertical: 18,
    alignItems: 'center',
    borderBottomWidth: 4, borderBottomColor: '#8B0202',
    marginBottom: 12,
  },
  confirmDeleteText: { fontSize: 16, fontFamily: fonts.bold, color: colors.textOnPrimary },
  confirmCancelBtn:  { paddingVertical: 14, alignItems: 'center' },
  confirmCancelText: { fontSize: 15, fontFamily: fonts.regular, color: colors.darkGrey },

  // ── Edit sheet ──
  editRoot: { flex: 1, backgroundColor: colors.background },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGrey,
  },
  editTitle: {
    fontSize: 22, fontFamily: fonts.bold, color: colors.textPrimary,
  },
  editCloseBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: colors.lightGrey,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  editScroll: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  editThumbWrap: {
    width: 160, height: 160, borderRadius: 16,
    overflow: 'hidden', alignSelf: 'center',
    marginBottom: 28, backgroundColor: colors.lightGrey,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  editThumb: { width: '100%', height: '100%' },
  editFieldLabel: {
    fontSize: 13, fontFamily: fonts.bold, color: colors.darkGrey,
    textTransform: 'uppercase', letterSpacing: 0.6,
    marginBottom: 10,
  },
  editInputWrap: {
    borderWidth: 1, borderColor: colors.cardBorder,
    borderRadius: 14, backgroundColor: colors.backgroundMuted,
    paddingHorizontal: 16, paddingVertical: 14,
  },
  editInput: {
    fontSize: 16, fontFamily: fonts.regular, color: colors.textPrimary,
  },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  categoryChip: {
    paddingHorizontal: 18, paddingVertical: 10,
    borderRadius: 20, borderWidth: 1.5,
    borderColor: colors.cardBorder, backgroundColor: colors.backgroundMuted,
  },
  categoryChipActive: { backgroundColor: colors.accent2, borderColor: colors.primary },
  categoryChipText: {
    fontSize: 14, fontFamily: fonts.bold, color: colors.darkGrey,
  },
  categoryChipTextActive: { color: colors.primary },
  editActions: { marginTop: 32 },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 16, paddingVertical: 18,
    alignItems: 'center',
    borderBottomWidth: 4, borderBottomColor: colors.primaryDark,
  },
  saveBtnText: { fontSize: 16, fontFamily: fonts.bold, color: colors.textOnPrimary },

  // ── Description ──
  descriptionBox: {
    backgroundColor: colors.backgroundMuted,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 24,
  },
  descriptionText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.textPrimary,
    lineHeight: 21,
  },
  editDescWrap: { paddingVertical: 10 },
  editDescInput: { minHeight: 80, lineHeight: 22 },
});
