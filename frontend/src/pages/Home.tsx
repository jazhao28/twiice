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
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { getCloset, compareImages, uploadImage, ClosetItem } from '../services/api';
import ItemDetailModal from '../components/ItemDetailModal';
import { fonts, layout, NAV_BAR_RESERVATION, NAV_BAR_COLUMN_TAIL } from '../theme';
import { useTheme } from '../context/ThemeContext';
import ErrorToast from '../components/ErrorToast';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
// Scale the scanned image box so it never overflows on small devices.
// 478.8 was designed for iPhone 15 Pro (~852pt). Clamp to 56% of screen height.
const YOUR_MATCHES_BOX_HEIGHT = Math.min(478.8, Math.round(SCREEN_HEIGHT * 0.56));
// Keep the match card overlap proportional to the box height (designed at 44%).
const MATCH_CARD_OVERLAP = Math.round(YOUR_MATCHES_BOX_HEIGHT * 0.44);
const MATCH_CAROUSEL_WIDTH = 268;
/** Match card total height (design spec — do not grow) */
const MATCH_CARD_HEIGHT = 357.5;
const MATCH_CARD_PADDING_TOP = layout.sectionGap;
const MATCH_CARD_PADDING_BOTTOM = layout.marginBottom + 4;
/** Space reserved under carousel for pagination dots */
const MATCH_DOTS_AREA = 28;
const MATCH_SLIDE_HEIGHT_SINGLE =
  MATCH_CARD_HEIGHT - MATCH_CARD_PADDING_TOP - MATCH_CARD_PADDING_BOTTOM;
const MATCH_SLIDE_HEIGHT_CAROUSEL = MATCH_SLIDE_HEIGHT_SINGLE - MATCH_DOTS_AREA;

interface HomeProps {
  onGoToCloset: () => void;
  accessToken: string;
  onAddedToCloset?: () => void;
}

interface SimilarItem {
  s3_key: string;
  url: string;
  thumbnail_url?: string;
  name?: string;
  score: number;
  image_id?: string;
}

type FlowState = 'idle' | 'preview' | 'comparing' | 'results' | 'error';

