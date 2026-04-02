import React, { useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClosetItem, compareImages, deleteClosetItem } from '../services/api';
import Button from './Button';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  similarity: number;
}

interface ItemDetailModalProps {
  item: ClosetItem | null;
  visible: boolean;
  accessToken: string;
  allItems: ClosetItem[];
  onClose: () => void;
  onDeleted: (s3Key: string) => void;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Unknown date';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Unknown date';
  }
}

function getSimilarityLabel(score: number): { label: string; color: string } {
  if (score >= 0.95) return { label: 'Nearly Identical', color: '#ef4444' };
  if (score >= 0.90) return { label: 'Very Similar', color: '#f97316' };
  if (score >= 0.85) return { label: 'Similar', color: '#f59e0b' };
  if (score >= 0.75) return { label: 'Somewhat Similar', color: '#eab308' };
  return { label: 'Slightly Similar', color: '#84cc16' };
}

export default function ItemDetailModal({
  item,
  visible,
  accessToken,
  allItems,
  onClose,
  onDeleted,
}: ItemDetailModalProps) {
  const [comparing, setComparing] = useState(false);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [showSimilar, setShowSimilar] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleFindSimilar = async () => {
    if (!item) return;
    setComparing(true);
    setSimilarItems([]);
    setShowSimilar(false);

    try {
      const similar: SimilarItem[] = [];
      for (const other of allItems) {
        if (other.s3_key === item.s3_key) continue;
        try {
          const result = await compareImages(item.s3_key, other.s3_key, accessToken);
          if (result.similarity > 0.7) {
            similar.push({
              filename: other.filename,
              s3_key: other.s3_key,
              url: other.url,
              similarity: result.similarity,
            });
          }
        } catch {
          // skip failed comparison
        }
      }
      similar.sort((a, b) => b.similarity - a.similarity);
      setSimilarItems(similar);
      setShowSimilar(true);
    } catch {
      Alert.alert('Error', 'Failed to compare items');
    } finally {
      setComparing(false);
    }
  };

  const handleDelete = () => {
    if (!item) return;
    Alert.alert(
      'Delete Item',
      'Remove this item from your closet?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteClosetItem(item.s3_key, accessToken);
              onDeleted(item.s3_key);
              onClose();
            } catch {
              Alert.alert('Error', 'Failed to delete item');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (!item) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <SafeAreaView edges={['top']} style={styles.flex}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} activeOpacity={0.7}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {item.name ?? 'Item Detail'}
            </Text>
            <View style={styles.closeButton} />
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Full image */}
            <View style={styles.imageContainer}>
              <Image
                source={{ uri: item.url }}
                style={styles.image}
                resizeMode="cover"
              />
            </View>

            {/* Name block (only when a name exists) */}
            {item.name ? (
              <View style={styles.nameBlock}>
                <Text style={styles.nameText}>{item.name}</Text>
              </View>
            ) : null}

            {/* Meta row */}
            <View style={styles.metaRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{item.category ?? 'Clothing'}</Text>
              </View>
              <Text style={styles.dateText}>{formatDate(item.uploaded_at)}</Text>
            </View>

            {/* Similar results (shown inline after compare) */}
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
                  const { label, color } = getSimilarityLabel(sim.similarity);
                  return (
                    <View key={idx} style={styles.similarCard}>
                      <View style={styles.similarImageWrap}>
                        {sim.url ? (
                          <Image source={{ uri: sim.url }} style={styles.similarImage} resizeMode="cover" />
                        ) : (
                          <View style={[styles.similarImage, styles.placeholder]} />
                        )}
                      </View>
                      <View style={styles.similarInfo}>
                        <Text style={[styles.simLabel, { color }]}>{label}</Text>
                        <Text style={styles.simPct}>{Math.round(sim.similarity * 100)}% match</Text>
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
              <View style={styles.deleteButtonWrap}>
                <TouchableOpacity
                  style={[
                    styles.deleteButton,
                    (comparing || deleting) && styles.disabledButton
                  ]}
                  onPress={handleDelete}
                  activeOpacity={0.85}
                  disabled={comparing || deleting}
                >
                  {deleting
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={styles.deleteButtonText}>DELETE ITEM</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
  },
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
    fontSize: 17,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 14,
    color: '#6b7280',
    fontFamily: 'Ubuntu-Bold',
  },
  scrollContent: {
    paddingBottom: 48,
  },
  imageContainer: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH,
    backgroundColor: '#f3f4f6',
  },
  image: {
    width: '100%',
    height: '100%',
  },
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
  similarSection: {
    marginHorizontal: 24,
    marginTop: 24,
  },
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
  similarImage: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    backgroundColor: '#e5e7eb',
  },
  similarInfo: {
    flex: 1,
  },
  simLabel: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    marginBottom: 4,
  },
  simPct: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Medium',
    color: '#6b7280',
  },
  actions: {
    paddingHorizontal: 24,
    paddingTop: 28,
    gap: 12,
  },
  deleteButtonWrap: {
    marginTop: 0,
  },
  deleteButton: {
    paddingVertical: 22,
    paddingHorizontal: 60,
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
  disabledButton: {
    opacity: 0.5,
  },
});
