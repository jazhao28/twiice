import React, { useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Dimensions,
  TouchableOpacity,
  ViewToken,
  Image,
  ImageSourcePropType,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ─── Data types ────────────────────────────────────────────────────────────────

interface SlideImage {
  source: ImageSourcePropType;
  width: number;
  height: number;
}

interface Slide {
  id: string;
  // Slide 1 only
  welcomeLabel?: string;
  ctaLabel?: string;
  // Title
  title: string;
  titleSize: number;
  titleLineHeight: number;
  // Description / subtitle
  description: string;
  descriptionSize: number;
  descriptionLineHeight: number;
  descriptionWidth: number;
  descriptionFontFamily: string;
  // Layout
  image?: SlideImage;
}

// ─── Slide definitions ─────────────────────────────────────────────────────────

const SLIDES: Slide[] = [
  {
    id: '1',
    welcomeLabel: 'welcome to',
    title: 'twiice',
    titleSize: 96,
    titleLineHeight: 96,
    description:
      "we're on a mission to prevent clothing overconsumption using the power of AI.",
    descriptionSize: 14,
    descriptionLineHeight: 16,
    descriptionWidth: 253,
    descriptionFontFamily: fonts.regular,
    ctaLabel: "here's how",
    image: { source: require('../../assets/icons/welcome.png'), width: 143, height: 143 },
  },
  {
    id: '2',
    title: 'upload',
    titleSize: 64,
    titleLineHeight: 64,
    description: 'add images to your closet',
    descriptionSize: 16,
    descriptionLineHeight: 21,
    descriptionWidth: 282,
    descriptionFontFamily: fonts.medium,
    image: { source: require('../../assets/icons/upload.png'), width: 223, height: 270 },
  },
  {
    id: '3',
    title: 'scan',
    titleSize: 64,
    titleLineHeight: 64,
    description: 'take a picture or upload a photo of an item you want to buy',
    descriptionSize: 16,
    descriptionLineHeight: 21,
    descriptionWidth: 282,
    descriptionFontFamily: fonts.medium,
    image: { source: require('../../assets/icons/scan.png'), width: 223, height: 270 },
  },
  {
    id: '4',
    title: 'analyze',
    titleSize: 64,
    titleLineHeight: 64,
    description: 'compare against your closet to prevent duplicates',
    descriptionSize: 16,
    descriptionLineHeight: 21,
    descriptionWidth: 282,
    descriptionFontFamily: fonts.medium,
    image: { source: require('../../assets/icons/analyze.png'), width: 223, height: 270 },
  },
  {
    id: '5',
    title: 'save',
    titleSize: 64,
    titleLineHeight: 64,
    description: 'save your money and the planet!',
    descriptionSize: 16,
    descriptionLineHeight: 21,
    descriptionWidth: 282,
    descriptionFontFamily: fonts.medium,
    image: { source: require('../../assets/icons/save.png'), width: 154, height: 187 },
  },
];

// ─── Pagination dots ────────────────────────────────────────────────────────────

function PaginationDots({
  total,
  activeIndex,
}: {
  total: number;
  activeIndex: number;
}) {
  return (
    <View style={dotStyles.container}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={[dotStyles.dot, i === activeIndex ? dotStyles.dotActive : dotStyles.dotInactive]}
        />
      ))}
    </View>
  );
}

