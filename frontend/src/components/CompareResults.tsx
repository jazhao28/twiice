import React from 'react';
import { View, Text, ScrollView, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from './Button';

interface SimilarItem {
  filename: string;
  s3_key: string;
  url: string;
  similarity: number;
}

interface CompareResultsProps {
  selectedImageUrl: string;
  similarItems: SimilarItem[];
  onClose: () => void;
  onDelete?: () => void;
}

const getSimilarityLabel = (score: number): { label: string; color: string } => {
  if (score >= 0.95) return { label: 'Nearly Identical', color: '#ef4444' };
  if (score >= 0.90) return { label: 'Very Similar', color: '#f97316' };
  if (score >= 0.85) return { label: 'Similar', color: '#f59e0b' };
  if (score >= 0.75) return { label: 'Somewhat Similar', color: '#eab308' };
  return { label: 'Slightly Similar', color: '#84cc16' };
};

export default function CompareResults({ selectedImageUrl, similarItems, onClose, onDelete }: CompareResultsProps) {
  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <View style={styles.imagePreview}>
              <Image source={{ uri: selectedImageUrl }} style={styles.image} resizeMode="cover" />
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
              {similarItems.map((item) => {
                const { label, color } = getSimilarityLabel(item.similarity);
                return (
                  <View key={item.s3_key} style={styles.similarItemCard}>
                    <View style={styles.similarItemImage}>
                      <Image 
                        source={{ uri: item.url }} 
                        style={styles.image} 
                        resizeMode="cover"
                      />
                    </View>
                    <View style={styles.similarItemInfo}>
                      <Text style={[styles.similarityLabel, { color }]}>{label}</Text>
                      <Text style={styles.similarityPercentage}>
                        {Math.round(item.similarity * 100)}% match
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
              activeOpacity={0.85}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingVertical: 32,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  imagePreview: {
    width: 220,
    height: 220,
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 28,
    borderWidth: 2,
    borderColor: '#e5e7eb',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  resultTitle: {
    fontSize: 32,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  resultSubtitle: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 24,
  },
  similarItemsContainer: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 20,
  },
  similarItemCard: {
    backgroundColor: '#f9fafb',
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
  },
  similarItemImage: {
    width: 100,
    height: 100,
    borderRadius: 14,
    overflow: 'hidden',
    marginRight: 18,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  similarItemInfo: {
    flex: 1,
  },
  similarityLabel: {
    fontSize: 19,
    fontFamily: 'Ubuntu-Bold',
    marginBottom: 6,
  },
  similarityPercentage: {
    fontSize: 15,
    fontFamily: 'Ubuntu-Medium',
    color: '#6b7280',
  },
  emptyCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#10b981',
  },
  emptyTitle: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Bold',
    color: '#10b981',
    marginBottom: 12,
  },
  emptySubtitle: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 24,
  },
  deleteButton: {
    paddingVertical: 20,
    paddingHorizontal: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 6,
    backgroundColor: '#ef4444',
    borderBottomColor: '#dc2626',
    marginBottom: 12,
  },
  deleteButtonText: {
    fontSize: 20,
    fontFamily: 'Ubuntu-Bold',
    color: '#ffffff',
    letterSpacing: 1,
  },
});