export default function Home({ onGoToCloset, accessToken, onAddedToCloset }: HomeProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [flowState, setFlowState] = useState<FlowState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);
  const [matchIndex, setMatchIndex] = useState(0);
  const [closetItems, setClosetItems] = useState<ClosetItem[]>([]);
  const [selectedMatchItem, setSelectedMatchItem] = useState<ClosetItem | null>(null);
  const [savingToCloset, setSavingToCloset] = useState(false);
  const [savedToCloset, setSavedToCloset] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [permissionStep, setPermissionStep] = useState(0);
  const [hasOpenedCamera, setHasOpenedCamera] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (flowState === 'comparing') {
      progressAnim.setValue(0);
      Animated.timing(progressAnim, {
        toValue: 0.85,
        duration: 4000,
        useNativeDriver: false,
      }).start();
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 0.45, duration: 600, useNativeDriver: false }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: false }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
      if (flowState === 'results' || flowState === 'error') {
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: false,
        }).start();
      }
    }
  }, [flowState, progressAnim, pulseAnim]);

  useEffect(() => {
    setMatchIndex(0);
  }, [flowState, similarItems.length]);

  // Native camera permission is requested on-demand when the user clicks 'Open Camera'
  // at the end of the onboarding slides, complying fully with Guideline 5.1.1(iv).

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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFlowState('comparing');
    setErrorMessage(null);
    setSimilarItems([]);
    setSavedToCloset(false);
    setSavingToCloset(false);

    // Guest mode: no closet to compare against — show empty results after animation
    if (!accessToken) {
      setTimeout(() => {
        setClosetItems([]);
        setSimilarItems([]);
        setFlowState('results');
      }, 2000);
      return;
    }

    try {
      const [closetResponse, compareResponse] = await Promise.all([
        getCloset(accessToken),
        compareImages(selectedImage, accessToken, 10),
      ]);

      const fetchedClosetItems = closetResponse.items || [];
      setClosetItems(fetchedClosetItems);
      const closetByKey = Object.fromEntries(fetchedClosetItems.map(item => [item.image_id, item]));

      const similar: SimilarItem[] = compareResponse.results
        .filter(r => r.score >= 0.7)
        .reduce<SimilarItem[]>((acc, r) => {
          const item = closetByKey[r.id];
          if (!item) return acc;
          acc.push({
            s3_key: item.s3_key,
            url: item.url,
            thumbnail_url: item.thumbnail_url,
            name: item.name,
            score: r.score,
            image_id: item.image_id,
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedImage(null);
    setFlowState('idle');
    setErrorMessage(null);
    setSimilarItems([]);
    setSavedToCloset(false);
    setSavingToCloset(false);
  };

  const handleAddToCloset = async () => {
    if (!selectedImage || savingToCloset || savedToCloset) return;
    if (!accessToken) {
      Alert.alert('Sign In Required', 'Create a free account to save items to your closet.');
      return;
    }
    setSavingToCloset(true);
    try {
      const res = await uploadImage(selectedImage, accessToken, true, 'Clothing');
      setSavedToCloset(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onAddedToCloset?.();
      if (res.indexed === false) {
        setSuccessMessage("Saved! Similarity search may take a moment.");
      } else {
        setSuccessMessage('Added to closet!');
      }
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Failed to add to closet.');
    } finally {
      setSavingToCloset(false);
    }
  };

  const handleMatchPress = (match: SimilarItem) => {
    const found = closetItems.find(c => c.image_id === match.image_id);
    if (found) setSelectedMatchItem(found);
  };

  // ── Idle / Camera ────────────────────────────────────────────────────────
  if (flowState === 'idle') {
    // Permission status not yet loaded
    if (!cameraPermission) {
      return <View style={styles.container} />;
    }

    // 💡 SIMULATOR TESTING TIP: Set 'forceShowOnboarding' to true below to force-render
    // and click through the App Store-compliant onboarding slides directly in the iOS Simulator!
    const forceShowOnboarding = false;

    // Camera permission not yet granted (and check hasOpenedCamera so simulator testing can transition)
    if ((!cameraPermission.granted || forceShowOnboarding) && !hasOpenedCamera) {
      if (cameraPermission.canAskAgain) {
        // Polite, non-pressuring multi-step explanation flow with easy library fallback
        return (
          <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.permissionInner}>
              {/* Slide Content Box */}
              <View style={styles.permissionSlideContent}>
                {permissionStep === 0 && (
                  <>
                    <Ionicons name="camera-outline" size={64} color={theme.primary} style={{ marginBottom: 16 }} />
                    <Text style={styles.permissionTitle}>Scan Your Clothes</Text>
                    <Text style={styles.permissionSub}>
                      ClosetLens scans clothing items in real-time to discover perfect combinations and outfits from your digital closet.
                    </Text>
                  </>
                )}

                {permissionStep === 1 && (
                  <>
                    <Ionicons name="shield-checkmark-outline" size={64} color={theme.primary} style={{ marginBottom: 16 }} />
                    <Text style={styles.permissionTitle}>Secure & Private</Text>
                    <Text style={styles.permissionSub}>
                      We only access the camera while you are active on this screen. No photos are stored without your explicit action.
                    </Text>
                  </>
                )}

                {permissionStep === 2 && (
                  <>
                    <Ionicons name="sparkles-outline" size={64} color={theme.primary} style={{ marginBottom: 16 }} />
                    <Text style={styles.permissionTitle}>Ready to Start?</Text>
                    <Text style={styles.permissionSub}>
                      Point your camera at any piece of clothing to instantly find matching styles from your wardrobe.
                    </Text>
                  </>
                )}
              </View>

              {/* Pagination Indicators (Anchored directly under content) */}
              <View style={styles.permissionDotsRow}>
                <View style={[styles.permissionDot, permissionStep === 0 && styles.permissionDotActive]} />
                <View style={[styles.permissionDot, permissionStep === 1 && styles.permissionDotActive]} />
                <View style={[styles.permissionDot, permissionStep === 2 && styles.permissionDotActive]} />
              </View>

              {/* Action buttons stacked contiguously at the bottom using your exact button styles */}
              <View style={styles.permissionActionsContainer}>
                <TouchableOpacity
                  style={styles.permissionBtn}
                  onPress={async () => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    if (permissionStep < 2) {
                      setPermissionStep(prev => prev + 1);
                    } else {
                      const res = await requestCameraPermission();
                      if (res.granted) {
                        setHasOpenedCamera(true);
                      } else {
                        // For simulator forceShowOnboarding testing, still let them pass to see the camera view
                        setHasOpenedCamera(true);
                      }
                    }
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={styles.permissionBtnText}>
                    {permissionStep === 0 ? 'Next' : permissionStep === 1 ? 'Continue' : 'Open Camera'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.permissionBtn, styles.permissionBtnSecondary]}
                  onPress={pickFromLibrary}
                  activeOpacity={0.75}
                >
                  <Text style={styles.permissionBtnTextSecondary}>Upload from Library</Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        );
      } else {
        // Permanently denied fallback
        return (
          <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.permissionInner}>
              <View style={styles.permissionSlideContent}>
                <Ionicons name="camera-outline" size={64} color={theme.darkGrey} style={{ marginBottom: 16 }} />
                <Text style={styles.permissionTitle}>Camera Access Required</Text>
                <Text style={styles.permissionSub}>
                  To scan clothes, please enable camera access for twiice in your device Settings.
                </Text>
              </View>
              <View style={styles.permissionActionsContainer}>
                <TouchableOpacity
                  style={styles.permissionBtn}
                  onPress={() => Linking.openSettings()}
                  activeOpacity={0.75}
                >
                  <Text style={styles.permissionBtnText}>Open Settings</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.permissionBtn, styles.permissionBtnSecondary]}
                  onPress={pickFromLibrary}
                  activeOpacity={0.75}
                >
                  <Text style={styles.permissionBtnTextSecondary}>Upload from Library</Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        );
      }
    }

    // Camera ready — designed layout
    return (
      <SafeAreaView style={styles.cameraPage} edges={['top']}>
        {/* Item 1: Title — style guide top margin 62 from screen, minus safe area */}
        <View style={[styles.topHeader, { marginTop: Math.max(0, layout.marginTop - insets.top) }]}>
          <Text style={styles.scanTitle}>Scan an image</Text>
        </View>

        {/* Item 2: Viewfinder */}
        <View style={styles.viewfinderWrapper}>
          <View style={styles.viewfinderContainer}>
            <CameraView ref={cameraRef} style={styles.viewfinderCamera} facing="back" />
            <View style={[styles.scannerCorner, styles.topLeft]} />
            <View style={[styles.scannerCorner, styles.topRight]} />
            <View style={[styles.scannerCorner, styles.bottomLeft]} />
            <View style={[styles.scannerCorner, styles.bottomRight]} />
          </View>
        </View>

        {/* Item 3: Action Controls Row */}
        <View style={styles.cameraControlsRow}>
          {/* Library icon (Left) */}
          <TouchableOpacity style={styles.libraryBtnCircle} onPress={pickFromLibrary} activeOpacity={0.75}>
            <Image
              source={require('../../assets/icons/add_image_icon.png')}
              style={[{ width: 68, height: 68 }, { tintColor: theme.primary }]}
              resizeMode="contain"
            />
          </TouchableOpacity>

          {/* Shutter (Center) */}
          <TouchableOpacity onPress={takePicture} activeOpacity={0.75} style={styles.shutterBtnCircle}>
            <Image
              source={require('../../assets/icons/shutter.png')}
              style={{ width: 93, height: 93 }}
              resizeMode="contain"
            />
          </TouchableOpacity>

          {/* Right Spacer */}
          <View style={styles.controlSpacer} />
        </View>

        {/* Item 4: Reservation for bottom nav bar spacing */}
        <View style={styles.navBarReservation} />
      </SafeAreaView>
    );
  }

  // ── Preview ───────────────────────────────────────────────────────────────
  if (flowState === 'preview' && selectedImage) {
    return (
      <SafeAreaView style={styles.cameraPage} edges={['top']}>
        <View style={[styles.topHeader, { marginTop: Math.max(0, layout.marginTop - insets.top) }]}>
          <Text style={styles.scanTitle}>Preview</Text>
        </View>

        {/* Item 2: Image Preview */}
        <View style={styles.viewfinderWrapper}>
          <View style={styles.viewfinderContainer}>
            <Image source={{ uri: selectedImage }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={30} />
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.4)' }]} />
            <Image source={{ uri: selectedImage }} style={styles.previewImage} resizeMode="contain" />
          </View>
        </View>

        {/* Item 3: Action Controls Row */}
        <View style={styles.previewControlsRow}>
          <TouchableOpacity style={styles.cancelCircle} onPress={reset} activeOpacity={0.75}>
            <Ionicons name="close" size={48} color={theme.textOnPrimary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirmCircle} onPress={confirmCompare} activeOpacity={0.75}>
            <Ionicons name="checkmark" size={48} color={theme.textOnPrimary} />
          </TouchableOpacity>
        </View>

        {/* Item 4: Reservation for bottom nav bar spacing */}
        <View style={styles.navBarReservation} />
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
          <Image
            source={require('../../assets/icons/socks.gif')}
            style={{ width: 143, height: 143 }}
            resizeMode="contain"
          />
          <Text style={styles.analyzingText}>Analyzing...</Text>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth, opacity: pulseAnim }]} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ── Results View ────────────────────────────────────────────────────────
  if ((flowState === 'results' || flowState === 'error') && selectedImage) {
    const hasMatch = similarItems.length > 0 && flowState !== 'error';
    const topThreeMatches = hasMatch ? similarItems.slice(0, 3) : [];

    return (
      <SafeAreaView style={styles.resultsPage} edges={['top']}>
        {/* Item 1: Your Matches Header */}
        <View style={styles.resultsHeaderContainer}>
          <View style={styles.resultsOverlayHeader}>
            <TouchableOpacity onPress={reset} style={styles.resultsBackCircle} activeOpacity={0.75}>
              <Ionicons name="arrow-back" size={24} color={theme.primary} />
            </TouchableOpacity>
            <Text style={styles.resultsOverlayTitle}>Your Matches</Text>
            <TouchableOpacity onPress={confirmCompare} activeOpacity={0.75}>
              <Image
                source={require('../../assets/icons/refresh.png')}
                style={[{ width: 28, height: 28 }, { tintColor: theme.primary }]}
                resizeMode="contain"
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* The Body: Scanned Box + Match Card */}
        <ScrollView
          style={styles.resultsScroll}
          contentContainerStyle={styles.resultsScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.resultsBody}>
            <View style={styles.yourMatchesBox}>
              <Image
                source={{ uri: selectedImage || undefined }}
                style={StyleSheet.absoluteFillObject}
                resizeMode="cover"
                blurRadius={30}
              />
              <View style={[StyleSheet.absoluteFillObject, styles.yourMatchesBoxDim]} />
              <Image
                source={{ uri: selectedImage || undefined }}
                style={styles.yourMatchesBoxForeground}
                resizeMode="contain"
              />
            </View>

            {/* The Overlapping Match Card — layout matches design: image ~upper 60%, text in lower third */}
            <View style={styles.matchedItemBox}>
              {hasMatch ? (
                <>
                  {topThreeMatches.length > 1 ? (
                    <>
                      <View style={styles.matchedItemCarouselStage}>
                        <ScrollView
                          horizontal
                          pagingEnabled
                          showsHorizontalScrollIndicator={false}
                          style={styles.matchedItemCarousel}
                          contentContainerStyle={styles.matchedItemCarouselContent}
                          onMomentumScrollEnd={(e) => {
                            const next = Math.round(e.nativeEvent.contentOffset.x / MATCH_CAROUSEL_WIDTH);
                            setMatchIndex(Math.max(0, Math.min(next, topThreeMatches.length - 1)));
                          }}
                        >
                          {topThreeMatches.map((match, i) => {
                            const pct = Math.round(match.score * 100);
                            const scoreColor = match.score >= 0.85 ? theme.confirmation : match.score >= 0.75 ? theme.warning : theme.darkGrey;
                            return (
                              <TouchableOpacity
                                key={match.s3_key}
                                style={[styles.matchedItemStack, { height: MATCH_SLIDE_HEIGHT_CAROUSEL }]}
                                onPress={() => handleMatchPress(match)}
                                activeOpacity={0.85}
                              >
                                <View style={styles.matchedItemThumbWrapper}>
                                  <View style={[styles.matchedItemThumbContainer, styles.matchedItemThumbCompact]}>
                                    <Image
                                      source={{ uri: match.thumbnail_url || match.url }}
                                      style={{ width: '100%', height: '100%' }}
                                      resizeMode="contain"
                                    />
                                  </View>
                                  {i === 0 && (
                                    <View style={styles.topMatchBadgeOverlay}>
                                      <Text style={styles.topMatchBadgeText}>Top Match</Text>
                                    </View>
                                  )}
                                </View>
                                <View style={styles.matchedItemTextSpacer} />
                                <Text style={styles.matchedItemName} numberOfLines={2} ellipsizeMode="tail">
                                  {match.name || 'Unnamed Item'}
                                </Text>
                                <Text style={[styles.matchedItemScore, { color: scoreColor }]}>{pct}% match</Text>
                                <View style={styles.matchScoreTrack}>
                                  <View style={[styles.matchScoreBarFill, { width: `${pct}%`, backgroundColor: scoreColor }]} />
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                      <View style={styles.matchDotsRow}>
                        {topThreeMatches.map((_, i) => (
                          <View
                            key={`dot-${i}`}
                            style={[styles.matchDot, i === matchIndex ? styles.matchDotActive : styles.matchDotInactive]}
                          />
                        ))}
                      </View>
                    </>
                  ) : (
                    <TouchableOpacity
                      style={[styles.matchedItemStack, { height: MATCH_SLIDE_HEIGHT_SINGLE }]}
                      onPress={() => handleMatchPress(topThreeMatches[0])}
                      activeOpacity={0.85}
                    >
                      <View style={styles.matchedItemThumbWrapper}>
                        <View style={[styles.matchedItemThumbContainer, styles.matchedItemThumbTall]}>
                          <Image
                            source={{ uri: topThreeMatches[0].thumbnail_url || topThreeMatches[0].url }}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="contain"
                          />
                        </View>
                        <View style={styles.topMatchBadgeOverlay}>
                          <Text style={styles.topMatchBadgeText}>Top Match</Text>
                        </View>
                      </View>
                      <View style={styles.matchedItemTextSpacer} />
                      <Text style={styles.matchedItemName} numberOfLines={2} ellipsizeMode="tail">
                        {topThreeMatches[0].name || 'Unnamed Item'}
                      </Text>
                      <Text style={[styles.matchedItemScore, {
                        color: topThreeMatches[0].score >= 0.85 ? theme.confirmation : topThreeMatches[0].score >= 0.75 ? theme.warning : theme.darkGrey
                      }]}>
                        {Math.round(topThreeMatches[0].score * 100)}% match
                      </Text>
                      <View style={styles.matchScoreTrack}>
                        <View style={[styles.matchScoreBarFill, {
                          width: `${Math.round(topThreeMatches[0].score * 100)}%`,
                          backgroundColor: topThreeMatches[0].score >= 0.85 ? theme.confirmation : topThreeMatches[0].score >= 0.75 ? theme.warning : theme.darkGrey,
                        }]} />
                      </View>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <View style={[styles.matchedItemStack, { height: MATCH_SLIDE_HEIGHT_SINGLE }]}>
                  <View style={[styles.matchedItemThumbContainer, styles.matchedItemThumbTall, styles.matchedItemThumbEmpty]}>
                    <Ionicons
                      name={flowState === 'error' ? 'alert-circle-outline' : 'search-outline'}
                      size={48}
                      color={flowState === 'error' ? theme.error : theme.darkGrey}
                    />
                  </View>
                  <View style={styles.matchedItemTextSpacer} />
                  <Text style={[styles.matchedItemName, flowState === 'error' && { color: theme.error }]} numberOfLines={2} ellipsizeMode="tail">
                    {flowState === 'error' ? 'Something went wrong' : !accessToken ? 'No closet yet' : 'No Match Found'}
                  </Text>
                  <Text style={[styles.matchedItemScore, flowState === 'error' && { color: theme.error, fontSize: 13, opacity: 0.8 }]}>
                    {flowState === 'error' && errorMessage ? errorMessage : !accessToken ? 'Sign in to build your closet' : '0% match'}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Add to closet action */}
          <View style={[styles.addToClosetWrap, { marginTop: layout.sectionGap }]}>
            <TouchableOpacity
              style={[
                styles.addToClosetBtn,
                (savedToCloset || savingToCloset) && styles.addToClosetBtnDisabled,
              ]}
              onPress={handleAddToCloset}
              activeOpacity={0.75}
              disabled={savedToCloset || savingToCloset}
            >
              {savedToCloset ? (
                <>
                  <Ionicons name="checkmark" size={20} color={theme.textOnPrimary} style={{ marginRight: 8 }} />
                  <Text style={styles.addToClosetBtnText}>Added to Closet</Text>
                </>
              ) : (
                <Text style={styles.addToClosetBtnText}>
                  {savingToCloset ? 'Adding...' : 'Add to Closet'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Spacing for Nav Bar */}
          <View style={styles.navBarReservation} />
        </ScrollView>
        <ErrorToast
          message={successMessage}
          variant="success"
          onDismiss={() => setSuccessMessage(null)}
        />
        <ItemDetailModal
          item={selectedMatchItem}
          visible={selectedMatchItem !== null}
          accessToken={accessToken}
          allItems={closetItems}
          onClose={() => setSelectedMatchItem(null)}
          onDeleted={(s3Key) => {
            setClosetItems(prev => prev.filter(c => c.s3_key !== s3Key));
            setSimilarItems(prev => prev.filter(c => c.s3_key !== s3Key));
            setSelectedMatchItem(null);
          }}
          onUpdated={(updated) => {
            setClosetItems(prev => prev.map(c => c.s3_key === updated.s3_key ? updated : c));
            setSelectedMatchItem(null);
          }}
          onDeleteFailed={() => setSelectedMatchItem(null)}
        />
      </SafeAreaView>
    );
  }

  return <View style={styles.container} />;
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },

  // ── Camera / Idle ─────────────────────────────────────────────────────────
  cameraPage: {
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
  scanTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  /** Fills space between title and controls — gaps use layout.sectionGap (20) */
  viewfinderWrapper: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: layout.sectionGap,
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
  cameraControlsContainer: {
    // Container removed to be sibling-friendly
  },
  cameraControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    width: SCREEN_WIDTH,
    marginBottom: layout.sectionGap,
    flexShrink: 0,
  },
  previewControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH,
    paddingHorizontal: layout.marginHorizontal,
    marginBottom: layout.sectionGap,
    flexShrink: 0,
  },
  libraryBtnCircle: {
    width: 93,
    height: 93, // Matched to preview buttons height
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterBtnCircle: {
    width: 93,
    height: 93, // Matched to preview buttons height
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSpacer: {
    width: 93,
    height: 93,
  },
  navBarReservation: {
    height: NAV_BAR_COLUMN_TAIL,
    width: SCREEN_WIDTH - 40,
    alignSelf: 'center',
    borderRadius: 88,
    flexShrink: 0,
  },

  // ── Permission denied fallback ─────────────────────────────────────────────
  permissionInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.marginHorizontal,
    paddingTop: SCREEN_HEIGHT * 0.06,
    paddingBottom: NAV_BAR_RESERVATION + 16,
  },
  permissionSlideContent: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    width: '100%',
  },
  permissionTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  permissionSub: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  permissionDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    height: 24,
    marginBottom: 20,
  },
  permissionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.cardBorder,
  },
  permissionDotActive: {
    backgroundColor: theme.primary,
    width: 24,
  },
  permissionActionsContainer: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  permissionBtn: {
    width: '100%',
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
    marginBottom: 4,
  },
  permissionBtnSecondary: {
    backgroundColor: theme.background,
    borderWidth: 2,
    borderColor: theme.cardBorder,
    borderBottomColor: theme.darkGrey,
  },
  permissionBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  permissionBtnTextSecondary: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
  },

  // ── Preview ────────────────────────────────────────────────────────────────
  previewImage: {
    width: '100%',
    height: '100%',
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

  // ── Analyzing ──────────────────────────────────────────────────────────────
  analyzingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: NAV_BAR_RESERVATION,
    gap: layout.sectionGap,
  },
  analyzingImageWrap: {
    width: 276,
    height: 350,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 36,
    overflow: 'hidden',
    shadowColor: isDark ? 'transparent' : '#000',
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
    color: theme.primary,
  },
  progressTrack: {
    width: 276,
    height: 22,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 11,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 11,
  },

  // ── Results ────────────────────────────────────────────────────────────────
  resultsPage: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
  },
  resultsHeaderContainer: {
    width: SCREEN_WIDTH - 40,
    height: 40,
    marginTop: layout.sectionGap,
    marginBottom: layout.sectionGap,
    justifyContent: 'center',
  },
  resultsOverlayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  resultsLayout: {
    // Deleted in favor of resultsPage and resultsBody
  },
  resultsScroll: {
    flex: 1,
    width: '100%',
  },
  resultsScrollContent: {
    alignItems: 'center',
  },
  resultsBody: {
    alignItems: 'center',
    width: SCREEN_WIDTH - 40,
  },
  addToClosetWrap: {
    width: SCREEN_WIDTH - 40,
    alignItems: 'center',
  },
  addToClosetBtn: {
    width: '100%',
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  addToClosetBtnDisabled: {
    opacity: 0.7,
  },
  addToClosetBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  resultsBackCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
  },
  resultsOverlayTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  resultsCenteredContent: {
    alignItems: 'center',
  },
  yourMatchesBox: {
    width: SCREEN_WIDTH - 40,
    height: YOUR_MATCHES_BOX_HEIGHT,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 36,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    shadowColor: isDark ? 'transparent' : '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 10,
  },
  yourMatchesBoxDim: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  yourMatchesBoxForeground: {
    width: '100%',
    height: '100%',
  },
  matchedItemBox: {
    width: 316,
    height: MATCH_CARD_HEIGHT,
    backgroundColor: theme.backgroundMuted,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    borderRadius: 42.99,
    alignItems: 'center',
    marginTop: -MATCH_CARD_OVERLAP,
    justifyContent: 'flex-start',
    paddingTop: MATCH_CARD_PADDING_TOP,
    paddingHorizontal: layout.marginHorizontal,
    paddingBottom: MATCH_CARD_PADDING_BOTTOM,
    shadowColor: isDark ? 'transparent' : '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
  },
  matchedItemCarouselStage: {
    height: MATCH_SLIDE_HEIGHT_CAROUSEL,
    width: MATCH_CAROUSEL_WIDTH,
    alignItems: 'center',
  },
  matchedItemStack: {
    width: MATCH_CAROUSEL_WIDTH,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  matchedItemTextSpacer: {
    height: 16,
    width: '100%',
  },
  matchedItemThumbContainer: {
    width: 200,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 18,
    overflow: 'hidden',
  },
  matchedItemThumbTall: {
    height: Math.round(MATCH_SLIDE_HEIGHT_SINGLE * 0.72),
  },
  matchedItemThumbCompact: {
    height: Math.round(MATCH_SLIDE_HEIGHT_CAROUSEL * 0.70),
  },
  matchedItemThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchedItemCarousel: {
    width: MATCH_CAROUSEL_WIDTH,
    height: MATCH_SLIDE_HEIGHT_CAROUSEL,
  },
  matchedItemCarouselContent: {
    alignItems: 'flex-start',
  },
  matchedItemThumbWrapper: {
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  topMatchBadgeOverlay: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: theme.primary,
    borderRadius: 100,
    paddingHorizontal: 14,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  topMatchBadgeText: {
    fontSize: 12,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  matchedItemName: {
    fontSize: 18,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 4,
    paddingHorizontal: 8,
    maxWidth: MATCH_CAROUSEL_WIDTH - 8,
  },
  matchedItemScore: {
    fontSize: 14,
    fontFamily: fonts.medium,
    opacity: 0.9,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 8,
  },
  matchScoreTrack: {
    width: 200,
    height: 6,
    borderRadius: 3,
    backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
    overflow: 'hidden',
    marginBottom: 4,
  },
  matchScoreBarFill: {
    height: 6,
    borderRadius: 3,
  },
  matchDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    height: MATCH_DOTS_AREA,
    alignSelf: 'center',
  },
  matchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  matchDotActive: {
    backgroundColor: isDark ? '#FFFFFF' : theme.primary,
  },
  matchDotInactive: {
    backgroundColor: isDark ? theme.darkGrey : theme.lightGrey,
  },

  // Shared buttons — Duolingo-style
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 10, // Updated to 10px
    paddingVertical: 16,
    marginBottom: 12,
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.backgroundMuted,
    borderRadius: 10, // Updated to 10px
    paddingVertical: 16,
    borderWidth: 0, // Prefer borderBottom only
    borderBottomWidth: 4,
    borderColor: 'transparent',
    borderBottomColor: theme.cardBorder, // lightGreyDark equivalent
  },
  secondaryBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
  },
});