const dotStyles = StyleSheet.create({
  container: {
    width: 120,
    height: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotActive: {
    backgroundColor: colors.primary,
  },
  dotInactive: {
    backgroundColor: colors.backgroundMuted,
  },
});

// ─── Individual slide ───────────────────────────────────────────────────────────

function OnboardingSlide({
  slide,
  isFirst,
  isLast,
  onNext,
  onComplete,
}: {
  slide: Slide;
  isFirst: boolean;
  isLast: boolean;
  onNext: () => void;
  onComplete: () => void;
}) {
  return (
    <View style={slideStyles.root}>
      <View style={slideStyles.textBlock}>
        {slide.welcomeLabel ? (
          <Text style={slideStyles.welcomeLabel}>{slide.welcomeLabel}</Text>
        ) : null}

        <Text
          style={[
            slideStyles.title,
            { fontSize: slide.titleSize, lineHeight: slide.titleLineHeight },
            slide.welcomeLabel != null && slideStyles.titleAfterLabel,
          ]}
        >
          {slide.title}
        </Text>

        <Text
          style={[
            slideStyles.description,
            {
              fontSize: slide.descriptionSize,
              lineHeight: slide.descriptionLineHeight,
              width: slide.descriptionWidth,
              fontFamily: slide.descriptionFontFamily,
            },
          ]}
        >
          {slide.description}
        </Text>

        {/* Slide 1 only: "here's how →" */}
        {slide.ctaLabel ? (
          <TouchableOpacity style={slideStyles.ctaWrap} onPress={onNext} activeOpacity={1}>
            <Text style={slideStyles.ctaBase}>
              <Text style={slideStyles.ctaBold}>{slide.ctaLabel}</Text>
              <Text style={slideStyles.ctaArrow}>{' →'}</Text>
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={slideStyles.spacer} />

      {/* ── Image ── */}
      {slide.image ? (
        <Image
          source={slide.image.source}
          style={{ width: slide.image.width, height: slide.image.height }}
          resizeMode="contain"
        />
      ) : null}

      <View style={slideStyles.spacer} />

      <View style={slideStyles.buttonWrap}>
        {isLast ? (
          <TouchableOpacity
            style={slideStyles.getStartedBtn}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onComplete(); }}
            activeOpacity={1}
          >
            <Text style={slideStyles.getStartedText}>Let's get started!</Text>
          </TouchableOpacity>
        ) : !isFirst ? (
          <TouchableOpacity
            style={slideStyles.nextBtn}
            onPress={() => { Haptics.selectionAsync(); onNext(); }}
            activeOpacity={1}
          >
            <Text style={slideStyles.nextBtnText}>Next</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const slideStyles = StyleSheet.create({
  root: {
    width: SCREEN_WIDTH,
    flex: 1,
    paddingTop: 110,
    paddingBottom: 24,
    alignItems: 'center',
  },
  spacer: {
    flex: 1,
  },
  buttonWrap: {
    height: 80,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textBlock: {
    alignItems: 'center',
  },
  welcomeLabel: {
    fontFamily: fonts.medium,
    fontSize: 20,
    lineHeight: 21,
    letterSpacing: 0,
    color: colors.primary,
    textAlign: 'center',
    marginTop: 0,
    marginBottom: 8,
    includeFontPadding: false,
  },
  title: {
    fontFamily: fonts.regular,
    letterSpacing: 0.25,
    color: colors.primary,
    textAlign: 'center',
    includeFontPadding: false,
  },
  // Applied only on slide 1 — makes the gap above twiice equal to the gap below it
  titleAfterLabel: {
    marginTop: 8,
  },
  description: {
    letterSpacing: 0,
    color: colors.primary,
    textAlign: 'center',
    marginTop: 8,
    includeFontPadding: false,
  },
  ctaWrap: {
    marginTop: 12,
    width: 253,
    alignItems: 'center',
  },
  ctaBase: {
    textAlign: 'center',
    color: colors.primary,
  },
  ctaBold: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  ctaArrow: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.primary,
  },
  getStartedBtn: {
    width: 354,
    backgroundColor: colors.primary,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 10,
    borderBottomWidth: 4,
    borderBottomColor: colors.primaryDark,
  },
  getStartedText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textOnPrimary,
  },
  nextBtn: {
    width: 354,
    backgroundColor: colors.backgroundMuted,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderBottomWidth: 4,
    borderBottomColor: colors.lightGreyDark,
  },
  nextBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
});

// ─── Main Onboarding component ──────────────────────────────────────────────────

interface OnboardingProps {
  onComplete: () => void;
}

export default function Onboarding({ onComplete }: OnboardingProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<Slide>>(null);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index !== null) {
        setActiveIndex(viewableItems[0].index);
      }
    },
    []
  );

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const goToNext = useCallback(() => {
    const next = activeIndex + 1;
    if (next < SLIDES.length) {
      flatListRef.current?.scrollToIndex({ index: next, animated: true });
    }
  }, [activeIndex]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Skip — top right, hidden on last slide */}
      {activeIndex < SLIDES.length - 1 ? (
        <TouchableOpacity style={styles.skipBtn} onPress={() => { Haptics.selectionAsync(); onComplete(); }} activeOpacity={1}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        renderItem={({ item, index }) => (
          <OnboardingSlide
            slide={item}
            isFirst={index === 0}
            isLast={index === SLIDES.length - 1}
            onNext={goToNext}
            onComplete={onComplete}
          />
        )}
        style={styles.flatList}
      />

      <View style={styles.dotsRow}>
        <PaginationDots total={SLIDES.length} activeIndex={activeIndex} />
      </View>
    </SafeAreaView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  skipBtn: {
    position: 'absolute',
    top: 16,
    right: 24,
    zIndex: 10,
  },
  skipText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: theme.darkGrey,
  },
  flatList: {
    flex: 1,
  },
  dotsRow: {
    alignItems: 'center',
    paddingBottom: 40,
  },
});
