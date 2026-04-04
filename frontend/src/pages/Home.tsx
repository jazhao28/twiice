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
  ScrollView,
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

    // Camera ready — designed layout
    return (
      <SafeAreaView style={styles.cameraPage} edges={['top']}>
        {/* Title */}
        <Text style={styles.scanTitle}>Scan an image</Text>

        {/* Viewfinder */}
        <View style={styles.viewfinderContainer}>
          <CameraView ref={cameraRef} style={styles.viewfinderCamera} facing="back" />
          <View style={[styles.scannerCorner, styles.topLeft]} />
          <View style={[styles.scannerCorner, styles.topRight]} />
          <View style={[styles.scannerCorner, styles.bottomLeft]} />
          <View style={[styles.scannerCorner, styles.bottomRight]} />
        </View>

        {/* Bottom controls: library | shutter | spacer */}
        <View style={styles.cameraControls}>
          {/* Library icon — 68 × 68 */}
          <TouchableOpacity style={styles.libraryBtn} onPress={pickFromLibrary} activeOpacity={0.8}>
            <Image 
              source={require('../../assets/icons/add_image_icon.png')} 
              style={{ width: '100%', height: '100%' }} 
              resizeMode="contain" 
            />
          </TouchableOpacity>

          {/* Shutter — 93 × 93 */}
          <TouchableOpacity onPress={takePicture} activeOpacity={0.85}>
            <Image 
              source={require('../../assets/icons/shutter.png')} 
              style={{ width: 93, height: 93 }} 
              resizeMode="contain" 
            />
          </TouchableOpacity>

          {/* Spacer to balance the row */}
          <View style={styles.controlSpacer} />
        </View>
      </SafeAreaView>
    );
  }

  // ── Preview ───────────────────────────────────────────────────────────────
  if (flowState === 'preview' && selectedImage) {
    return (
      <SafeAreaView style={styles.cameraPage} edges={['top']}>
        <Text style={styles.scanTitle}>Preview</Text>

        <View style={styles.viewfinderContainer}>
          <Image source={{ uri: selectedImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.4)' }]} />
          <Image source={{ uri: selectedImage }} style={styles.previewImage} resizeMode="contain" />
        </View>

        <View style={styles.previewControls}>
          <TouchableOpacity style={styles.cancelCircle} onPress={reset} activeOpacity={0.8}>
            <Ionicons name="close" size={48} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirmCircle} onPress={confirmCompare} activeOpacity={0.8}>
            <Ionicons name="checkmark" size={48} color={colors.textOnPrimary} />
          </TouchableOpacity>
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
            <Image source={{ uri: selectedImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.4)' }]} />
            <Image source={{ uri: selectedImage }} style={styles.analyzingImage} resizeMode="contain" />
          </View>
          <Text style={styles.analyzingText}>Analyzing...</Text>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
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
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF' }} edges={['top']}>
        <View style={styles.resultsOverlayHeader}>
          <TouchableOpacity onPress={reset} style={styles.resultsBackCircle} activeOpacity={0.8}>
            <Ionicons name="arrow-back-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
          <Text style={styles.resultsOverlayTitle}>Your Matches</Text>
          <TouchableOpacity onPress={() => setFlowState('preview')} activeOpacity={0.8}>
            <Ionicons name="sync-outline" size={32} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 160, paddingTop: 10 }} showsVerticalScrollIndicator={false}>
          <View style={styles.resultsLayout}>
            <View style={styles.yourMatchesBox}>
              <Image source={{ uri: selectedImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
              <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.4)' }]} />
              <Image source={{ uri: selectedImage }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />
            </View>

            <View style={styles.matchedItemBox}>
              <View style={styles.matchedItemThumbContainer}>
                {hasMatch && topItem ? (
                  <Image source={{ uri: topItem.thumbnail_url || topItem.url }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />
                ) : null}
              </View>
              <Text style={styles.matchedItemName}>
                {hasMatch ? (topItem.name || topItem.filename || 'Item Name') : 'No Matches Found'}
              </Text>
              <Text style={styles.matchedItemScore}>
                {hasMatch ? `${matchPct}% match` : '0% match'}
              </Text>
            </View>
          </View>
        </ScrollView>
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
  cameraPage: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 110,
  },
  scanTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: colors.primary,
    alignSelf: 'center',
    marginBottom: 36,
  },
  viewfinderContainer: {
    width: SCREEN_WIDTH - 24,
    height: 530,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    borderRadius: 36,
    overflow: 'hidden',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
    backgroundColor: '#FAFAFA',
  },
  viewfinderCamera: {
    flex: 1,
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
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH,
    paddingHorizontal: 54, // Slight inset to align buttons below outer edges
  },
  cancelCircle: {
    width: 93,
    height: 93,
    borderRadius: 46.5,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  confirmCircle: {
    width: 93,
    height: 93,
    borderRadius: 46.5,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },

  // ── Analyzing ──────────────────────────────────────────────────────────────
  analyzingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 110,
    gap: 20,
  },
  analyzingImageWrap: {
    width: 276,
    height: 350,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
    backgroundColor: '#FAFAFA',
    borderRadius: 36,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 10,
  },
  analyzingImage: {
    width: '100%',
    height: '100%',
  },
  analyzingText: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  progressTrack: {
    width: 320,
    height: 18,
    backgroundColor: '#F5F6F8',
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 9,
  },

  // ── Results ────────────────────────────────────────────────────────────────
  resultsOverlayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.03)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 3,
  },
  resultsBackCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
  },
  resultsOverlayTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  resultsLayout: {
    flex: 1,
    alignItems: 'center',
  },
  yourMatchesBox: {
    width: Math.min(SCREEN_WIDTH * 0.9, 354),
    height: Math.min(SCREEN_HEIGHT * 0.52, 528.8),
    backgroundColor: '#FAFAFA',
    borderRadius: 36,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
  matchedItemBox: {
    width: Math.min(SCREEN_WIDTH * 0.85, 316),
    height: Math.min(SCREEN_HEIGHT * 0.38, 357.5),
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(43, 82, 237, 0.15)',
    borderRadius: 48,
    alignItems: 'center',
    marginTop: -Math.min(SCREEN_HEIGHT * 0.16, 160),
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.1,
    shadowRadius: 32,
    elevation: 12,
  },
  matchedItemThumbContainer: {
    width: '55%',
    height: '55%',
    marginTop: '6%',
    backgroundColor: '#F5F6F8',
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: '6%',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  matchedItemName: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: colors.primary,
    marginBottom: 6,
    textAlign: 'center',
  },
  matchedItemScore: {
    fontSize: 18,
    fontFamily: fonts.regular,
    color: colors.primary,
    opacity: 0.8,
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
