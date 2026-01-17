import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export default function UploadForm() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const pickImage = async () => {
    // Request permission
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (permissionResult.granted === false) {
      Alert.alert(
        'Permission Required',
        'You need to grant camera roll permissions to upload images.'
      );
      return;
    }

    // Launch image picker
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  return (
    <View style={{ width: '100%', alignItems: 'center' }}>
      {selectedImage ? (
        <View 
          style={{ 
            width: '100%',
            aspectRatio: 1,
            backgroundColor: '#f7f7f7',
            borderRadius: 24,
            overflow: 'hidden',
            marginBottom: 24,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 8,
            elevation: 3,
          }}
        >
          <Image
            source={{ uri: selectedImage }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        </View>
      ) : (
        <View 
          style={{ 
            width: '100%',
            aspectRatio: 1,
            backgroundColor: '#f7f7f7',
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 24,
          }}
        >
          <View style={{
            width: 100,
            height: 100,
            borderRadius: 50,
            backgroundColor: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }}>
            <Text style={{ fontSize: 48 }}>📷</Text>
          </View>
        </View>
      )}

      <TouchableOpacity
        style={{
          width: '100%',
          backgroundColor: '#58cc02',
          borderRadius: 16,
          paddingVertical: 18,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.2,
          shadowRadius: 8,
          elevation: 4,
        }}
        onPress={pickImage}
        activeOpacity={0.9}
      >
        <Text style={{ 
          color: '#fff', 
          fontSize: 18, 
          fontWeight: '700', 
          textAlign: 'center',
        }}>
          {selectedImage ? 'Change Photo' : 'Upload Photo'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

