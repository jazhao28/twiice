import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Dimensions,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome6 } from '@expo/vector-icons';
import { colors, fonts, layout } from '../theme';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH =
  (SCREEN_WIDTH - layout.marginHorizontal * 2 - layout.gridGap) / 2;
const CARD_HEIGHT = 104;

type IconDef =
  | { lib: 'ion'; name: keyof typeof Ionicons.glyphMap }
  | { lib: 'mci'; name: keyof typeof MaterialCommunityIcons.glyphMap }
  | { lib: 'fa6'; name: keyof typeof FontAwesome6.glyphMap };

const CATEGORIES: { label: string; icon: IconDef }[] = [
  { label: 'Tops',        icon: { lib: 'mci', name: 'tshirt-crew-outline' } },
  { label: 'Pants',       icon: { lib: 'mci', name: 'underwear-outline' } },
  { label: 'Shorts',      icon: { lib: 'mci', name: 'underwear-outline' } },
  { label: 'Dresses',     icon: { lib: 'fa6', name: 'person-dress' } },
  { label: 'Skirts',      icon: { lib: 'fa6', name: 'person-dress' } },
  { label: 'Jackets',     icon: { lib: 'mci', name: 'account-tie-outline' } },
  { label: 'Sweaters',    icon: { lib: 'mci', name: 'tshirt-crew-outline' } },
  { label: 'Shoes',       icon: { lib: 'mci', name: 'shoe-sneaker' } },
  { label: 'Accessories', icon: { lib: 'ion', name: 'bag-handle-outline' } },
  { label: 'Other',       icon: { lib: 'ion', name: 'apps-outline' } },
];

function CategoryIcon({ icon, color }: { icon: IconDef; color: string }) {
  if (icon.lib === 'mci') {
    return <MaterialCommunityIcons name={icon.name} size={30} color={color} />;
  }
  if (icon.lib === 'fa6') {
    return <FontAwesome6 name={icon.name} size={28} color={color} />;
  }
  return <Ionicons name={icon.name} size={30} color={color} />;
}

interface CategoryPickerModalProps {
  visible: boolean;
  imageUri: string | null;
  uploading: boolean;
  onConfirm: (category: string, name?: string, description?: string) => void;
  onCancel: () => void;
}

