import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Button from '../components/Button';
import { uploadImage, listUserImages, compareImages } from '../services/api';

interface HomeProps {
  onGoToCloset: () => void;
}

interface SimilarItem {
  filename: string;
  url: string;
  similarity: number;
}

export default function Home({ onGoToCloset }: HomeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [similarItems, setSimilarItems] = useState<SimilarItem[]>([]);

  const pickImage = async () => {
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
      setSelectedImage(imageUri);
      setUploadError(null);
      setUploadSuccess(false);
      setSimilarItems([]);
      
      // Upload to backend
      setUploading(true);
      try {
        const uploadResponse = await uploadImage(imageUri);
        setUploadSuccess(true);
        console.log('Upload successful:', uploadResponse);
        
        // Compare against closet items
        try {
          const closetResponse = await listUserImages('test_user');
          const similar: SimilarItem[] = [];
          
          // Compare against each closet item
          for (const item of closetResponse.images) {
            if (item.s3_key !== uploadResponse.s3_key) {
              const compareResult = await compareImages(uploadResponse.s3_key, item.s3_key);
              if (compareResult.similarity > 0.7) {
                similar.push({
                  filename: item.filename,
                  url: item.url,
                  similarity: compareResult.similarity
                });
              }
            }
          }
          
          setSimilarItems(similar);
        } catch (compareError) {
          console.error('Comparison failed:', compareError);
        }
        
        setShowResults(true);
      } catch (error) {
        setUploadError(error instanceof Error ? error.message : 'Upload failed');
        Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
      } finally {
        setUploading(false);
      }
    }
  };

  const reset = () => {
    setSelectedImage(null);
    setShowResults(false);
    setUploadSuccess(false);
    setUploadError(null);
    setSimilarItems([]);
  };

  // Show loading state while uploading
  if (uploading && selectedImage) {
    return (
      <View style={{ flex: 1, backgroundColor: '#112e19' }}>
        <SafeAreaView edges={['top']}>
          <View style={{ paddingHorizontal: 24, paddingVertical: 24, minHeight: '100%', justifyContent: 'center', alignItems: 'center' }}>
            <View style={{
              width: 200,
              height: 200,
              borderRadius: 20,
              overflow: 'hidden',
              marginBottom: 24,
            }}>
              <Image source={{ uri: selectedImage }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            </View>
            <ActivityIndicator size="large" color="#58cc02" />
            <Text style={{ fontSize: 20, fontWeight: '700', color: '#fff', marginTop: 16 }}>
              Uploading...
            </Text>
            <Text style={{ fontSize: 14, color: '#9ca3af', marginTop: 8 }}>
              Analyzing your item
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (showResults && selectedImage) {
    return (
      <View style={{ flex: 1, backgroundColor: '#112e19' }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 100 }}>
            <View style={{ alignItems: 'center', marginBottom: 24 }}>
              <View style={{
                width: 200,
                height: 200,
                borderRadius: 20,
                overflow: 'hidden',
                marginBottom: 16,
              }}>
                <Image source={{ uri: selectedImage }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              </View>
              {uploadSuccess && (
                <View style={{ 
                  backgroundColor: '#58cc02', 
                  paddingHorizontal: 16, 
                  paddingVertical: 8, 
                  borderRadius: 12,
                  marginBottom: 16 
                }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#fff' }}>
                    ✓ Uploaded Successfully
                  </Text>
                </View>
              )}
              <Text style={{ fontSize: 24, fontWeight: '700', color: '#fff', marginBottom: 8 }}>
                {similarItems.length > 0 ? 'Similar Items Found' : 'No Matches'}
              </Text>
              <Text style={{ fontSize: 16, color: '#9ca3af', textAlign: 'center' }}>
                {similarItems.length > 0 ? `Found ${similarItems.length} similar item${similarItems.length > 1 ? 's' : ''}` : "You're good to buy!"}
              </Text>
            </View>

            {similarItems.length > 0 ? (
              <View style={{ marginBottom: 24 }}>
                {similarItems.map((item, index) => (
                  <View key={index} style={{
                    backgroundColor: '#1a4024',
                    borderRadius: 16,
                    padding: 16,
                    marginBottom: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}>
                    <View style={{
                      width: 80,
                      height: 80,
                      borderRadius: 12,
                      overflow: 'hidden',
                      marginRight: 16,
                    }}>
                      <Image source={{ uri: item.url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, color: '#9ca3af', marginBottom: 4 }}>
                        {item.filename}
                      </Text>
                      <Text style={{ fontSize: 18, fontWeight: '700', color: '#58cc02' }}>
                        {Math.round(item.similarity * 100)}% Match
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={{
                backgroundColor: '#1a4024',
                borderRadius: 20,
                padding: 24,
                alignItems: 'center',
                marginBottom: 16,
              }}>
                <Text style={{ fontSize: 40, marginBottom: 8 }}>✅</Text>
                <Text style={{ fontSize: 16, fontWeight: '600', color: '#9ca3af' }}>
                  No similar items found
                </Text>
              </View>
            )}

            <Button title="SCAN ANOTHER ITEM" onPress={reset} />
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#112e19' }}>
      <SafeAreaView edges={['top']}>
        <View style={{ minHeight: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ width: '100%', maxWidth: 400 }}>
          <Text style={{ fontSize: 32, fontWeight: '700', color: '#fff', textAlign: 'center', marginBottom: 8 }}>
            Compare Before Buying
          </Text>
          <Text style={{ fontSize: 16, color: '#9ca3af', textAlign: 'center', marginBottom: 32 }}>
            See if you already own something similar
          </Text>
          
          <View style={{ marginBottom: 24 }}>
            <Button title="SCAN ITEMS" onPress={pickImage} />
          </View>

          <TouchableOpacity
            style={{
              alignItems: 'center',
              paddingVertical: 16,
            }}
            onPress={onGoToCloset}
            activeOpacity={0.7}
          >
            <Text style={{ fontSize: 16, color: '#58cc02', fontWeight: '600' }}>
              Build your closet first →
            </Text>
          </TouchableOpacity>
        </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

