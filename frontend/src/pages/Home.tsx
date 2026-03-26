import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, Alert, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Button from '../components/Button';
import { getCloset, compareImages } from '../services/api';

interface HomeProps {
  onGoToCloset: () => void;
  accessToken: string;
}

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  score: number;
}

type FlowState = 'idle' | 'comparing' | 'results' | 'error';

export default function Home({ onGoToCloset, accessToken }: HomeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [flowState, setFlowState] = useState<FlowState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);

  const pickImage = async () => {
    Alert.alert(
      'Choose Image Source',
      'How would you like to add your item?',
      [
        { text: 'Take Photo', onPress: launchCamera },
        { text: 'Choose from Library', onPress: launchLibrary },
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const launchCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Required', 'Camera access is needed to take photos');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true, aspect: [1, 1], quality: 1.0,
    });
    if (!result.canceled && result.assets?.[0]) {
      handleImageSelected(result.assets[0].uri);
    }
  };

  const launchLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Required', 'Camera roll access is needed');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1.0,
    });
    if (!result.canceled && result.assets?.[0]) {
      handleImageSelected(result.assets[0].uri);
    }
  };

  const handleImageSelected = async (imageUri: string) => {
    setSelectedImage(imageUri);
    setErrorMessage(null);
    setSimilarItems([]);
    setFlowState('comparing');

    try {
      // Fetch closet metadata (for URLs / filenames) and run ANN compare in parallel
      const [closetResponse, compareResponse] = await Promise.all([
        getCloset(accessToken),
        compareImages(imageUri, accessToken, 10),
      ]);

      const closetItems = closetResponse.items || [];
      const closetByKey = Object.fromEntries(closetItems.map(item => [item.s3_key, item]));

      const similar: SimilarItem[] = compareResponse.results
        .filter(r => r.score >= 0.7)
        .map(r => {
          const item = closetByKey[r.id];
          if (!item) return null;
          return { filename: item.filename, s3_key: item.s3_key, url: item.url, score: r.score };
        })
        .filter((x): x is SimilarItem => x !== null);

      similar.sort((a, b) => b.score - a.score);
      setSimilarItems(similar);
      setFlowState('results');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Compare failed');
      setFlowState('error');
      Alert.alert('Compare Failed', error instanceof Error ? error.message : 'Please try again');
    }
  };

  const reset = () => {
    setSelectedImage(null);
    setFlowState('idle');
    setErrorMessage(null);
    setSimilarItems([]);
  };

  const getSimilarityLabel = (score: number): { label: string; color: string } => {
    if (score >= 0.95) return { label: 'Nearly Identical', color: '#ef4444' };
    if (score >= 0.90) return { label: 'Very Similar',     color: '#f97316' };
    if (score >= 0.85) return { label: 'Similar',          color: '#f59e0b' };
    if (score >= 0.75) return { label: 'Somewhat Similar', color: '#eab308' };
    return                     { label: 'Slightly Similar', color: '#84cc16' };
  };

  if (flowState === 'comparing' && selectedImage) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.uploadingContainer}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImage }} style={styles.image} resizeMode="cover" />
            </View>
            <ActivityIndicator size="large" color="#10b981" />
            <Text style={styles.uploadingText}>Comparing</Text>
            <Text style={styles.uploadingSubtext}>Searching your closet…</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (flowState === 'error' && selectedImage) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']}>
          <View style={styles.uploadingContainer}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImage }} style={styles.image} resizeMode="cover" />
            </View>
            <Text style={styles.errorText}>Something went wrong</Text>
            <Text style={styles.uploadingSubtext}>{errorMessage}</Text>
            <View style={styles.buttonWrapper}>
              <Button title="TRY AGAIN" onPress={reset} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (flowState === 'results' && selectedImage) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top']} style={styles.flex}>
          <ScrollView contentContainerStyle={styles.resultsContainer}>
            <View style={styles.resultsHeader}>
              <View style={styles.imagePreview}>
                <Image source={{ uri: selectedImage }} style={styles.image} resizeMode="cover" />
              </View>
              <Text style={styles.resultTitle}>
                {similarItems.length > 0 ? 'Similar Items Found' : 'No Matches'}
              </Text>
              <Text style={styles.resultSubtitle}>
                {similarItems.length > 0
                  ? `${similarItems.length} item${similarItems.length > 1 ? 's' : ''} in your closet`
                  : "You're good to buy this item"}
              </Text>
            </View>

            {similarItems.length > 0 ? (
              <View style={styles.similarItemsContainer}>
                <Text style={styles.sectionTitle}>Best Matches</Text>
                {similarItems.map((item, index) => {
                  const { label, color } = getSimilarityLabel(item.score);
                  return (
                    <View key={index} style={styles.similarItemCard}>
                      <View style={styles.similarItemImage}>
                        {item.url ? (
                          <Image source={{ uri: item.url }} style={styles.image} resizeMode="cover" />
                        ) : (
                          <View style={styles.placeholderImage}>
                            <Text style={styles.placeholderText}>Image</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.similarItemInfo}>
                        <Text style={[styles.similarityLabel, { color }]}>{label}</Text>
                        <Text style={styles.similarityPercentage}>
                          {Math.round(item.score * 100)}% match
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No similar items found</Text>
                <Text style={styles.emptySubtitle}>This item is unique to your closet</Text>
              </View>
            )}

            <Button title="SCAN ANOTHER ITEM" onPress={reset} />
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']}>
        <View style={styles.mainScreenContainer}>
          <View style={styles.mainScreenContent}>
            <Text style={styles.mainTitle}>Compare Before Buying</Text>
            <Text style={styles.mainSubtitle}>See if you already own something similar</Text>
            <View style={styles.buttonContainer}>
              <Button title="SCAN ITEMS" onPress={pickImage} />
            </View>
            <TouchableOpacity style={styles.closetLink} onPress={onGoToCloset} activeOpacity={0.7}>
              <Text style={styles.closetLinkText}>Build your closet first →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  flex: { flex: 1 },
  uploadingContainer: {
    paddingHorizontal: 24, paddingVertical: 32,
    minHeight: '100%', justifyContent: 'center', alignItems: 'center',
  },
  imagePreview: {
    width: 220, height: 220, borderRadius: 24, overflow: 'hidden',
    marginBottom: 28, borderWidth: 2, borderColor: '#e5e7eb',
  },
  image: { width: '100%', height: '100%' },
  uploadingText: {
    fontSize: 24, fontFamily: 'Ubuntu-Bold', color: '#111827', marginTop: 20,
  },
  uploadingSubtext: {
    fontSize: 16, fontFamily: 'Ubuntu-Medium', color: '#6b7280', marginTop: 10,
  },
  resultsContainer: { paddingHorizontal: 24, paddingVertical: 32, paddingBottom: 120 },
  resultsHeader: { alignItems: 'center', marginBottom: 32 },
  resultTitle: {
    fontSize: 32, fontFamily: 'Ubuntu-Bold', color: '#111827',
    marginBottom: 12, marginTop: 20, letterSpacing: -0.5,
  },
  resultSubtitle: {
    fontSize: 16, fontFamily: 'Ubuntu-Regular', color: '#6b7280',
    textAlign: 'center', marginBottom: 8, lineHeight: 24,
  },
  similarItemsContainer: { marginBottom: 28 },
  sectionTitle: { fontSize: 20, fontFamily: 'Ubuntu-Bold', color: '#111827', marginBottom: 20 },
  similarItemCard: {
    backgroundColor: '#f9fafb', borderRadius: 18, padding: 18, marginBottom: 14,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#e5e7eb',
  },
  similarItemImage: {
    width: 100, height: 100, borderRadius: 14, overflow: 'hidden',
    marginRight: 18, borderWidth: 1, borderColor: '#e5e7eb',
  },
  similarItemInfo: { flex: 1 },
  similarityLabel: { fontSize: 19, fontFamily: 'Ubuntu-Bold', marginBottom: 6 },
  similarityPercentage: { fontSize: 15, fontFamily: 'Ubuntu-Medium', color: '#6b7280' },
  emptyCard: {
    backgroundColor: '#f0fdf4', borderRadius: 24, padding: 40,
    alignItems: 'center', marginBottom: 20, borderWidth: 2, borderColor: '#10b981',
  },
  emptyTitle: { fontSize: 22, fontFamily: 'Ubuntu-Bold', color: '#10b981', marginBottom: 12 },
  emptySubtitle: {
    fontSize: 16, fontFamily: 'Ubuntu-Regular', color: '#6b7280',
    textAlign: 'center', lineHeight: 24,
  },
  errorText: {
    fontSize: 24, fontFamily: 'Ubuntu-Bold', color: '#ef4444', marginTop: 20, marginBottom: 10,
  },
  placeholderImage: {
    width: '100%', height: '100%', backgroundColor: '#f3f4f6',
    alignItems: 'center', justifyContent: 'center',
  },
  placeholderText: { fontSize: 15, fontFamily: 'Ubuntu-Medium', color: '#9ca3af' },
  mainScreenContainer: {
    minHeight: '100%', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 28, paddingBottom: 20,
  },
  mainScreenContent: { width: '100%', maxWidth: 420 },
  mainTitle: {
    fontSize: 40, fontFamily: 'Ubuntu-Bold', color: '#111827',
    textAlign: 'center', marginBottom: 12, letterSpacing: -1,
  },
  mainSubtitle: {
    fontSize: 17, fontFamily: 'Ubuntu-Regular', color: '#6b7280',
    textAlign: 'center', marginBottom: 40, lineHeight: 26,
  },
  buttonContainer: { marginBottom: 28 },
  buttonWrapper: { marginTop: 28, width: '100%' },
  closetLink: { alignItems: 'center', paddingVertical: 18 },
  closetLinkText: { fontSize: 16, fontFamily: 'Ubuntu-Bold', color: '#10b981' },
});
