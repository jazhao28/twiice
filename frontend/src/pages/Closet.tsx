import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { uploadImage } from '../services/api';

export default function Closet() {
  const [items, setItems] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const addItem = async () => {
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
      
      // Upload to backend
      setUploading(true);
      try {
        const response = await uploadImage(imageUri);
        console.log('Closet item uploaded:', response);
        // Add to local state after successful upload
        setItems([...items, imageUri]);
        Alert.alert('Success', 'Item added to your closet!');
      } catch (error) {
        Alert.alert('Upload Failed', error instanceof Error ? error.message : 'Please try again');
      } finally {
        setUploading(false);
      }
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#112e19' }}>
      <SafeAreaView edges={['top']}>
        <View style={{ minHeight: '100%' }}>
        <View style={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 }}>
          <Text style={{ fontSize: 32, fontWeight: '700', color: '#fff', marginBottom: 8 }}>
            My Closet
          </Text>
          <Text style={{ fontSize: 16, color: '#9ca3af', marginBottom: 20 }}>
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 100 }}>
          {items.length === 0 ? (
            <View style={{
              paddingVertical: 64,
              alignItems: 'center',
            }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 4 }}>
                Start Building Your Closet
              </Text>
              <Text style={{ fontSize: 14, color: '#9ca3af', textAlign: 'center', paddingHorizontal: 32 }}>
                Add items you own to compare when shopping
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
              {items.map((uri, index) => (
                <View key={index} style={{ width: '50%', padding: 6 }}>
                  <View style={{
                    aspectRatio: 1,
                    borderRadius: 16,
                    overflow: 'hidden',
                    backgroundColor: '#1a4024',
                  }}>
                    <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Floating Action Button */}
        <View style={{
          position: 'absolute',
          bottom: 100,
          left: 0,
          right: 0,
          alignItems: 'center',
        }}>
          <TouchableOpacity
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: uploading ? '#9ca3af' : '#58cc02',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 8,
            }}
            onPress={addItem}
            activeOpacity={0.9}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator size="large" color="#fff" />
            ) : (
              <Text style={{ fontSize: 40, color: '#fff', fontWeight: '300' }}>+</Text>
            )}
          </TouchableOpacity>
        </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

