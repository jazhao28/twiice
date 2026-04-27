import React from 'react';
import { View, Text, ScrollView, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from './Button';
import { colors, fonts, layout, spacing } from '../theme';
import { useTheme } from '../context/ThemeContext';

interface SimilarItem {
  s3_key: string;
  url: string;
  thumbnail_url?: string;
  name?: string;
  score: number;
}

interface CompareResultsProps {
  selectedImageUrl: string;
  similarItems: SimilarItem[];
  onClose: () => void;
  onDelete?: () => void;
}

const getSimilarityLabel = (score: number, theme: any): { label: string; color: string } => {
  if (score >= 0.95) return { label: 'Nearly Identical', color: theme.error };
  if (score >= 0.90) return { label: 'Very Similar', color: theme.primary };
  if (score >= 0.85) return { label: 'Similar', color: theme.primary };
  if (score >= 0.75) return { label: 'Somewhat Similar', color: theme.primary };
  return { label: 'Slightly Similar', color: theme.confirmation };
};

export default function CompareResults({ selectedImageUrl, similarItems, onClose, onDelete }: CompareResultsProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.container}>
      <View style={styles.dragHandle} />
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <View style={styles.imagePreview}>
              <Image
                source={{ uri: selectedImageUrl }}
                style={StyleSheet.absoluteFillObject}
                resizeMode="cover"
                blurRadius={30}
              />
              <View style={[StyleSheet.absoluteFillObject, styles.imagePreviewDim]} />
              <Image
                source={{ uri: selectedImageUrl }}
                style={styles.imagePreviewForeground}
                resizeMode="contain"
              />
            </View>
            
            <Text style={styles.resultTitle}>
              {similarItems.length > 0 ? 'Similar Items Found' : 'No Matches'}
            </Text>
            <Text style={styles.resultSubtitle}>
              {similarItems.length > 0 
                ? `${similarItems.length} similar item${similarItems.length > 1 ? 's' : ''} in your closet` 
                : "No similar items found"}
            </Text>
          </View>

          {similarItems.length > 0 ? (
            <View style={styles.similarItemsContainer}>
              <Text style={styles.sectionTitle}>Best Matches</Text>
              {similarItems.map((item, index) => {
                const { label, color } = getSimilarityLabel(item.score, theme);
                return (
                  <View key={item.s3_key} style={[styles.similarItemCard, index === 0 && styles.topMatchCard]}>
                    <View style={styles.similarItemImage}>
                      <Image
                        source={{ uri: item.thumbnail_url || item.url }}
                        style={styles.image}
                        resizeMode="cover"
                      />
                    </View>
                    <View style={styles.similarItemInfo}>
                      {index === 0 && (
                        <Text style={styles.topMatchBadge}>Top Match</Text>
                      )}
                      {item.name ? (
                        <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
                      ) : null}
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
              <Text style={styles.emptyTitle}>No similar items</Text>
              <Text style={styles.emptySubtitle}>This item is unique in your closet</Text>
            </View>
          )}

          {onDelete && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={onDelete}
              activeOpacity={1}
            >
              <Text style={styles.deleteButtonText}>DELETE ITEM</Text>
            </TouchableOpacity>
          )}

          <Button title="DONE" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lightGrey,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: layout.marginHorizontal,
    paddingVertical: spacing.xl,
    paddingBottom: spacing.xl + spacing.sm,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  imagePreview: {
    width: 260,
    height: 330,
    borderRadius: 36,
    overflow: 'hidden',
    marginBottom: 28,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    backgroundColor: theme.backgroundMuted,
    shadowColor: isDark ? 'transparent' : '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 10,
  },
  imagePreviewDim: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  imagePreviewForeground: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  resultTitle: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  resultSubtitle: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    textAlign: 'center',
    marginBottom: spacing.sm,
    lineHeight: 24,
  },
  similarItemsContainer: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginBottom: layout.sectionGap,
  },
  similarItemCard: {
    backgroundColor: theme.backgroundMuted,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
  },
  topMatchCard: {
    borderColor: theme.primary,
    borderWidth: 2,
  },
  topMatchBadge: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 100,
    alignSelf: 'flex-start',
    marginBottom: 6,
    overflow: 'hidden',
  },
  itemName: {
    fontSize: 15,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginBottom: 4,
  },
  similarItemImage: {
    width: 100,
    height: 100,
    borderRadius: 14,
    overflow: 'hidden',
    marginRight: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  similarItemInfo: {
    flex: 1,
  },
  similarityLabel: {
    fontSize: 16,
    fontFamily: fonts.bold,
    marginBottom: 6,
  },
  similarityPercentage: {
    fontSize: 14,
    fontFamily: fonts.medium,
    color: theme.darkGrey,
  },
  emptyCard: {
    backgroundColor: theme.backgroundMuted,
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: theme.cardBorder,
  },
  emptyTitle: {
    fontSize: 22,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginBottom: 12,
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    textAlign: 'center',
    lineHeight: 24,
  },
  deleteButton: {
    paddingVertical: 20,
    paddingHorizontal: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    backgroundColor: theme.error,
    borderBottomColor: '#8B0202',
    marginBottom: 12,
  },
  deleteButtonText: {
    fontSize: 14,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
    letterSpacing: 1,
  },
});
