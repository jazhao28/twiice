import React from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Screen = 'upload' | 'closet';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  return (
    <View style={{ backgroundColor: '#112e19', borderTopWidth: 1, borderTopColor: '#1a4024' }}>
      <SafeAreaView edges={['bottom']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: 16 }}>
        <TouchableOpacity
          style={{ flex: 1, alignItems: 'center' }}
          onPress={() => onChangeScreen('upload')}
          activeOpacity={0.7}
        >
          <View style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: activeScreen === 'upload' ? '#1a4024' : 'transparent',
            borderWidth: activeScreen === 'upload' ? 3 : 0,
            borderColor: '#58cc02',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Image
              source={require('../../assets/scan.png')}
              style={{ 
                width: 32, 
                height: 32,
                tintColor: activeScreen === 'upload' ? '#58cc02' : '#6b7280',
              }}
              resizeMode="contain"
            />
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={{ flex: 1, alignItems: 'center' }}
          onPress={() => onChangeScreen('closet')}
          activeOpacity={0.7}
        >
          <View style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: activeScreen === 'closet' ? '#1a4024' : 'transparent',
            borderWidth: activeScreen === 'closet' ? 3 : 0,
            borderColor: '#58cc02',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Image
              source={require('../../assets/hanger.png')}
              style={{ 
                width: 32, 
                height: 32,
                tintColor: activeScreen === 'closet' ? '#58cc02' : '#6b7280',
              }}
              resizeMode="contain"
            />
          </View>
        </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

