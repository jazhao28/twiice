import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, Image, Alert,
  ActivityIndicator, StyleSheet, RefreshControl, Modal,
  TextInput, ScrollView, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { uploadImage, getCloset, deleteClosetItem, compareImages, ClosetItem } from '../services/api';
import { getAccessToken } from '../utils/authStorage';
import CompareResults from '../components/CompareResults';
import ItemDetailModal from '../components/ItemDetailModal';
import CategoryPickerModal from '../components/CategoryPickerModal';
import { colors, fonts, layout } from '../theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_PADDING = layout.marginHorizontal;
const GRID_GAP = layout.gridGap;
const NUM_COLS     = 3;
const CELL_SIZE    = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * (NUM_COLS - 1)) / NUM_COLS;
const PAGE_SIZE   = 30;

const FILTER_CATS = ['All', 'Tops', 'Pants', 'Dresses', 'Outerwear', 'Shoes', 'Accessories', 'Activewear', 'Other'];

interface ClosetProps {
  user: { email: string; name: string } | null;
  accessToken: string;
  onLogout: () => void;
}

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  score: number;
}

export default function Closet({ user, accessToken, onLogout }: ClosetProps) {
  const [items, setItems]                       = useState<ClosetItem[]>([]);
  const [visibleCount, setVisibleCount]         = useState(PAGE_SIZE);
  const [uploading, setUploading]               = useState(false);
  const [loading, setLoading]                   = useState(false);
  const [loadError, setLoadError]               = useState<string | null>(null);
  const [refreshing, setRefreshing]             = useState(false);
  const [comparing, setComparing]               = useState(false);
  const [showResults, setShowResults]           = useState(false);
  const [selectedItem, setSelectedItem]         = useState<ClosetItem | null>(null);
  const [similarItems, setSimilarItems]         = useState<SimilarItem[]>([]);
  const [detailItem, setDetailItem]             = useState<ClosetItem | null>(null);
  const [showDetail, setShowDetail]             = useState(false);
  const [pendingImageUri, setPendingImageUri]   = useState<string | null>(null);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [searchQuery, setSearchQuery]           = useState('');
  const [activeCategory, setActiveCategory]     = useState('All');

  const loadCloset = useCallback(async () => {
    setLoadError(null);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) return;
      const response = await getCloset(token);
      setItems(response.items);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Failed to load closet');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [accessToken]);

  useEffect(() => {
    setLoading(true);
    loadCloset();
  }, [loadCloset]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setVisibleCount(PAGE_SIZE);
    loadCloset();
  }, [loadCloset]);

  const loadMore = useCallback(() => {
    setVisibleCount(prev => prev + PAGE_SIZE);
  }, []);

  const handleCompareItem = useCallback(async (item: ClosetItem) => {
    setSelectedItem(item);
    setComparing(true);
    setSimilarItems([]);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) return;
      const response = await compareImages(item.url, token, items.length);
      const closetByKey = Object.fromEntries(items.map(i => [i.s3_key, i]));
      const similar: SimilarItem[] = response.results
        .filter(r => r.id !== item.s3_key && r.score >= 0.7)
        .map(r => {
          const other = closetByKey[r.id];
          if (!other) return null;
          return { filename: other.filename, s3_key: other.s3_key, url: other.url, score: r.score };
        })
        .filter((x): x is SimilarItem => x !== null);
      similar.sort((a, b) => b.score - a.score);
      setSimilarItems(similar);
      setShowResults(true);
    } catch {
      Alert.alert('Error', 'Failed to compare item');
    } finally {
      setComparing(false);
    }
  }, [accessToken, items]);

  const closeResults = useCallback(() => {
    setShowResults(false);
    setSelectedItem(null);
    setSimilarItems([]);
  }, []);

  const openDetail = useCallback((item: ClosetItem) => {
    setDetailItem(item);
    setShowDetail(true);
  }, []);

  const closeDetail = useCallback(() => {
    setShowDetail(false);
  }, []);

  const handleDeleteFromResults = useCallback(() => {
    if (!selectedItem) return;
    Alert.alert('Delete Item', 'Remove this item from your closet?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const token = accessToken || await getAccessToken();
            if (!token) return;
            await deleteClosetItem(selectedItem.s3_key, token);
            setItems(prev => prev.filter(i => i.s3_key !== selectedItem.s3_key));
            closeResults();
          } catch {
            Alert.alert('Error', 'Failed to delete item');
          }
        },
      },
    ]);
  }, [selectedItem, accessToken, closeResults]);

  const addItem = useCallback(async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('Permission Required', 'Camera roll access needed');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1.0,
    });
    if (!result.canceled && result.assets?.[0]) {
      setPendingImageUri(result.assets[0].uri);
      setShowCategoryPicker(true);
    }
  }, []);

  const handleCategoryConfirmed = useCallback(async (category: string, name?: string, description?: string) => {
    if (!pendingImageUri) return;
    setUploading(true);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) { Alert.alert('Error', 'Not authenticated'); return; }
      await uploadImage(pendingImageUri, token, true, category, name, description);
      await loadCloset();
      setShowCategoryPicker(false);
      setPendingImageUri(null);
      Alert.alert('Success', 'Item added to your closet!');
    } catch (error) {
      Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
    } finally {
      setUploading(false);
    }
  }, [pendingImageUri, accessToken, loadCloset]);

  const handleCategoryCancel = useCallback(() => {
    setShowCategoryPicker(false);
    setPendingImageUri(null);
  }, []);

  const filteredItems = useMemo(() => {
    let result = items;
    if (activeCategory !== 'All') {
      result = result.filter(item => item.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(item =>
        item.name?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q)
      );
    }
    return result.slice(0, visibleCount);
  }, [items, activeCategory, searchQuery, visibleCount]);

  const renderItem = useCallback(({ item }: { item: ClosetItem }) => (
    <TouchableOpacity
      style={styles.gridCell}
      onPress={() => openDetail(item)}
      activeOpacity={0.85}
    >
      <Image
        source={{ uri: item.thumbnail_url || item.url }}
        style={styles.cellImage}
        resizeMode="cover"
      />
    </TouchableOpacity>
  ), [openDetail]);

  if (loading) {
    return (
      <View style={[styles.container, styles.centred]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading your closet</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.container, styles.centred]}>
        <Text style={styles.emptyTitle}>Couldn't load closet</Text>
        <Text style={styles.emptySubtitle}>{loadError}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); loadCloset(); }}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.flex}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={styles.title}>Closet</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.headerIconBtn, uploading && styles.headerIconBtnDisabled]}
              onPress={addItem}
              activeOpacity={0.8}
              disabled={uploading}
            >
              {uploading
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Ionicons name="add" size={22} color={colors.textPrimary} />
              }
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Search bar ── */}
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search your closet"
              placeholderTextColor={colors.darkGrey}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            <Ionicons name="search" size={18} color={colors.darkGrey} style={styles.searchIcon} />
          </View>
        </View>

        {/* ── Category filter ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScrollView}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_CATS.map((cat) => {
            const active = activeCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setActiveCategory(cat)}
                activeOpacity={0.75}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Grid ── */}
        <FlatList
          data={filteredItems}
          renderItem={renderItem}
          keyExtractor={(item) => item.s3_key}
          numColumns={NUM_COLS}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.columnWrapper}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="shirt-outline" size={52} color={colors.lightGrey} style={{ marginBottom: 16 }} />
              <Text style={styles.emptyTitle}>
                {searchQuery || activeCategory !== 'All' ? 'No items found' : 'Your closet is empty'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery || activeCategory !== 'All'
                  ? 'Try a different search or category'
                  : 'Tap + to add your first item'}
              </Text>
            </View>
          }
          ListFooterComponent={
            visibleCount < items.length
              ? <ActivityIndicator style={{ marginVertical: 16 }} color={colors.primary} />
              : null
          }
        />
      </SafeAreaView>

      {/* ── Comparing overlay ── */}
      {comparing && (
        <View style={styles.comparingOverlay}>
          <View style={styles.comparingContent}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.comparingText}>Comparing</Text>
            <Text style={styles.comparingSubtext}>Finding similar items…</Text>
          </View>
        </View>
      )}

      {/* ── Results modal ── */}
      <Modal
        visible={showResults}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeResults}
      >
        {selectedItem && (
          <CompareResults
            selectedImageUrl={selectedItem.url}
            similarItems={similarItems}
            onClose={closeResults}
            onDelete={handleDeleteFromResults}
          />
        )}
      </Modal>

      {/* ── Item detail modal ── */}
      <ItemDetailModal
        item={detailItem}
        visible={showDetail}
        accessToken={accessToken}
        allItems={items}
        onClose={closeDetail}
        onDeleted={(s3Key) => {
          setItems(prev => prev.filter(i => i.s3_key !== s3Key));
          setDetailItem(null);
        }}
        onUpdated={(updatedItem) => {
          setItems(prev => prev.map(i => i.s3_key === updatedItem.s3_key ? updatedItem : i));
          setDetailItem(updatedItem);
        }}
        onDeleteFailed={loadCloset}
      />

      {/* ── Category picker ── */}
      <CategoryPickerModal
        visible={showCategoryPicker}
        imageUri={pendingImageUri}
        uploading={uploading}
        onConfirm={handleCategoryConfirmed}
        onCancel={handleCategoryCancel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex:      { flex: 1 },
  centred:   { justifyContent: 'center', alignItems: 'center' },

  loadingText: {
    marginTop: 16,
    fontSize: 14,
    color: colors.darkGrey,
    fontFamily: fonts.medium,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.marginHorizontal,
    paddingTop: 8,
    paddingBottom: 16,
  },
  title: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row', gap: 8,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.02)',
  },
  headerIconBtnDisabled: { opacity: 0.5 },

  // ── Search ──
  searchRow: {
    paddingHorizontal: layout.marginHorizontal,
    marginBottom: layout.marginBottom,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 48,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.02)',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.textPrimary,
  },
  searchIcon: { marginLeft: 6 },

  // ── Category filter ──
  filterScrollView: {
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: 12,
  },
  filterRow: {
    paddingHorizontal: layout.marginHorizontal,
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.03)',
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    shadowOpacity: 0.2, // Stronger shadow for active pill
    shadowColor: colors.primary,
  },
  filterChipText: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: colors.darkGrey,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },

  // ── Grid ──
  listContent: {
    paddingHorizontal: GRID_PADDING,
    paddingTop: GRID_PADDING,
    paddingBottom: 100,
  },
  columnWrapper: { gap: GRID_GAP },
  gridCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    backgroundColor: '#FAFAFA',
    marginBottom: GRID_GAP,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.03)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  cellImage: { width: '100%', height: '100%', borderRadius: 16 },

  // ── Empty state ──
  emptyState: {
    paddingTop: 80, alignItems: 'center', paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
    textAlign: 'center',
    lineHeight: 22,
  },
  retryBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: colors.primary,
    borderRadius: 12,
  },
  retryText: { fontSize: 14, fontFamily: fonts.bold, color: colors.textOnPrimary },

  // ── Comparing overlay ──
  comparingOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    justifyContent: 'center', alignItems: 'center',
  },
  comparingContent: { alignItems: 'center' },
  comparingText: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginTop: 20,
  },
  comparingSubtext: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
    marginTop: 8,
  },
});
