import React from 'react';
import { TouchableOpacity, Text } from 'react-native';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
}

export default function Button({ title, onPress, variant = 'primary' }: ButtonProps) {
  return (
    <TouchableOpacity
      style={{
        backgroundColor: variant === 'primary' ? '#58cc02' : '#1a4024',
        paddingVertical: 20,
        paddingHorizontal: 60,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderBottomWidth: 6,
        borderBottomColor: variant === 'primary' ? '#47a302' : '#0f2010',
      }}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text style={{ fontSize: 20, fontWeight: '800', color: '#fff', letterSpacing: 1 }}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}



