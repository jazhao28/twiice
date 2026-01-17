import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, Alert, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Button from '../components/Button';
import { uploadImage, listUserImages, compareImages } from '../services/api';
import { colors, spacing, commonStyles } from '../theme';

interface HomeProps {
  onGoToCloset: () => void;
}

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  similarity: number;
}

type FlowState = 'idle' | 'uploading' | 'comparing' | 'results' | 'error';

export default function Home({ onGoToCloset }: HomeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [flowState, setFlowState] = useState<FlowState>('idle');
  const [uploadedS3Key, setUploadedS3Key] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [comparingProgress, setComparingProgress] = useState({ current: 0, total: 0 });

  const pickImage = async () => {
    // Show options: Camera or Photo Library
    Alert.alert(
      'Choose Image Source',
      'How would you like to add your item?',
      [
        {
          text: 'Take Photo',
          onPress: () => launchCamera(),
        },
        {
          text: 'Choose from Library',
          onPress: () => launchLibrary(),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ],
      { cancelable: true }
    );
  };

  const launchCamera = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    
    if (permissionResult.granted === false) {
      Alert.alert('Permission Required', 'Camera access is needed to take photos');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      handleImageSelected(result.assets[0].uri);
    }
  };

  const launchLibrary = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (permissionResult.granted === false) {
      Alert.alert('Permission Required', 'Camera roll access is needed');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      handleImageSelected(result.assets[0].uri);
    }
  };

  const handleImageSelected = async (imageUri: string) => {
    setSelectedImage(imageUri);
    setErrorMessage(null);
    setSimilarItems([]);
    
    // Step 1: Upload to backend
    setFlowState('uploading');
    try {
      const uploadResponse = await uploadImage(imageUri);
      setUploadedS3Key(uploadResponse.s3_key);
      console.log('✓ Upload successful:', uploadResponse.s3_key);
      
      // Step 2: Compare against closet items
      setFlowState('comparing');
      try {
        const closetResponse = await listUserImages('test_user');
        const closetItems = closetResponse.images || [];
        
        if (closetItems.length === 0) {
          console.log('No items in closet to compare');
          setSimilarItems([]);
          setFlowState('results');
          return;
        }

        setComparingProgress({ current: 0, total: closetItems.length });
        const similar: SimilarItem[] = [];
        
        // Compare against each closet item
        for (let i = 0; i < closetItems.length; i++) {
          const item = closetItems[i];
          setComparingProgress({ current: i + 1, total: closetItems.length });
          
          try {
            // Don't compare with itself
            if (item.s3_key === uploadResponse.s3_key) {
              continue;
            }
            
            const compareResult = await compareImages(uploadResponse.s3_key, item.s3_key);
            console.log(`Comparison ${i + 1}/${closetItems.length}:`, {
              item: item.filename,
              similarity: compareResult.similarity
            });
            
            // Only show items with >70% similarity
            if (compareResult.similarity > 0.7) {
              similar.push({
                filename: item.filename,
                s3_key: item.s3_key,
                url: item.url,
                similarity: compareResult.similarity
              });
            }
          } catch (compareError) {
            console.error(`Failed to compare with ${item.filename}:`, compareError);
            // Continue with next item even if one fails
          }
        }
        
        // Sort by similarity (highest first)
        similar.sort((a, b) => b.similarity - a.similarity);
        setSimilarItems(similar);
        setFlowState('results');
        
      } catch (compareError) {
        console.error('Comparison failed:', compareError);
        setErrorMessage('Could not compare with closet items');
        setFlowState('error');
      }
      
    } catch (error) {
      console.error('Upload failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Upload failed');
      setFlowState('error');
      Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
    }
  };

  const reset = () => {
    setSelectedImage(null);
    setFlowState('idle');
    setUploadedS3Key(null);
    setErrorMessage(null);
    setSimilarItems([]);
    setComparingProgress({ current: 0, total: 0 });
  };

  // Show uploading state
  if (flowState === 'uploading' && selectedImage) {
    return (
      <View style={commonStyles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.uploadingContainer}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImage }} style={commonStyles.image} resizeMode="cover" />
            </View>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.uploadingText}>Uploading...</Text>
            <Text style={styles.uploadingSubtext}>Saving to your closet</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Show comparing state
  if (flowState === 'comparing' && selectedImage) {
    return (
      <View style={commonStyles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.uploadingContainer}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImage }} style={commonStyles.image} resizeMode="cover" />
            </View>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.uploadingText}>Comparing...</Text>
            <Text style={styles.uploadingSubtext}>
              Checking against {comparingProgress.total} items
            </Text>
            {comparingProgress.total > 0 && (
              <View style={styles.progressBar}>
                <View 
                  style={[
                    styles.progressFill, 
                    { width: `${(comparingProgress.current / comparingProgress.total) * 100}%` }
                  ]} 
                />
              </View>
            )}
            <Text style={styles.progressText}>
              {comparingProgress.current} / {comparingProgress.total}
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Show error state
  if (flowState === 'error' && selectedImage) {
    return (
      <View style={commonStyles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.uploadingContainer}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImage }} style={commonStyles.image} resizeMode="cover" />
            </View>
            <Text style={styles.errorIcon}>❌</Text>
            <Text style={styles.uploadingText}>Something went wrong</Text>
            <Text style={styles.uploadingSubtext}>{errorMessage}</Text>
            <View style={{ marginTop: spacing.lg, width: '100%' }}>
              <Button title="TRY AGAIN" onPress={reset} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Show results
  if (flowState === 'results' && selectedImage) {
    return (
      <View style={commonStyles.container}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.resultsContainer}>
            <View style={styles.resultsHeader}>
              <View style={styles.imagePreview}>
                <Image source={{ uri: selectedImage }} style={commonStyles.image} resizeMode="cover" />
              </View>
              <View style={styles.successBadge}>
                <Text style={styles.successText}>✓ Uploaded Successfully</Text>
              </View>
              {uploadedS3Key && (
                <Text style={styles.s3KeyText}>ID: {uploadedS3Key.split('/').pop()}</Text>
              )}
              <Text style={styles.resultTitle}>
                {similarItems.length > 0 ? '⚠️ Similar Items Found!' : '✅ No Matches'}
              </Text>
              <Text style={styles.resultSubtitle}>
                {similarItems.length > 0 
                  ? `Found ${similarItems.length} similar item${similarItems.length > 1 ? 's' : ''} in your closet` 
                  : "You're good to buy this item!"}
              </Text>
            </View>

            {similarItems.length > 0 ? (
              <View style={styles.similarItemsContainer}>
                {similarItems.map((item, index) => (
                  <View key={index} style={styles.similarItemCard}>
                    <View style={styles.similarItemImage}>
                      {item.url ? (
                        <Image 
                          source={{ uri: item.url }} 
                          style={commonStyles.image} 
                          resizeMode="cover"
                          onError={() => console.log('Image failed to load:', item.url)}
                        />
                      ) : (
                        <View style={styles.placeholderImage}>
                          <Text style={styles.placeholderText}>👕</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.similarItemInfo}>
                      <Text style={styles.similarItemScore}>
                        {Math.round(item.similarity * 100)}% Match
                      </Text>
                      <Text style={styles.similarItemFilename}>{item.filename}</Text>
                      <Text style={styles.similarItemS3Key}>ID: {item.s3_key.split('/').pop()}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>✅</Text>
                <Text style={styles.emptyTitle}>No similar items found</Text>
                <Text style={styles.emptySubtitle}>This item is unique to your closet!</Text>
              </View>
            )}

            <Button title="SCAN ANOTHER ITEM" onPress={reset} />
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={commonStyles.container}>
      <SafeAreaView edges={['top']}>
        <View style={styles.mainScreenContainer}>
          <View style={styles.mainScreenContent}>
            <Text style={styles.mainTitle}>Compare Before Buying</Text>
            <Text style={styles.mainSubtitle}>See if you already own something similar</Text>
            
            <View style={styles.buttonContainer}>
              <Button title="SCAN ITEMS" onPress={pickImage} />
            </View>

            <TouchableOpacity
              style={styles.closetLink}
              onPress={onGoToCloset}
              activeOpacity={0.7}
            >
              <Text style={styles.closetLinkText}>Build your closet first →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  uploadingContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    minHeight: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePreview: {
    width: 200,
    height: 200,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  successBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    marginBottom: spacing.md,
  },
  successText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.white,
  },
  uploadingText: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.white,
    marginTop: spacing.md,
  },
  uploadingSubtext: {
    fontSize: 14,
    color: colors.gray,
    marginTop: spacing.sm,
  },
  resultsContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    paddingBottom: 100,
  },
  resultsHeader: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.white,
    marginBottom: spacing.sm,
  },
  resultSubtitle: {
    fontSize: 16,
    color: colors.gray,
    textAlign: 'center',
  },
  similarItemsContainer: {
    marginBottom: spacing.lg,
  },
  similarItemCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  similarItemImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: spacing.md,
  },
  similarItemInfo: {
    flex: 1,
  },
  similarItemFilename: {
    fontSize: 14,
    color: colors.gray,
    marginBottom: 4,
  },
  similarItemScore: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.white,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.gray,
  },
  s3KeyText: {
    fontSize: 12,
    color: colors.grayDark,
    fontFamily: 'monospace',
    marginBottom: spacing.sm,
  },
  similarItemS3Key: {
    fontSize: 11,
    color: colors.grayDark,
    fontFamily: 'monospace',
    marginTop: 4,
  },
  progressBar: {
    width: '80%',
    height: 6,
    backgroundColor: colors.card,
    borderRadius: 3,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
  progressText: {
    fontSize: 14,
    color: colors.gray,
    marginTop: spacing.sm,
  },
  errorIcon: {
    fontSize: 60,
    marginBottom: spacing.md,
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    fontSize: 32,
  },
  mainScreenContainer: {
    minHeight: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  mainScreenContent: {
    width: '100%',
    maxWidth: 400,
  },
  mainTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.white,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  mainSubtitle: {
    fontSize: 16,
    color: colors.gray,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  buttonContainer: {
    marginBottom: spacing.lg,
  },
  closetLink: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  closetLinkText: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: '600',
  },
});