export default function CategoryPickerModal({
  visible,
  imageUri,
  uploading,
  onConfirm,
  onCancel,
}: CategoryPickerModalProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [selected, setSelected] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [itemName, setItemName] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const inputRef = useRef<TextInput>(null);
  const descriptionRef = useRef<TextInput>(null);

  const handleCategoryNext = () => {
    if (!selected) return;
    setStep(2);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleSave = () => {
    if (!selected) return;
    onConfirm(selected, itemName.trim() || undefined, itemDescription.trim() || undefined);
  };

  const handleSkip = () => {
    if (!selected) return;
    onConfirm(selected, undefined, undefined);
  };

  const handleBack = () => {
    setStep(1);
    setItemName('');
    setItemDescription('');
  };

  const handleCancel = () => {
    setSelected(null);
    setStep(1);
    setItemName('');
    setItemDescription('');
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Image banner — show full image */}
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.banner} resizeMode="contain" />
        ) : (
          <View style={[styles.banner, styles.bannerPlaceholder]} />
        )}

        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          {step === 1 ? (
            /* ── Step 1: Category picker ── */
            <>
              <ScrollView
                contentContainerStyle={styles.scroll}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.headerRow}>
                  <View style={styles.headerText}>
                    <Text style={styles.heading}>What type is this?</Text>
                    <Text style={styles.sub}>Select a category for this item.</Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleCancel}
                    style={styles.closeBtn}
                    activeOpacity={0.7}
                    disabled={uploading}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={18} color={theme.darkGrey} />
                  </TouchableOpacity>
                </View>

                <View style={styles.grid}>
                  {CATEGORIES.map((cat) => {
                    const active = selected === cat.label;
                    return (
                      <TouchableOpacity
                        key={cat.label}
                        style={[styles.card, active && styles.cardActive]}
                        onPress={() => setSelected(cat.label)}
                        activeOpacity={0.75}
                        disabled={uploading}
                      >
                        <View style={[styles.check, active && styles.checkVisible]}>
                          <Ionicons name="checkmark" size={10} color={theme.textOnPrimary} />
                        </View>
                        <CategoryIcon
                          icon={cat.icon}
                          color={active ? theme.primary : theme.darkGrey}
                        />
                        <Text style={[styles.cardLabel, active && styles.cardLabelActive]}>
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={[styles.addBtn, (!selected || uploading) && styles.addBtnDisabled]}
                  onPress={handleCategoryNext}
                  activeOpacity={0.85}
                  disabled={!selected || uploading}
                >
                  <Text style={styles.addBtnText}>
                    {selected ? 'Continue' : 'Select a Category'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            /* ── Step 2: Name the item ── */
            <>
              <ScrollView
                contentContainerStyle={styles.scroll}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.headerRow}>
                  <TouchableOpacity
                    onPress={handleBack}
                    style={styles.closeBtn}
                    activeOpacity={0.7}
                    disabled={uploading}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="chevron-back" size={18} color={theme.darkGrey} />
                  </TouchableOpacity>
                  <View style={[styles.headerText, { paddingRight: 0, paddingLeft: 12 }]}>
                    <Text style={styles.heading}>Name this item</Text>
                    <Text style={styles.sub}>Optional — you can always skip.</Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleCancel}
                    style={styles.closeBtn}
                    activeOpacity={0.7}
                    disabled={uploading}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={18} color={theme.darkGrey} />
                  </TouchableOpacity>
                </View>

                {/* Category badge */}
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>{selected}</Text>
                </View>

                {/* Name input */}
                <TextInput
                  ref={inputRef}
                  style={styles.nameInput}
                  placeholder="e.g. Blue linen shirt"
                  placeholderTextColor={theme.darkGrey}
                  value={itemName}
                  onChangeText={setItemName}
                  maxLength={60}
                  returnKeyType="next"
                  onSubmitEditing={() => descriptionRef.current?.focus()}
                  editable={!uploading}
                />

                {/* Description input */}
                <Text style={styles.descLabel}>Description</Text>
                <TextInput
                  ref={descriptionRef}
                  style={[styles.nameInput, styles.descInput]}
                  placeholder="e.g. Slightly oversized fit, great for layering"
                  placeholderTextColor={theme.darkGrey}
                  value={itemDescription}
                  onChangeText={setItemDescription}
                  maxLength={200}
                  returnKeyType="done"
                  onSubmitEditing={handleSave}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!uploading}
                />
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={[styles.addBtn, uploading && styles.addBtnDisabled]}
                  onPress={handleSave}
                  activeOpacity={0.85}
                  disabled={uploading}
                >
                  {uploading ? (
                    <ActivityIndicator color={theme.textOnPrimary} size="small" />
                  ) : (
                    <Text style={styles.addBtnText}>Add to Closet</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSkip}
                  activeOpacity={0.7}
                  disabled={uploading}
                  style={styles.skipBtn}
                >
                  <Text style={styles.skipText}>Skip</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.background,
  },
  banner: {
    width: SCREEN_WIDTH,
    height: 260,
    backgroundColor: theme.textPrimary,
  },
  bannerPlaceholder: {
    backgroundColor: theme.backgroundMuted,
  },
  sheet: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: layout.marginHorizontal,
    paddingTop: 22,
    paddingBottom: layout.marginBottom,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  heading: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: theme.textPrimary,
    marginBottom: 3,
  },
  sub: {
    fontSize: 12,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.backgroundMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: layout.gridGap,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    backgroundColor: theme.backgroundMuted,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cardActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  check: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0,
  },
  checkVisible: {
    opacity: 1,
  },
  cardLabel: {
    fontSize: 12,
    fontFamily: fonts.bold,
    color: theme.darkGrey,
    marginTop: 8,
    textAlign: 'center',
  },
  cardLabelActive: {
    color: theme.primary,
  },
  footer: {
    paddingHorizontal: layout.marginHorizontal,
    paddingBottom: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.backgroundMuted,
  },
  addBtn: {
    backgroundColor: theme.primary,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  addBtnDisabled: {
    backgroundColor: theme.darkGrey,
    borderBottomColor: theme.textPrimary,
  },
  addBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
    letterSpacing: 0.2,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: theme.primary,
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginBottom: 20,
  },
  categoryBadgeText: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  nameInput: {
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    fontFamily: fonts.regular,
    color: theme.textPrimary,
    backgroundColor: theme.backgroundMuted,
  },
  skipBtn: {
    alignItems: 'center',
    paddingTop: 14,
  },
  skipText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
  },
  descLabel: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: theme.darkGrey,
    marginTop: 16,
    marginBottom: 8,
  },
  descInput: {
    height: 90,
    paddingTop: 14,
  },
});
