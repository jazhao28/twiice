import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Alert,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { getCloset, compareImages } from '../services/api';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface HomeProps {
  onGoToCloset: () => void;
  accessToken: string;
}

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  thumbnail_url?: string;
  name?: string;
  score: number;
}

type FlowState = 'idle' | 'preview' | 'comparing' | 'results' | 'error';

export default function Home({ onGoToCloset, accessToken }: HomeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [flowState, setFlowState] = useState<FlowState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);

  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (flowState === 'comparing') {
      progressAnim.setValue(0);
      Animated.timing(progressAnim, {
        toValue: 0.8,
        duration: 4000,
        useNativeDriver: false,
      }).start();
    }
  }, [flowState, progressAnim]);

  const pickFromLibrary = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera roll access is needed');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, quality: 1.0,
    });
    if (!result.canceled && result.assets?.[0]) {
      setSelectedImage(result.assets[0].uri);
      setFlowState('preview');
    }
  };

  const launchCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera access is needed');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 1.0 });
    if (!result.canceled && result.assets?.[0]) {
      setSelectedImage(result.assets[0].uri);
      setFlowState('preview');
    }
  };

  const confirmCompare = async () => {
    if (!selectedImage) return;
    setFlowState('comparing');
    setErrorMessage(null);
    setSimilarItems([]);

    try {
      const [closetResponse, compareResponse] = await Promise.all([
        getCloset(accessToken),
        compareImages(selectedImage, accessToken, 10),
      ]);

      const closetItems = closetResponse.items || [];
      const closetByKey = Object.fromEntries(closetItems.map(item => [item.s3_key, item]));

      const similar: SimilarItem[] = compareResponse.results
        .filter(r => r.score >= 0.7)
        .reduce<SimilarItem[]>((acc, r) => {
          const item = closetByKey[r.id];
          if (!item) return acc;
          acc.push({
            filename: item.filename,
            s3_key: item.s3_key,
            url: item.url,
            thumbnail_url: item.thumbnail_url,
            name: item.name,
            score: r.score,
          });
          return acc;
        }, []);

      similar.sort((a, b) => b.score - a.score);
      setSimilarItems(similar);
      setFlowState('results');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Compare failed');
      setFlowState('error');
    }
  };

  const reset = () => {
    setSelectedImage(null);
    setFlowState('idle');
    setErrorMessage(null);
    setSimilarItems([]);
  };

  // ── Idle ─────────────────────────────────────────────────────────────────
  if (flowState === 'idle') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.idleInner}>
          <Text style={styles.idleTitle}>Scan an image</Text>
          <Text style={styles.idleSubtitle}>Find out if it's already in your closet</Text>

          {/* Placeholder box with viewfinder corners */}
          <View style={styles.idlePlaceholder}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <Ionicons name="camera-outline" size={40} color="#c0c0c0" style={{ marginBottom: 10 }} />
            <Text style={styles.idlePlaceholderText}>No image selected</Text>
          </View>

          {/* Actions row — three-column so circle is truly screen-centered */}
          <View style={styles.idleActions}>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickFromLibrary} activeOpacity={0.85}>
              <Ionicons name="image-outline" size={18} color="#374151" style={{ marginBottom: 4 }} />
              <Text style={styles.uploadBtnText}>Upload{'\n'}an image</Text>
            </TouchableOpacity>
            <View style={styles.cameraCenterWrap}>
              <TouchableOpacity style={styles.cameraCircle} onPress={launchCamera} activeOpacity={0.85}>
                <Ionicons name="camera-outline" size={34} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.uploadBtnSpacer} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ── Preview ───────────────────────────────────────────────────────────────
  if (flowState === 'preview' && selectedImage) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.previewInner}>
          <Text style={styles.previewTitle}>Preview</Text>

          <View style={styles.previewImageWrap}>
            <Image source={{ uri: selectedImage }} style={styles.previewImage} resizeMode="contain" />
          </View>

          <View style={styles.previewActions}>
            <TouchableOpacity style={styles.cancelCircle} onPress={reset} activeOpacity={0.8}>
              <Ionicons name="close" size={26} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmCircle} onPress={confirmCompare} activeOpacity={0.8}>
              <Ionicons name="checkmark" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ── Analyzing ─────────────────────────────────────────────────────────────
  if (flowState === 'comparing' && selectedImage) {
    const progressWidth = progressAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0%', '100%'],
    });
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.analyzingContainer}>
          <View style={styles.analyzingImageWrap}>
            <Image source={{ uri: selectedImage }} style={styles.analyzingImage} resizeMode="cover" />
            <View style={styles.analyzingOverlay} />
          </View>
          <View style={styles.analyzingContent}>
            <View style={styles.analyzingSpinner}>
              <Ionicons name="scan" size={28} color="#10b981" />
            </View>
            <Text style={styles.analyzingText}>Analyzing your item...</Text>
            <Text style={styles.analyzingSubtext}>Searching your closet for matches</Text>
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ── Results ───────────────────────────────────────────────────────────────
  if ((flowState === 'results' || flowState === 'error') && selectedImage) {
    const topItem = similarItems[0];
    const matchPct = topItem ? Math.round(topItem.score * 100) : 0;
    const hasMatch = similarItems.length > 0 && flowState !== 'error';

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Image card — fixed height, NOT full screen */}
        <View style={styles.resultImageCard}>
          <Image source={{ uri: selectedImage }} style={styles.resultImage} resizeMode="cover" />
          <View style={styles.resultImageNav}>
            <TouchableOpacity style={styles.navCircle} onPress={reset} activeOpacity={0.8}>
              <Ionicons name="chevron-back" size={20} color="#374151" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.navCircle} onPress={() => setFlowState('preview')} activeOpacity={0.8}>
              <Ionicons name="refresh" size={18} color="#374151" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Results panel — fixed, not scrollable */}
        <View style={styles.resultPanel}>
          {flowState === 'error' ? (
            <View style={styles.resultSection}>
              <Ionicons name="alert-circle" size={36} color="#ef4444" style={styles.resultIcon} />
              <Text style={styles.resultHeading}>Something went wrong</Text>
              <Text style={styles.resultBody}>{errorMessage || 'Please try again.'}</Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={reset} activeOpacity={0.85}>
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : hasMatch ? (
            <View style={styles.resultSection}>
              <Ionicons name="alert-circle" size={36} color="#f59e0b" style={styles.resultIcon} />
              <Text style={styles.resultHeading}>{matchPct}% match</Text>
              <Text style={styles.resultBody}>
                You already own something similar. Check your closet before buying.
              </Text>

              {/* Top match card */}
              <View style={styles.matchCard}>
                <View style={styles.matchThumb}>
                  {topItem?.thumbnail_url || topItem?.url ? (
                    <Image
                      source={{ uri: topItem.thumbnail_url || topItem.url }}
                      style={styles.matchThumbImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.matchThumbImage, { backgroundColor: '#e5e7eb' }]} />
                  )}
                </View>
                <View style={styles.matchInfo}>
                  <Text style={styles.matchLabel}>Top Match</Text>
                  <Text style={styles.matchName} numberOfLines={2}>
                    {topItem?.name || topItem?.filename || 'Closet item'}
                  </Text>
                  <View style={styles.matchBadge}>
                    <Text style={styles.matchBadgeText}>{matchPct}% similar</Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={reset} activeOpacity={0.85}>
                <Text style={styles.primaryBtnText}>Scan Another Item</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onGoToCloset} activeOpacity={0.8}>
                <Text style={styles.secondaryBtnText}>View in Closet</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.resultSection}>
              <Ionicons name="checkmark-circle" size={36} color="#10b981" style={styles.resultIcon} />
              <Text style={styles.resultHeading}>You're all clear!</Text>
              <Text style={styles.resultBody}>
                Nothing similar in your closet. You're good to go.
              </Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={reset} activeOpacity={0.85}>
                <Text style={styles.primaryBtnText}>Scan Another Item</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onGoToCloset} activeOpacity={0.8}>
                <Text style={styles.secondaryBtnText}>Go to My Closet</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return null;
}

