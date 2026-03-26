import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator, StyleSheet, RefreshControl, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { uploadImage, getCloset, deleteClosetItem, compareImages, ClosetItem } from '../services/api';
import { getAccessToken } from '../utils/authStorage';
import CompareResults from '../components/CompareResults';
import ItemDetailModal from '../components/ItemDetailModal';
import CategoryPickerModal from '../components/CategoryPickerModal';

interface ClosetProps {
  user: { email: string; name: string } | null;
  accessToken: string;
  onLogout: () => void;
}

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  similarity: number;
}

export default function Closet({ user, accessToken, onLogout }: ClosetProps) {
  const [items, setItems] = useState<ClosetItem[]>([]);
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

  // Load closet items on mount
  useEffect(() => {
    setLoading(true);
    loadCloset();
  }, []);

  const loadCloset = async () => {
    setLoadError(null);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) return;
      
      const response = await getCloset(token);
      setItems(response.items);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load closet';
      console.error('Failed to load closet:', error);
      setLoadError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadCloset();
  };

  const handleCompareItem = async (item: ClosetItem) => {
    setSelectedItem(item);
    setComparing(true);
    setSimilarItems([]);
    
    try {
      const token = accessToken || await getAccessToken();
      if (!token) return;
      
      const similar: SimilarItem[] = [];
      
      // Compare against all other closet items
      for (const otherItem of items) {
        // Skip comparing with itself
        if (otherItem.s3_key === item.s3_key) continue;
        
        try {
          const result = await compareImages(item.s3_key, otherItem.s3_key, token);
          
          // Only show items with >70% similarity
          if (result.similarity > 0.7) {
            similar.push({
              filename: otherItem.filename,
              s3_key: otherItem.s3_key,
              url: otherItem.url,
              similarity: result.similarity
            });
          }
        } catch (error) {
          console.error(`Failed to compare with ${otherItem.filename}:`, error);
        }
      }
      
      // Sort by similarity (highest first)
      similar.sort((a, b) => b.similarity - a.similarity);
      setSimilarItems(similar);
      setShowResults(true);
    } catch (error) {
      Alert.alert('Error', 'Failed to compare item');
      console.error('Comparison failed:', error);
    } finally {
      setComparing(false);
    }
  };

  const closeResults = () => {
    setShowResults(false);
    setSelectedItem(null);
    setSimilarItems([]);
  };

  const openDetail = (item: ClosetItem) => {
    setDetailItem(item);
    setShowDetail(true);
  };

  const closeDetail = () => {
    setShowDetail(false);
    setDetailItem(null);
  };

  const handleDeleteFromResults = () => {
    if (!selectedItem) return;
    
    Alert.alert(
      'Delete Item',
      'Remove this item from your closet?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = accessToken || await getAccessToken();
              if (!token) return;
              
              await deleteClosetItem(selectedItem.s3_key, token);
              setItems(items.filter(item => item.s3_key !== selectedItem.s3_key));
              closeResults();
              Alert.alert('Success', 'Item deleted from your closet');
            } catch (error) {
              Alert.alert('Error', 'Failed to delete item');
            }
          }
        }
      ]
    );
  };

  const handleDeleteItem = async (s3Key: string) => {
    Alert.alert(
      'Delete Item',
      'Remove this item from your closet?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = accessToken || await getAccessToken();
              if (!token) return;
              
              await deleteClosetItem(s3Key, token);
              setItems(items.filter(item => item.s3_key !== s3Key));
            } catch (error) {
              Alert.alert('Error', 'Failed to delete item');
            }
          }
        }
      ]
    );
  };

  // Step 1: pick image → store URI and open category picker
  const addItem = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      Alert.alert('Permission Required', 'Camera roll access needed');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1.0,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setPendingImageUri(result.assets[0].uri);
      setShowCategoryPicker(true);
    }
  };

  // Step 2: category + optional name confirmed → upload
  const handleCategoryConfirmed = async (category: string, name?: string) => {
    if (!pendingImageUri) return;
    setUploading(true);
    try {
      const token = accessToken || await getAccessToken();
      if (!token) {
        Alert.alert('Error', 'Not authenticated');
        return;
      }
      await uploadImage(pendingImageUri, token, true, category, name);
      await loadCloset();
      setShowCategoryPicker(false);
      setPendingImageUri(null);
      Alert.alert('Success', 'Item added to your closet!');
    } catch (error) {
      Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
    } finally {
      setUploading(false);
    }
  };

  const handleCategoryCancel = () => {
    setShowCategoryPicker(false);
    setPendingImageUri(null);
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingState]}>
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={styles.loadingText}>Loading your closet</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.container, styles.loadingState]}>
        <Text style={styles.emptyTitle}>Couldn't load closet</Text>
        <Text style={styles.emptySubtitle}>{loadError}</Text>
        <TouchableOpacity
          style={[styles.fab, { marginTop: 24, width: 'auto', paddingHorizontal: 24, borderRadius: 12, height: 48 }]}
          onPress={() => { setLoading(true); loadCloset(); }}
        >
          <Text style={[styles.fabIcon, { fontSize: 16, lineHeight: 20 }]}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']}>
        <View style={styles.innerContainer}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.titleContainer}>
              <Text style={styles.title}>My Closet</Text>
              {items.length > 0 && (
                <Text style={styles.itemCount}>
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={onLogout}
              activeOpacity={0.7}
            >
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10b981" />
          }
        >
          {items.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                Your Closet is Empty
              </Text>
              <Text style={styles.emptySubtitle}>
                Tap the + button below to add your first item
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {items.map((item) => (
                <TouchableOpacity
                  key={item.s3_key}
                  style={styles.gridItem}
                  onPress={() => openDetail(item)}
                  activeOpacity={0.8}
                >
                  <View style={styles.itemCard}>
                    <Image source={{ uri: item.url }} style={styles.itemImage} resizeMode="cover" />
                  </View>
                  <View style={styles.itemMeta}>
                    <View style={styles.categoryPill}>
                      <Text style={styles.categoryPillText}>{item.category ?? 'Clothing'}</Text>
                    </View>
                    {item.name ? (
                      <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
                    ) : null}
                    <Text style={styles.itemDate} numberOfLines={1}>
                      {item.uploaded_at
                        ? new Date(item.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                        : '—'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Floating Action Button */}
        <View style={styles.fabContainer}>
          <TouchableOpacity
            style={[styles.fab, uploading && styles.fabDisabled]}
            onPress={addItem}
            activeOpacity={0.9}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator size="large" color="#fff" />
            ) : (
              <Text style={styles.fabIcon}>+</Text>
            )}
          </TouchableOpacity>
        </View>
        </View>
      </SafeAreaView>

      {/* Comparing Overlay */}
      {comparing && (
        <View style={styles.comparingOverlay}>
          <View style={styles.comparingContent}>
            <ActivityIndicator size="large" color="#10b981" />
            <Text style={styles.comparingText}>Comparing</Text>
            <Text style={styles.comparingSubtext}>Finding similar items</Text>
          </View>
        </View>
      )}

      {/* Results Modal */}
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

      {/* Item Detail Modal */}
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

      {/* Category Picker Modal */}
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
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  loadingState: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 20,
    fontSize: 17,
    color: '#9ca3af',
    fontFamily: 'Ubuntu-Medium',
  },
  innerContainer: {
    minHeight: '100%',
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 36,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  itemCount: {
    fontSize: 15,
    color: '#6b7280',
    fontFamily: 'Ubuntu-Medium',
  },
  logoutButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#10b981',
  },
  logoutText: {
    fontSize: 13,
    fontFamily: 'Ubuntu-Bold',
    color: '#10b981',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 140,
  },
  emptyState: {
    flex: 1,
    paddingVertical: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 12,
  },
  emptySubtitle: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    paddingHorizontal: 48,
    lineHeight: 24,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  gridItem: {
    width: '50%',
    padding: 8,
  },
  itemCard: {
    aspectRatio: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  itemImage: {
    width: '100%',
    height: '100%',
  },
  itemMeta: {
    paddingTop: 8,
    paddingHorizontal: 2,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#dcfce7',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  categoryPillText: {
    fontSize: 11,
    fontFamily: 'Ubuntu-Bold',
    color: '#10b981',
  },
  itemName: {
    fontSize: 12,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 2,
    marginTop: 1,
  },
  itemDate: {
    fontSize: 11,
    fontFamily: 'Ubuntu-Regular',
    color: '#9ca3af',
  },
  fabContainer: {
    position: 'absolute',
    bottom: 180,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  fab: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabDisabled: {
    backgroundColor: '#d1d5db',
  },
  fabIcon: {
    fontSize: 36,
    color: '#ffffff',
    fontWeight: '300',
    lineHeight: 36,
  },
  comparingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  comparingContent: {
    alignItems: 'center',
  },
  comparingText: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginTop: 20,
  },
  comparingSubtext: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    marginTop: 10,
  },
});

