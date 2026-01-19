import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { uploadImage } from '../services/api';

interface ClosetProps {
  user: { email: string; name: string } | null;
  onLogout: () => void;
}

export default function Closet({ user, onLogout }: ClosetProps) {
  const [items, setItems] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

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
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      const imageUri = result.assets[0].uri;
      
      // Upload to backend
      setUploading(true);
      try {
        const response = await uploadImage(imageUri);
        console.log('Closet item uploaded:', response);
        // Add to local state after successful upload
        setItems([...items, imageUri]);
        Alert.alert('Success', 'Item added to your closet!');
      } catch (error) {
        Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
      } finally {
        setUploading(false);
      }
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']}>
        <View style={styles.innerContainer}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.titleContainer}>
              <Text style={styles.title}>My Closet</Text>
              {user && (
                <Text style={styles.userEmail}>{user.email}</Text>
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
          <Text style={styles.subtitle}>
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {items.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                Start Building Your Closet
              </Text>
              <Text style={styles.emptySubtitle}>
                Add items you own to compare when shopping
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {items.map((uri, index) => (
                <View key={index} style={styles.gridItem}>
                  <View style={styles.itemCard}>
                    <Image source={{ uri }} style={styles.itemImage} resizeMode="cover" />
                  </View>
                </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#112e19',
  },
  innerContainer: {
    minHeight: '100%',
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 4,
  },
  logoutButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#1a4024',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#58cc02',
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#58cc02',
  },
  subtitle: {
    fontSize: 16,
    color: '#9ca3af',
    marginBottom: 20,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 100,
  },
  emptyState: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  gridItem: {
    width: '50%',
    padding: 6,
  },
  itemCard: {
    aspectRatio: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1a4024',
  },
  itemImage: {
    width: '100%',
    height: '100%',
  },
  fabContainer: {
    position: 'absolute',
    bottom: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  fab: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#58cc02',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabDisabled: {
    backgroundColor: '#9ca3af',
  },
  fabIcon: {
    fontSize: 40,
    color: '#fff',
    fontWeight: '300',
  },
});

