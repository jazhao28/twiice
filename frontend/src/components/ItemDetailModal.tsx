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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ClosetItem, deleteClosetItem, updateClosetItem } from '../services/api';
import { colors, fonts, layout, spacing } from '../theme';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const CATEGORY_LABELS = [
  'Tops', 'Pants', 'Shorts', 'Dresses', 'Skirts',
  'Jackets', 'Sweaters', 'Shoes', 'Accessories', 'Other',
];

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
  if (!dateStr) return '';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
  } catch {
    return '';
  }
}

export default function ItemDetailModal({
  item,
  visible,
  accessToken,
  onClose,
  onDeleted,
  onUpdated,
  onDeleteFailed,
}: ItemDetailModalProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [localItem, setLocalItem] = useState<ClosetItem | null>(item);
  const [isEditing, setIsEditing]   = useState(false);
  const [editName, setEditName]     = useState('');
  const [editTags, setEditTags]     = useState<string[]>([]);
  const [editDesc, setEditDesc]     = useState('');
  const [saving, setSaving]         = useState(false);
  const [deleting, setDeleting]     = useState(false);
  const nameRef = useRef<TextInput>(null);

  useEffect(() => {
    if (item) {
      setLocalItem(item);
      setIsEditing(false);
    }
  }, [item]);

  const parseTags = (cat: string | null | undefined): string[] => {
    if (!cat) return [];
    return cat.split(',').map(t => t.trim()).filter(Boolean);
  };

  const openEdit = () => {
    setEditName(localItem?.name ?? '');
    setEditTags(parseTags(localItem?.category));
    setEditDesc(localItem?.description ?? '');
    setIsEditing(true);
    setTimeout(() => nameRef.current?.focus(), 150);
  };

  const cancelEdit = () => setIsEditing(false);

  const toggleTag = (tag: string) => {
    setEditTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const saveEdit = async () => {
    if (!localItem) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const trimmedName = editName.trim();
    const trimmedDesc = editDesc.trim();
    const categoryStr = editTags.join(', ') || 'Other';
    const updated: ClosetItem = {
      ...localItem,
      name: trimmedName || undefined,
      category: categoryStr,
      description: trimmedDesc || undefined,
    };
    const previous = localItem;
    setLocalItem(updated);
    onUpdated(updated);
    setIsEditing(false);
    setSaving(true);
    try {
      if (!localItem.image_id) {
        throw new Error('Missing image_id for update');
      }
      await updateClosetItem(
        localItem.image_id,
        { name: trimmedName || null, category: categoryStr, description: trimmedDesc || null },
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

  const handleDelete = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert('Delete Item', 'Remove this item from your closet permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          if (!localItem) return;
          const target = localItem;
          setDeleting(true);
          onDeleted(target.s3_key);
          onClose();
          try {
            await deleteClosetItem(target.s3_key, accessToken);
          } catch {
            Alert.alert('Error', 'Failed to delete item.');
            onDeleteFailed();
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  if (!localItem) return null;

  const tags = parseTags(localItem.category);
  const dateAdded = formatDate(localItem.created_at);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.dragHandle} />

        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{isEditing ? 'Edit Item' : 'Item Details'}</Text>
          <View style={styles.headerRight}>
            {!isEditing ? (
              <>
                {/* edit.png — 32×32 */}
                <TouchableOpacity
                  onPress={openEdit}
                  activeOpacity={0.75}
                  disabled={saving}
                  style={{ width: 32, height: 32 }}
                >
                  {saving
                    ? <ActivityIndicator size="small" color={theme.primary} />
                    : <Image
                        source={require('../../assets/icons/edit.png')}
                        style={{ width: 32, height: 32, tintColor: theme.primary }}
                        resizeMode="contain"
                      />
                  }
                </TouchableOpacity>
                {/* X — 40×40 */}
                <TouchableOpacity
                  onPress={onClose}
                  activeOpacity={0.75}
                  style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }}
                >
                  <Ionicons name="close-outline" size={40} color={theme.primary} />
                </TouchableOpacity>
              </>
            ) : (
              /* X — 40×40 in edit mode */
              <TouchableOpacity
                onPress={cancelEdit}
                activeOpacity={0.75}
                style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close-outline" size={40} color={theme.primary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView
          style={{ width: SCREEN_WIDTH }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Image ── */}
          <View style={styles.imageBox}>
            <Image source={{ uri: localItem.url }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
            <Image source={{ uri: localItem.url }} style={{ flex: 1 }} resizeMode="contain" />
          </View>

          {/* ── VIEW MODE ── */}
          {!isEditing && (
            <View style={styles.infoSection}>
              {/* Name + Date on same line */}
              <View style={styles.nameRow}>
                <Text style={styles.itemName}>{localItem.name || 'Unnamed Item'}</Text>
                {dateAdded ? (
                  <Text style={styles.dateText}>{dateAdded}</Text>
                ) : null}
              </View>

              {tags.length > 0 && (
                <View style={styles.tagsWrap}>
                  {tags.map(tag => (
                    <View key={tag} style={styles.tagChip}>
                      <Text style={styles.tagChipText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              )}

              {localItem.description ? (
                <Text style={styles.descText}>{localItem.description}</Text>
              ) : null}
            </View>
          )}

          {/* ── EDIT MODE ── */}
          {isEditing && (
            <View style={styles.editSection}>

              {/* Item Name */}
              <View style={styles.outlinedField}>
                <Text style={styles.outlinedLabel}>Item Name</Text>
                <TextInput
                  ref={nameRef}
                  style={styles.outlinedInput}
                  placeholder="Input"
                  placeholderTextColor="#999"
                  value={editName}
                  onChangeText={setEditName}
                />
              </View>

              {/* Tags */}
              <View style={styles.editTagsSection}>
                <Text style={styles.editTagsTitle}>Add tags</Text>
                <View style={styles.editTagsWrap}>
                  {CATEGORY_LABELS.map(tag => (
                    <TouchableOpacity
                      key={tag}
                      onPress={() => toggleTag(tag)}
                      style={[styles.editTag, editTags.includes(tag) && styles.editTagActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.editTagText, editTags.includes(tag) && styles.editTagTextActive]}>{tag}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Description */}
              <View style={styles.outlinedField}>
                <Text style={styles.outlinedLabel}>Description</Text>
                <TextInput
                  style={[styles.outlinedInput, { height: 80, textAlignVertical: 'top' }]}
                  placeholder="Optional description"
                  placeholderTextColor="#999"
                  value={editDesc}
                  onChangeText={setEditDesc}
                  multiline
                />
              </View>

              {/* Save Changes */}
              <View style={styles.editActions}>
                <TouchableOpacity style={styles.actionBtn} onPress={saveEdit} activeOpacity={0.75}>
                  {saving
                    ? <ActivityIndicator color={theme.textOnPrimary} />
                    : <Text style={styles.actionBtnText}>Save Changes</Text>
                  }
                </TouchableOpacity>

                {/* Delete Item — only in edit mode */}
                <TouchableOpacity
                  style={[styles.actionBtn, styles.deleteBtn]}
                  onPress={handleDelete}
                  activeOpacity={0.75}
                  disabled={deleting}
                >
                  {deleting
                    ? <ActivityIndicator color={theme.primary} />
                    : <Text style={[styles.actionBtnText, styles.deleteBtnText]}>Delete Item</Text>
                  }
                </TouchableOpacity>
              </View>

            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
  },

  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lightGrey,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 4,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH - 40,
    height: 40,
    marginTop: spacing.lg,
    marginBottom: layout.sectionGap,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // ── Scroll ──
  scrollContent: {
    alignItems: 'center',
    paddingBottom: 40,
  },

  // ── Image ──
  imageBox: {
    width: SCREEN_WIDTH - 40,
    height: 477,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    borderRadius: 36,
    overflow: 'hidden',
    backgroundColor: theme.backgroundMuted,
    marginBottom: layout.sectionGap,
  },

  // ── View mode ──
  infoSection: {
    width: SCREEN_WIDTH - 40,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: layout.sectionGap,
  },
  itemName: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
    flexShrink: 1,
    marginRight: 8,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: layout.sectionGap,
  },
  tagChip: {
    height: 32,
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 100,
    backgroundColor: theme.backgroundMuted,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  tagChipText: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  descText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.textPrimary,
    marginBottom: layout.sectionGap,
    lineHeight: 16,
    letterSpacing: 0,
  },
  dateText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: '#999',
    lineHeight: 16,
    letterSpacing: 0,
    flexShrink: 0,
  },

  // ── Edit mode ──
  editSection: {
    width: SCREEN_WIDTH - 40,
  },
  outlinedField: {
    width: '100%',
    marginBottom: layout.sectionGap,
    position: 'relative',
  },
  outlinedLabel: {
    position: 'absolute',
    top: -9,
    left: 12,
    backgroundColor: theme.background,
    paddingHorizontal: 4,
    fontSize: 12,
    fontFamily: fonts.medium,
    color: theme.primary,
    zIndex: 1,
  },
  outlinedInput: {
    borderWidth: 1.5,
    borderColor: theme.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 16,
    fontFamily: fonts.regular,
    color: theme.textPrimary,
  },
  editTagsSection: {
    width: '100%',
    marginBottom: layout.sectionGap,
  },
  editTagsTitle: {
    fontSize: 16,
    fontFamily: fonts.medium,
    color: theme.primary,
    marginBottom: layout.marginBottom,
    lineHeight: 21,
  },
  editTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  editTag: {
    height: 32,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: theme.backgroundMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editTagActive: { backgroundColor: theme.primary },
  editTagText: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  editTagTextActive: { color: theme.textOnPrimary },

  // ── Buttons (global spec) ──
  // w:297 h:56 padding:20 10 border-radius:10
  actionBtn: {
    width: SCREEN_WIDTH - 40,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  editActions: {
    width: '100%',
    marginTop: layout.sectionGap,
    gap: 12,
  },
  actionBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  deleteBtn: {
    backgroundColor: theme.backgroundMuted,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderBottomWidth: 4,
    borderBottomColor: theme.darkGrey,
  },
  deleteBtnText: {
    color: theme.primary,
  },
});
