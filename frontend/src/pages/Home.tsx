import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Button from '../components/Button';

interface HomeProps {
  onGoToCloset: () => void;
}

export default function Home({ onGoToCloset }: HomeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);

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
      setSelectedImage(result.assets[0].uri);
      // Simulate comparison
      setTimeout(() => setShowResults(true), 1000);
    }
  };

  const reset = () => {
    setSelectedImage(null);
    setShowResults(false);
  };

  if (showResults && selectedImage) {
    return (
      <View style={{ flex: 1, backgroundColor: '#112e19' }}>
        <SafeAreaView edges={['top']}>
          <View style={{ paddingHorizontal: 24, paddingVertical: 24, minHeight: '100%' }}>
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
            <Text style={{ fontSize: 24, fontWeight: '700', color: '#fff', marginBottom: 8 }}>
              Checking Your Closet...
            </Text>
            <Text style={{ fontSize: 16, color: '#9ca3af', textAlign: 'center' }}>
              Similar items will appear here
            </Text>
          </View>

          <View style={{
            backgroundColor: '#1a4024',
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            marginBottom: 16,
          }}>
            <Text style={{ fontSize: 40, marginBottom: 8 }}>🔍</Text>
            <Text style={{ fontSize: 16, fontWeight: '600', color: '#9ca3af' }}>
              No similar items found
            </Text>
            <Text style={{ fontSize: 14, color: '#6b7280', marginTop: 4 }}>
              You're good to buy!
            </Text>
          </View>

          <Button title="SCAN ANOTHER ITEM" onPress={reset} />
          </View>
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