const IMAGE_CARD_HEIGHT = SCREEN_HEIGHT * 0.42;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },

  // ── Idle ──────────────────────────────────────────────────────────────────
  idleInner: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 118,
  },
  idleTitle: {
    fontSize: 28,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 4,
  },
  idleSubtitle: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Regular',
    color: '#9ca3af',
    marginBottom: 20,
  },
  idlePlaceholder: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: '#10b981',
  },
  cornerTL: { top: 16, left: 16, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 4 },
  cornerTR: { top: 16, right: 16, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 4 },
  cornerBL: { bottom: 16, left: 16, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 16, right: 16, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 4 },
  idlePlaceholderText: {
    fontSize: 13,
    fontFamily: 'Ubuntu-Regular',
    color: '#c0c0c0',
  },
  idleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  uploadBtn: {
    width: 100,
    height: 86,
    backgroundColor: '#f3f4f6',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderBottomWidth: 4,
    borderBottomColor: '#d1d5db',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  uploadBtnText: {
    fontSize: 12,
    fontFamily: 'Ubuntu-Medium',
    color: '#374151',
    textAlign: 'center',
    lineHeight: 18,
  },
  cameraCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBtnSpacer: {
    width: 100,
  },
  cameraCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#10b981',
    borderBottomWidth: 5,
    borderBottomColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Preview ────────────────────────────────────────────────────────────────
  previewInner: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 122,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 28,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 16,
    alignSelf: 'center',
  },
  previewImageWrap: {
    flex: 1,
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 24,
    backgroundColor: '#111827',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 40,
  },
  cancelCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Analyzing ──────────────────────────────────────────────────────────────
  analyzingContainer: {
    flex: 1,
  },
  analyzingImageWrap: {
    height: IMAGE_CARD_HEIGHT,
    position: 'relative',
  },
  analyzingImage: {
    width: '100%',
    height: '100%',
  },
  analyzingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  analyzingContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 100,
    gap: 12,
  },
  analyzingSpinner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  analyzingText: {
    fontSize: 20,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
  },
  analyzingSubtext: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    marginBottom: 8,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10b981',
    borderRadius: 3,
  },

  // ── Results ────────────────────────────────────────────────────────────────
  resultImageCard: {
    height: IMAGE_CARD_HEIGHT,
    position: 'relative',
    overflow: 'hidden',
  },
  resultImage: {
    width: '100%',
    height: '100%',
  },
  resultImageNav: {
    position: 'absolute',
    top: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  navCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultPanel: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  resultSection: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultIcon: {
    marginBottom: 10,
  },
  resultHeading: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 6,
  },
  resultBody: {
    fontSize: 14,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
    maxWidth: 270,
  },

  // Match card
  matchCard: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: '#f9fafb',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 14,
    marginBottom: 20,
    gap: 14,
  },
  matchThumb: {
    width: 72,
    height: 88,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
  },
  matchThumbImage: {
    width: '100%',
    height: '100%',
  },
  matchInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  matchLabel: {
    fontSize: 11,
    fontFamily: 'Ubuntu-Medium',
    color: '#9ca3af',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  matchName: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    lineHeight: 22,
  },
  matchBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#fef3c7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  matchBadgeText: {
    fontSize: 12,
    fontFamily: 'Ubuntu-Bold',
    color: '#d97706',
  },

  // Shared buttons — Duolingo-style: solid bottom border as depth, no glow
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10b981',
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 12,
    borderBottomWidth: 4,
    borderBottomColor: '#059669',
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    color: '#ffffff',
  },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: '#d1d5db',
    borderBottomColor: '#9ca3af',
  },
  secondaryBtnText: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Bold',
    color: '#374151',
  },
});
