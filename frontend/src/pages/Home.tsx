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
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { getCloset, compareImages } from '../services/api';
import { colors, fonts } from '../theme';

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
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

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

  const takePicture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1.0 });
      if (photo?.uri) {
        setSelectedImage(photo.uri);
        setFlowState('preview');
      }
    } catch {
      Alert.alert('Error', 'Failed to take picture. Please try again.');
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

  // ── Idle / Camera ────────────────────────────────────────────────────────
  if (flowState === 'idle') {
    // Permission not yet determined — request it
    if (!cameraPermission) {
      return <View style={styles.container} />;
    }

    // Permission denied — show fallback
    if (!cameraPermission.granted) {
      return (
        <SafeAreaView style={styles.container} edges={['top']}>
          <View style={styles.permissionInner}>
            <Ionicons name="camera-outline" size={56} color={colors.darkGrey} style={{ marginBottom: 16 }} />
            <Text style={styles.permissionTitle}>Camera Access Needed</Text>
            <Text style={styles.permissionSub}>
              Allow camera access to scan items from your closet.
            </Text>
            <TouchableOpacity
              style={styles.permissionBtn}
              onPress={requestCameraPermission}
              activeOpacity={0.85}
            >
              <Text style={styles.permissionBtnText}>Grant Access</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.permissionBtn, styles.permissionBtnSecondary]}
              onPress={pickFromLibrary}
              activeOpacity={0.85}
            >
              <Text style={styles.permissionBtnTextSecondary}>Upload from Library</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    // Camera ready — full-screen live preview
    return (
      <View style={styles.cameraContainer}>
        <CameraView ref={cameraRef} style={styles.camera} facing="back">
          {/* Viewfinder corners */}
          <View style={styles.viewfinderWrap}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>

          {/* Bottom controls */}
          <SafeAreaView edges={['bottom']} style={styles.cameraControls}>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickFromLibrary} activeOpacity={0.85}>
              <Ionicons name="image-outline" size={22} color={colors.textOnPrimary} />
              <Text style={styles.uploadBtnText}>Library</Text>
            </TouchableOpacity>

            {/* Shutter button */}
            <TouchableOpacity style={styles.shutterOuter} onPress={takePicture} activeOpacity={0.85}>
              <View style={styles.shutterInner} />
            </TouchableOpacity>

            <View style={styles.uploadBtnSpacer} />
          </SafeAreaView>
        </CameraView>
      </View>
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
              <Ionicons name="close" size={26} color={colors.textOnPrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmCircle} onPress={confirmCompare} activeOpacity={0.8}>
              <Ionicons name="checkmark" size={28} color={colors.textOnPrimary} />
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
              <Ionicons name="scan" size={28} color={colors.primary} />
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
              <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.navCircle} onPress={() => setFlowState('preview')} activeOpacity={0.8}>
              <Ionicons name="refresh" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Results panel — fixed, not scrollable */}
        <View style={styles.resultPanel}>
          {flowState === 'error' ? (
            <View style={styles.resultSection}>
              <Ionicons name="alert-circle" size={36} color={colors.error} style={styles.resultIcon} />
              <Text style={styles.resultHeading}>Something went wrong</Text>
              <Text style={styles.resultBody}>{errorMessage || 'Please try again.'}</Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={reset} activeOpacity={0.85}>
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : hasMatch ? (
            <View style={styles.resultSection}>
              <Ionicons name="alert-circle" size={36} color={colors.accent1} style={styles.resultIcon} />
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
                    <View style={[styles.matchThumbImage, { backgroundColor: colors.lightGrey }]} />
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
              <Ionicons name="checkmark-circle" size={36} color={colors.confirmation} style={styles.resultIcon} />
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
    backgroundColor: colors.background,
  },

  // ── Camera / Idle ─────────────────────────────────────────────────────────
  cameraContainer: {
    flex: 1,
  },
  camera: {
    flex: 1,
    justifyContent: 'space-between',
  },
  viewfinderWrap: {
    flex: 1,
    margin: 48,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: colors.textOnPrimary,
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 4 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 4 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 4 },
  cameraControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 36,
    paddingBottom: 110,
    paddingTop: 16,
  },
  uploadBtn: {
    width: 64,
    alignItems: 'center',
    gap: 4,
  },
  uploadBtnText: {
    fontSize: 12,
    fontFamily: fonts.medium,
    color: colors.textOnPrimary,
  },
  shutterOuter: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 6,
    borderColor: colors.textOnPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.background,
  },
  uploadBtnSpacer: {
    width: 64,
  },

  // ── Permission denied fallback ─────────────────────────────────────────────
  permissionInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 120,
    gap: 8,
  },
  permissionTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  permissionSub: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  permissionBtn: {
    width: '100%',
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 4,
    borderBottomColor: colors.primaryDark,
    marginBottom: 4,
  },
  permissionBtnSecondary: {
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.cardBorder,
    borderBottomColor: colors.darkGrey,
  },
  permissionBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.textOnPrimary,
  },
  permissionBtnTextSecondary: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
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
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    marginBottom: 16,
    alignSelf: 'center',
  },
  previewImageWrap: {
    flex: 1,
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 24,
    backgroundColor: colors.textPrimary,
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
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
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
    backgroundColor: colors.accent2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  analyzingText: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
  analyzingSubtext: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
    marginBottom: 8,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: colors.lightGrey,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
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
    backgroundColor: colors.background,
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
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  resultBody: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.darkGrey,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
    maxWidth: 270,
  },

  // Match card
  matchCard: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: colors.backgroundMuted,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    marginBottom: 20,
    gap: 14,
  },
  matchThumb: {
    width: 72,
    height: 88,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.lightGrey,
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
    fontFamily: fonts.medium,
    color: colors.darkGrey,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  matchName: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  matchBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent2,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  matchBadgeText: {
    fontSize: 12,
    fontFamily: fonts.bold,
    color: colors.primary,
  },

  // Shared buttons — Duolingo-style: solid bottom border as depth, no glow
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 12,
    borderBottomWidth: 4,
    borderBottomColor: colors.primaryDark,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.textOnPrimary,
  },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderRadius: 14,
    paddingVertical: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: colors.cardBorder,
    borderBottomColor: colors.darkGrey,
  },
  secondaryBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
});
