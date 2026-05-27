import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, Image, Alert,
  ActivityIndicator, StyleSheet, RefreshControl, Modal,
  TextInput, ScrollView, Dimensions, Animated, Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { uploadImage, getCloset, deleteClosetItem, compareImages, ClosetItem } from '../services/api';
import { getAccessToken } from '../utils/authStorage';
import CompareResults from '../components/CompareResults';
import ItemDetailModal from '../components/ItemDetailModal';
import CategoryPickerModal from '../components/CategoryPickerModal';
import ErrorToast from '../components/ErrorToast';
import { colors, fonts, layout, spacing, NAV_BAR_RESERVATION, NAV_BAR_COLUMN_TAIL } from '../theme';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
/** Header + / edit assets — same box so both read equal size */
const HEADER_ACTION_ICON_SIZE = 34;
const GRID_PADDING = layout.marginHorizontal;
const GRID_GAP = layout.gridGap;
const NUM_COLS = 3;
const CELL_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * (NUM_COLS - 1)) / NUM_COLS;

const PAGE_SIZE = 30;

function SkeletonGrid({ theme }: { theme: any }) {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={{ paddingHorizontal: GRID_PADDING }}>
      {[0, 1, 2, 3].map(row => (
        <View key={row} style={{ flexDirection: 'row', gap: GRID_GAP, marginBottom: GRID_GAP }}>
          {[0, 1, 2].map(col => (
            <Animated.View
              key={col}
              style={{
                width: CELL_SIZE,
                height: CELL_SIZE,
                backgroundColor: theme.backgroundMuted,
                borderRadius: 4,
                opacity: pulse,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const FILTER_CATS = ['All', 'Tops', 'Pants', 'Shorts', 'Dresses', 'Skirts', 'Jackets', 'Sweaters', 'Shoes', 'Accessories', 'Other'];

interface ClosetProps {
  user: { email: string; name: string } | null;
  accessToken: string;
  onLogout: () => void;
  onItemCountChange?: (count: number) => void;
  refreshKey?: number;
}

interface SimilarItem {
  s3_key: string;
  url: string;
  thumbnail_url?: string;
  name?: string;
  score: number;
}

export default function Closet({ user, accessToken, onLogout, onItemCountChange, refreshKey }: ClosetProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ClosetItem[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedItem, setSelectedItem] = useState<ClosetItem | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [detailItem, setDetailItem] = useState<ClosetItem | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [uploadErrorMsg, setUploadErrorMsg] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);

  // ── Delete Mode ──
  const [deleteMode, setDeleteMode] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<ClosetItem | null>(null);

  // ── Add Item Flow ──
  type AddFlowState = 'idle' | 'camera' | 'preview' | 'edit';
  const [addFlow, setAddFlow] = useState<AddFlowState>('idle');
  const [addImage, setAddImage] = useState<string | null>(null);
  const [addName, setAddName] = useState('');
  const [addCategory, setAddCategory] = useState<string[]>([]);
  const [addDescription, setAddDescription] = useState('');
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const tagOpacityMap = useRef<Record<string, Animated.Value>>({});
  const EDIT_TAGS = ['Tops', 'Pants', 'Shorts', 'Dresses', 'Skirts', 'Jackets', 'Sweaters', 'Shoes', 'Accessories', 'Other'];

  const getTagOpacity = useCallback((tag: string) => {
    if (!tagOpacityMap.current[tag]) {
      tagOpacityMap.current[tag] = new Animated.Value(1);
    }
    return tagOpacityMap.current[tag];
  }, []);

  const toggleTag = useCallback((tag: string) => {
    Haptics.selectionAsync();
    const opacity = getTagOpacity(tag);
    Animated.sequence([
      Animated.timing(opacity, { toValue: 0.55, duration: 90, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();

    setAddCategory(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  }, [getTagOpacity]);

  const loadCloset = useCallback(async () => {
    setLoadError(null);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) return;
      const response = await getCloset(token);
      setItems(response.items);
      onItemCountChange?.(response.items.length);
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

  useEffect(() => {
    if (refreshKey) loadCloset();
  }, [refreshKey, loadCloset]);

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
      const closetByKey = Object.fromEntries(items.map(i => [i.image_id, i]));
      const similar = response.results
        .filter(r => r.id !== item.image_id && r.score >= 0.7)
        .reduce<SimilarItem[]>((acc, r) => {
          const other = closetByKey[r.id];
          if (!other) return acc;
          acc.push({ s3_key: other.s3_key, url: other.url, thumbnail_url: other.thumbnail_url, name: other.name, score: r.score });
          return acc;
        }, []);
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

  // ── Add Item Handlers ──
  const openAddCamera = useCallback(async () => {
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        // Fall back to library
        const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!libPerm.granted) { Alert.alert('Permission Required', 'Camera or library access needed'); return; }
        const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 1.0 });
        if (!picked.canceled && picked.assets?.[0]) {
          setAddImage(picked.assets[0].uri);
          setAddFlow('preview');
        }
        return;
      }
    }
    setAddFlow('camera');
  }, [cameraPermission, requestCameraPermission]);

  const pickFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission Required', 'Camera roll access needed'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 1.0 });
    if (!result.canceled && result.assets?.[0]) {
      setAddImage(result.assets[0].uri);
      setAddFlow('preview');
    }
  }, []);

  const takePhoto = useCallback(async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1.0 });
      if (photo?.uri) {
        setAddImage(photo.uri);
        setAddFlow('preview');
      }
    } catch { Alert.alert('Error', 'Failed to take picture'); }
  }, []);

  const confirmPreview = useCallback(() => {
    setAddName('');
    setAddCategory([]);
    setAddDescription('');
    setAddFlow('edit');
  }, []);

  const submitItem = useCallback(async () => {
    if (!addImage) return;
    setUploading(true);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) { Alert.alert('Error', 'Not authenticated'); return; }
      const res = await uploadImage(addImage, token, true, addCategory.join(', ') || 'Other', addName || undefined, addDescription || undefined);
      await loadCloset();
      setAddFlow('idle');
      setAddImage(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (res.indexed === false) {
        setUploadSuccessMsg("Saved! Similarity search may take a moment.");
      } else {
        setUploadSuccessMsg('Item added to your closet!');
      }
    } catch (error) {
      setUploadErrorMsg(error instanceof Error ? error.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  }, [addImage, addName, addCategory, addDescription, accessToken, loadCloset]);

  const cancelAdd = useCallback(() => {
    setAddFlow('idle');
    setAddImage(null);
    setAddName('');
    setAddDescription('');
  }, []);

  const filteredItems = useMemo(() => {
    let result = items;
    if (activeCategory !== 'All') {
      result = result.filter(item =>
        item.category?.split(',').map(t => t.trim()).includes(activeCategory)
      );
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

  const renderItem = useCallback(({ item }: { item: ClosetItem }) => {
    if (deleteMode) {
      return (
        <TouchableOpacity
          style={styles.gridCell}
          onPress={() => setConfirmDeleteItem(item)}
          activeOpacity={0.85}
        >
          <Image
            source={{ uri: item.thumbnail_url || item.url }}
            style={styles.cellImage}
            resizeMode="contain"
          />
          <View style={styles.deleteModeDim} pointerEvents="none" />
          <View style={styles.deleteOverlay} pointerEvents="box-none">
            <Image
              source={require('../../assets/icons/delete.png')}
              style={[styles.deleteIcon, { tintColor: theme.primary }]}
              resizeMode="contain"
            />
          </View>
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity
        style={styles.gridCell}
        onPress={() => openDetail(item)}
        activeOpacity={0.85}
      >
        <Image
          source={{ uri: item.thumbnail_url || item.url }}
          style={styles.cellImage}
          resizeMode="contain"
        />
        {item.name ? (
          <View style={styles.cellNameOverlay}>
            <Text style={styles.cellNameText} numberOfLines={1}>{item.name}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  }, [deleteMode, openDetail]);

  if (!accessToken) {
    return (
      <SafeAreaView style={[styles.container, styles.centred]} edges={['top']}>
        <Ionicons name="shirt-outline" size={56} color={theme.darkGrey} style={{ marginBottom: 16 }} />
        <Text style={styles.emptyTitle}>Your closet lives here</Text>
        <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: theme.darkGrey, textAlign: 'center', marginTop: 8, paddingHorizontal: 40 }}>
          Sign in to build your closet and start preventing duplicate purchases.
        </Text>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={[styles.header, { marginTop: Math.max(0, layout.marginTop - 0) }]}>
          <Text style={styles.title}>Closet</Text>
        </View>
        <SkeletonGrid theme={theme} />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={[styles.container, styles.centred]} edges={['top']}>
        <Text style={styles.emptyTitle}>Couldn't load closet</Text>
        <Text style={{ fontSize: 14, color: '#999', marginTop: 8 }}>{loadError}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); loadCloset(); }}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Add Item Flow (Inline) ── */}
      {addFlow === 'camera' && (
        <View style={styles.addCameraPage}>
          <View style={[styles.addTopHeader, { marginTop: Math.max(0, layout.marginTop - insets.top) }]}>
            <Text style={[styles.scanTitle, styles.addHeaderTitleLeft]}>New Item</Text>
            <TouchableOpacity
              onPress={cancelAdd}
              style={styles.addHeaderCloseBtn}
              activeOpacity={0.75}
            >
              <Ionicons name="close-outline" size={40} color={theme.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.addViewfinderWrapper}>
            <View style={styles.viewfinderContainer}>
            <CameraView ref={cameraRef} style={styles.addViewfinderCamera} facing="back" />
            <View style={[styles.scannerCorner, styles.topLeft]} />
            <View style={[styles.scannerCorner, styles.topRight]} />
            <View style={[styles.scannerCorner, styles.bottomLeft]} />
            <View style={[styles.scannerCorner, styles.bottomRight]} />
          </View>
          </View>

          <View style={styles.addCameraControlsRow}>
            <TouchableOpacity style={styles.addLibraryBtnCircle} onPress={pickFromLibrary} activeOpacity={0.75}>
              <Image
                source={require('../../assets/icons/add_image_icon.png')}
                style={[ { width: 68, height: 68 }, { tintColor: theme.primary } ]}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={takePhoto} activeOpacity={0.75} style={styles.addShutterBtnCircle}>
              <Image source={require('../../assets/icons/shutter.png')} style={{ width: 93, height: 93 }} resizeMode="contain" />
            </TouchableOpacity>
            <View style={styles.addControlSpacer} />
          </View>

          <View style={styles.addNavBarReservation} />
        </View>
      )}

      {addFlow === 'preview' && addImage && (
        <View style={styles.addCameraPage}>
          <View style={[styles.topHeader, { marginTop: Math.max(0, layout.marginTop - insets.top) }]}>
            <Text style={styles.scanTitle}>Preview</Text>
          </View>

          <View style={styles.addViewfinderWrapper}>
            <View style={styles.viewfinderContainer}>
              <Image source={{ uri: addImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
              <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.4)' }]} />
              <Image source={{ uri: addImage }} style={styles.previewImage} resizeMode="contain" />
            </View>
          </View>

          <View style={styles.addPreviewControlsRow}>
            <TouchableOpacity style={styles.cancelCircle} onPress={cancelAdd} activeOpacity={0.75}>
              <Ionicons name="close" size={48} color={theme.textOnPrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmCircle} onPress={confirmPreview} activeOpacity={0.75}>
              <Ionicons name="checkmark" size={48} color={theme.textOnPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.addNavBarReservation} />
        </View>
      )}

      {addFlow === 'edit' && addImage && (
        <View style={styles.addPage}>
          <ScrollView
            style={{ width: SCREEN_WIDTH }}
            contentContainerStyle={{ paddingBottom: NAV_BAR_RESERVATION + layout.sectionGap, alignItems: 'center' }}
            showsVerticalScrollIndicator={false}
          >

            {/* Header */}
            <View style={styles.addHeaderRow}>
              <Text style={styles.scanTitle}>Edit Item</Text>
              <TouchableOpacity onPress={cancelAdd} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close-outline" size={40} color={theme.primary} />
              </TouchableOpacity>
            </View>

            {/* Image box — blur background + contained image like preview */}
            <View style={styles.editImageBox}>
              <Image source={{ uri: addImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
              <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
              <Image source={{ uri: addImage }} style={{ flex: 1 }} resizeMode="contain" />
            </View>

            {/* Item Name — Material Outlined Input */}
            <View style={styles.outlinedField}>
              <Text style={styles.outlinedLabel}>Item Name</Text>
              <TextInput
                style={styles.outlinedInput}
                placeholder="Input"
                placeholderTextColor="#999"
                value={addName}
                onChangeText={setAddName}
              />
            </View>

            {/* Add Tags */}
            <View style={styles.editTagsRow}>
              <Text style={styles.editTagsTitle}>Add tags</Text>
              <View style={styles.editTagsWrap}>
                {EDIT_TAGS.map(tag => (
                  <Animated.View key={tag} style={{ opacity: getTagOpacity(tag) }}>
                    <TouchableOpacity
                      onPress={() => toggleTag(tag)}
                      style={[styles.editTag, addCategory.includes(tag) && styles.editTagActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.editTagText, addCategory.includes(tag) && styles.editTagTextActive]}>{tag}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                ))}
              </View>
            </View>

            {/* Description — Material Outlined Input */}
            <View style={styles.outlinedField}>
              <Text style={styles.outlinedLabel}>Description</Text>
              <TextInput
                style={[styles.outlinedInput, { height: 80, textAlignVertical: 'top' }]}
                placeholder="Optional description"
                placeholderTextColor="#999"
                value={addDescription}
                onChangeText={setAddDescription}
                multiline
              />
            </View>

            {/* Submit */}
            <TouchableOpacity style={styles.editSubmitBtn} onPress={submitItem} disabled={uploading} activeOpacity={0.75}>
              {uploading
                ? <ActivityIndicator color={theme.textOnPrimary} />
                : <Text style={styles.editSubmitText}>Add to Closet</Text>
              }
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {/* ── Main Closet View ── */}
      {addFlow === 'idle' && (
        <>
          <View style={[styles.header, { marginTop: Math.max(0, layout.marginTop - insets.top) }]}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Closet</Text>
              {items.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{items.length}</Text>
                </View>
              )}
            </View>
            <View style={styles.headerActions}>
              {/* Left slot: add (same 44×44 slot as edit; placeholder in delete mode so alignment doesn’t shift) */}
              {deleteMode ? (
                <View style={styles.headerIconBtn} pointerEvents="none" />
              ) : (
                <TouchableOpacity
                  style={styles.headerIconBtn}
                  onPress={openAddCamera}
                  activeOpacity={0.75}
                  disabled={uploading}
                >
                  <View style={styles.headerIconGlyphWrap}>
                    {uploading ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <Image
                        source={require('../../assets/icons/new_item.png')}
                        style={[styles.headerIconImageInWrap, { tintColor: theme.primary }]}
                        resizeMode="contain"
                      />
                    )}
                  </View>
                </TouchableOpacity>
              )}

              {/* Right: edit / close — identical outer slot and inner glyph box */}
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => setDeleteMode(prev => !prev)}
                activeOpacity={0.75}
              >
                <View style={styles.headerIconGlyphWrap}>
                  {deleteMode ? (
                    <Ionicons
                      name="close-outline"
                      size={HEADER_ACTION_ICON_SIZE}
                      color={theme.primary}
                      style={styles.headerIonIcon}
                    />
                  ) : (
                    <Image
                      source={require('../../assets/icons/edit.png')}
                      style={[styles.headerEditGlyphImage, { tintColor: theme.primary }]}
                      resizeMode="contain"
                    />
                  )}
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Search bar ── */}
          <View style={styles.searchRow}>
            <View style={styles.searchBar}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search your closet"
                placeholderTextColor={theme.primary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
              <Ionicons name="search" size={20} color={theme.primary} style={styles.searchIcon} />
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
                  onPress={() => { Haptics.selectionAsync(); setActiveCategory(cat); }}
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
            style={styles.closetList}
            data={filteredItems}
            extraData={deleteMode}
            renderItem={renderItem}
            keyExtractor={(item) => item.s3_key}
            numColumns={NUM_COLS}
            contentContainerStyle={[
              styles.listContent,
              filteredItems.length === 0 && styles.listContentWhenEmpty,
            ]}
            columnWrapperStyle={styles.columnWrapper}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
            }
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {activeCategory !== 'All' || searchQuery.trim() ? 'No items found' : 'Your closet is empty'}
                </Text>
                {activeCategory === 'All' && !searchQuery.trim() ? (
                  <>
                    <Text style={styles.emptySubtitle}>Add your first item to get started</Text>
                    <TouchableOpacity
                      style={styles.emptyCtaBtn}
                      onPress={openAddCamera}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.emptyCtaBtnText}>Add Item</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
              </View>
            }
            ListFooterComponent={
              visibleCount < items.length
                ? <ActivityIndicator style={{ marginVertical: 16 }} color={theme.primary} />
                : null
            }
          />
        </>
      )}

      {/* ── Comparing overlay ── */}
      {comparing && (
        <View style={styles.comparingOverlay}>
          <View style={styles.comparingContent}>
            <ActivityIndicator size="large" color={theme.primary} />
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

      {/* ── Delete Confirmation Modal ── */}
      {confirmDeleteItem && (
        <Modal transparent animationType="fade" visible={!!confirmDeleteItem} onRequestClose={() => setConfirmDeleteItem(null)}>
          <View style={styles.confirmBackdrop}>
            <View style={styles.confirmCard}>
              {/* Item thumbnail */}
              <View style={styles.confirmThumb}>
                <Image
                  source={{ uri: confirmDeleteItem.thumbnail_url || confirmDeleteItem.url }}
                  style={StyleSheet.absoluteFillObject}
                  resizeMode="cover"
                  blurRadius={20}
                />
                <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.3)' }]} />
                <Image
                  source={{ uri: confirmDeleteItem.thumbnail_url || confirmDeleteItem.url }}
                  style={{ flex: 1 }}
                  resizeMode="contain"
                />
              </View>

              {/* Question */}
              <Text style={styles.confirmTitle}>
                Delete {confirmDeleteItem.name || 'this item'}?
              </Text>

              {/* No / Yes */}
              <View style={styles.confirmBtnRow}>
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmBtnNo]}
                  onPress={() => setConfirmDeleteItem(null)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.confirmBtnTextNo}>No</Text>
                </TouchableOpacity>
                <View style={styles.confirmBtnDivider} />
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmBtnYes]}
                  onPress={async () => {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    const target = confirmDeleteItem;
                    setConfirmDeleteItem(null);
                    try {
                      const token = accessToken || await getAccessToken();
                      if (!token) return;
                      await deleteClosetItem(target.s3_key, token);
                      setItems(prev => prev.filter(i => i.s3_key !== target.s3_key));
                    } catch {
                      Alert.alert('Error', 'Failed to delete item');
                    }
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={styles.confirmBtnTextYes}>Yes</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
      <ErrorToast message={uploadErrorMsg} onDismiss={() => setUploadErrorMsg(null)} />
      <ErrorToast message={uploadSuccessMsg} variant="success" onDismiss={() => setUploadSuccessMsg(null)} />
    </SafeAreaView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  flex: { flex: 1 },
  centred: { justifyContent: 'center', alignItems: 'center' },

  /** Light frosted overlay in edit/delete mode (reference: faded but still readable) */
  deleteModeDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: isDark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(255, 255, 255, 0.65)',
  },
  deleteOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  } as any,
  deleteIcon: {
    width: 32,
    height: 32,
  },

  // ── Custom delete confirm modal ──
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCard: {
    width: SCREEN_WIDTH - 60,
    backgroundColor: theme.background,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: theme.primary,
    overflow: 'hidden',
  },
  confirmThumb: {
    width: '100%',
    height: 260,
    backgroundColor: '#f0f0f0',
  },
  confirmTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: theme.primary,
    textAlign: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: theme.primary,
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4, // Added depth
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  confirmBtnNo:  {
    borderBottomColor: '#f0f0f0',
  },
  confirmBtnYes: {
    borderBottomColor: 'rgba(0,85,255,0.1)',
  },
  confirmBtnDivider: {
    width: 1,
    backgroundColor: theme.primary,
  },
  confirmBtnTextNo: {
    fontSize: 18,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  confirmBtnTextYes: {
    fontSize: 18,
    fontFamily: fonts.bold,
    color: theme.primary,
  },

  loadingText: {
    marginTop: spacing.md,
    fontSize: 14,
    color: theme.darkGrey,
    fontFamily: fonts.medium,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.marginHorizontal,
    paddingTop: layout.marginBottom,
    paddingBottom: layout.sectionGap,
  },
  title: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countBadge: {
    backgroundColor: theme.backgroundMuted,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  countBadgeText: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: theme.darkGrey,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  /** Fixed glyph box — both actions use this so vertical position matches */
  headerIconGlyphWrap: {
    width: HEADER_ACTION_ICON_SIZE,
    height: HEADER_ACTION_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconImageInWrap: {
    width: HEADER_ACTION_ICON_SIZE,
    height: HEADER_ACTION_ICON_SIZE,
  },
  /**
   * edit.png draws the square lower in the canvas than new_item.png (pencil extends the bbox).
   * Nudge up so the frames line up; keep same pixel size as +.
   */
  headerEditGlyphImage: {
    width: HEADER_ACTION_ICON_SIZE,
    height: HEADER_ACTION_ICON_SIZE,
    transform: [{ translateY: -1 }],
  },
  headerIonIcon: {
    width: HEADER_ACTION_ICON_SIZE,
    height: HEADER_ACTION_ICON_SIZE,
    textAlign: 'center',
    lineHeight: HEADER_ACTION_ICON_SIZE,
    ...Platform.select({
      android: { textAlignVertical: 'center' as const, includeFontPadding: false },
      default: {},
    }),
  },
  addIconBorder: {
    borderWidth: 2,
    borderColor: theme.primary,
    borderRadius: 6,
    width: 28,
    height: 28,
    textAlign: 'center',
    overflow: 'hidden',
    lineHeight: 24,
    fontSize: 24,
  },
  headerIconBtnDisabled: { opacity: 0.5 },

  // ── Search ──
  searchRow: {
    paddingHorizontal: layout.marginHorizontal,
    marginBottom: layout.sectionGap,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.background,
    borderWidth: 2,
    borderColor: theme.primary,
    borderRadius: 28,
    paddingHorizontal: 24,
    height: 56,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: fonts.medium,
    color: theme.primary,
  },
  searchIcon: { marginLeft: 8 },

  // ── Category filter ──
  filterScrollView: {
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: layout.sectionGap,
  },
  filterRow: {
    paddingHorizontal: layout.marginHorizontal,
    gap: 10,
    alignItems: 'center',
  },
  filterChip: {
    height: 32,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: theme.backgroundMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: theme.primary,
  },
  filterChipText: {
    fontSize: 14,
    fontFamily: fonts.medium,
    color: theme.primary,
  },
  filterChipTextActive: {
    color: theme.textOnPrimary,
  },

  // ── Grid ──
  closetList: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: GRID_PADDING,
    paddingBottom: NAV_BAR_RESERVATION,
    gap: GRID_GAP,
  },
  /** Fill list viewport so empty state centers between filters and navbar reservation */
  listContentWhenEmpty: {
    flexGrow: 1,
  },
  columnWrapper: { gap: GRID_GAP },
  gridCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: GRID_GAP,
  },
  cellImage: { width: '100%', height: '100%' },
  cellNameOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.52)',
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  cellNameText: {
    fontSize: 10,
    fontFamily: fonts.bold,
    color: '#fff',
    textAlign: 'center',
  },

  // ── Empty state ──
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: '#999999',
    lineHeight: 28,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyCtaBtn: {
    marginTop: 24,
    paddingHorizontal: 40,
    paddingVertical: 14,
    backgroundColor: theme.primary,
    borderRadius: 14,
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  emptyCtaBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  retryBtn: {
    marginTop: layout.sectionGap,
    paddingHorizontal: layout.marginHorizontal,
    paddingVertical: 12,
    backgroundColor: theme.primary,
    borderRadius: 10,
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  retryText: {
    color: theme.textOnPrimary,
    fontFamily: fonts.bold,
  },

  // ── Comparing overlay ──
  comparingOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: theme.overlay,
    justifyContent: 'center', alignItems: 'center',
  },
  comparingContent: { alignItems: 'center' },
  comparingText: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginTop: layout.sectionGap,
  },
  comparingSubtext: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    marginTop: spacing.sm,
  },

  // ── Add Item Flow ──
  addPage: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
    paddingTop: layout.sectionGap,
  },
  addCameraPage: {
    flex: 1,
    backgroundColor: theme.background,
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  topHeader: {
    paddingVertical: layout.marginBottom,
    minHeight: 48,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    flexShrink: 0,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  addTopHeader: {
    minHeight: 48,
    paddingVertical: layout.marginBottom,
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexDirection: 'row',
    width: SCREEN_WIDTH,
    position: 'relative',
    marginBottom: 10,
    flexShrink: 0,
  },
  addHeaderCloseBtn: {
    position: 'absolute',
    right: layout.marginHorizontal,
    top: 10,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addViewfinderWrapper: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: layout.sectionGap,
  },
  addViewfinderCamera: {
    ...StyleSheet.absoluteFillObject,
  },
  addHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    minHeight: 40,
    marginBottom: layout.sectionGap,
  },
  scanTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
    lineHeight: 24, // Matches 24px baseline better on RN than generic 21 for 24px font
  },
  addHeaderTitleLeft: {
    marginLeft: layout.marginHorizontal,
    textAlign: 'left',
  },
  viewfinderContainer: {
    flex: 1,
    width: SCREEN_WIDTH - 40,
    maxWidth: '100%',
    minHeight: 260,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 36,
    overflow: 'hidden',
    shadowColor: isDark ? 'transparent' : '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
    backgroundColor: theme.backgroundMuted,
  },
  scannerCorner: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: '#FFFFFF',
  },
  topLeft: {
    top: 32,
    left: 32,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 16,
  },
  topRight: {
    top: 32,
    right: 32,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 16,
  },
  bottomLeft: {
    bottom: 32,
    left: 32,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 16,
  },
  bottomRight: {
    bottom: 32,
    right: 32,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16,
  },
  cameraControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH,
    paddingHorizontal: 40,
  },
  libraryBtn: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSpacer: {
    width: 68,
    height: 68,
  },
  previewControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH,
    paddingHorizontal: 54, // Match scan page offset
  },
  cancelCircle: {
    width: 93,
    height: 93,
    borderRadius: 46.5,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCircle: {
    width: 93,
    height: 93,
    borderRadius: 46.5,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCameraControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    width: SCREEN_WIDTH,
    marginBottom: layout.sectionGap,
    flexShrink: 0,
  },
  addPreviewControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH,
    paddingHorizontal: layout.marginHorizontal,
    marginBottom: layout.sectionGap,
    flexShrink: 0,
  },
  addLibraryBtnCircle: {
    width: 93,
    height: 93,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addShutterBtnCircle: {
    width: 93,
    height: 93,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addControlSpacer: {
    width: 93,
    height: 93,
  },
  addNavBarReservation: {
    width: SCREEN_WIDTH - 40,
    height: NAV_BAR_COLUMN_TAIL,
    alignSelf: 'center',
    borderRadius: 88,
    flexShrink: 0,
  },

  // ── Edit Item ──
  editImageBox: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 477,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    borderRadius: 36,
    backgroundColor: theme.backgroundMuted,
    marginBottom: layout.sectionGap,
    overflow: 'hidden',
  },

  // Material Design Outlined Text Field
  outlinedField: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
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

  // Tags section
  editTagsRow: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    marginBottom: layout.sectionGap,
  },
  editTagsTitle: {
    fontSize: 16,
    fontFamily: fonts.medium,
    color: theme.primary,
    lineHeight: 21,
    marginBottom: layout.marginBottom,
  },
  editTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  editTag: {
    height: 32,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.backgroundMuted,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  editTagActive: {
    backgroundColor: theme.primary,
  },
  editTagText: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  editTagTextActive: {
    color: theme.textOnPrimary,
  },
  editSubmitBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: layout.sectionGap,
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  editSubmitText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
});
