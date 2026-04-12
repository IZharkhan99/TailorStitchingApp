import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  ActivityIndicator,
  Modal,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  SafeAreaView,
  StatusBar
} from 'react-native';
import { getProfile, updateProfile } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { getUserSession } from '../Components/getUserSession';
import uploadImageToSupabase from '../Supabase/uploadImageToSupabase';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

export default function EditProfile({ navigation }) {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  const [formState, setFormState] = useState({
    image: '',
    name: '',
    phone: '',
    address: '',
  });

  // Split loading states to prevent shared loaders
  const [imageLoading, setImageLoading] = useState(false);
  const [updateLoading, setUpdateLoading] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [modalData, setModalData] = useState({ visible: false, title: '', message: '', type: 'info' });

  // UI State for focus effects
  const [focusedField, setFocusedField] = useState(null);

  useEffect(() => {
    fetchUserData();
  }, []);

  // --- Cache-First Strategy ---
  const fetchUserData = async () => {
    try {
      const session = await getUserSession();
      if (!session?.phone) return;

      const uniquePhone = session.phone;
      const userData = await getProfile(uniquePhone);

      if (userData) {
        setFormState({
          name: userData.name || '',
          phone: userData.phone || uniquePhone,
          address: userData.address || '',
          image: userData.image_url || '',
        });
      } else {
        setFormState(prev => ({ ...prev, phone: uniquePhone }));
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      showAlert(t('Error'), t('Failed to load profile data.'), 'error');
    } finally {
      setInitialLoading(false);
    }
  };

  const handleImageUpload = async () => {
    try {
      const session = await getUserSession();
      setImageLoading(true);

      const result = await uploadImageToSupabase(session.phone, 'profile_images');

      if (!result || result.didCancel) {
        return;
      }

      if (result[0]?.publicUrl) {
        const publicUrl = result[0].publicUrl;
        setFormState(prev => ({ ...prev, image: publicUrl }));
        await updateProfile(session.phone, { image_url: publicUrl });
      } else {
        throw new Error('Upload failed');
      }
    } catch (error) {
      console.error('Image Upload Error:', error);
      showAlert(t('Upload Failed'), t('Could not upload image. Please check your connection.'), 'error');
    } finally {
      setImageLoading(false);
    }
  };

  const handleProfileUpdate = async () => {
    if (!formState.name.trim() || !formState.address.trim()) {
      showAlert(t('Validation'), t('Name and Address cannot be empty.'), 'warning');
      return;
    }

    try {
      setUpdateLoading(true);
      const session = await getUserSession();
      
      await updateProfile(session.phone, {
        name: formState.name,
        address: formState.address
      });

      showAlert(t('Success'), t('Profile updated successfully!'), 'success');
    } catch (error) {
      console.error('Update Error:', error);
      showAlert(t('Error'), t('Could not update profile. Please try again.'), 'error');
    } finally {
      setUpdateLoading(false);
    }
  };

  // --- UI Helpers ---
  const showAlert = (title, message, type = 'info') => {
    setModalData({ visible: true, title, message, type });
  };

  const closeModal = () => {
    setModalData(prev => ({ ...prev, visible: false }));
    if (modalData.type === 'success') {
      navigation.goBack();
    }
  };

  if (initialLoading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >


          {/* Profile Image Section */}
          <View style={styles.profileSection}>
            <View style={[styles.avatarWrapper, { shadowColor: colors.primary }]}>
              <TouchableOpacity
                style={[styles.avatarContainer, { borderColor: colors.card, backgroundColor: colors.card }]}
                disabled={imageLoading || updateLoading}
                activeOpacity={0.8}
              >
                {imageLoading ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Image
                    source={formState.image ? { uri: formState.image } : require('../Resource/profile_fill.png')}
                    style={styles.avatar}
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.editBadge, { backgroundColor: colors.primary, borderColor: colors.card }]}
                onPress={handleImageUpload}
                disabled={imageLoading || updateLoading}
              >
                <Image
                  source={require('../Resource/edit.png')}
                  style={[styles.editIcon, { tintColor: '#FFFFFF' }]}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Form Fields */}
          <View style={styles.formContainer}>

            {/* Name Input */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Full Name</Text>
              <View style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: focusedField === 'name' ? colors.primary : colors.border,
                  shadowColor: colors.shadow
                }
              ]}>
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  value={formState.name}
                  onChangeText={(t) => setFormState(prev => ({ ...prev, name: t }))}
                  placeholder="Enter your full name"
                  placeholderTextColor={colors.placeholder}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
            </View>

            {/* Phone Input (Read Only) */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Phone Number</Text>
              <View style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.disabled,
                  borderColor: colors.border,
                }
              ]}>
                <TextInput
                  style={[styles.input, { color: colors.subText }]} // Muted text color
                  value={formState.phone}
                  editable={false}
                />
                <View style={styles.lockIconContainer}>
                  <Text style={{ fontSize: 12, color: colors.subText, fontWeight: '600' }}>LOCKED</Text>
                </View>
              </View>
              <Text style={[styles.helperText, { color: colors.subText }]}>
                Phone number cannot be changed.
              </Text>
            </View>

            {/* Address Input */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Address</Text>
              <View style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: focusedField === 'address' ? colors.primary : colors.border,
                  shadowColor: colors.shadow,
                  minHeight: 120,
                  alignItems: 'flex-start'
                }
              ]}>
                <TextInput
                  style={[styles.input, { color: colors.text, height: '100%', textAlignVertical: 'top', paddingTop: 12 }]}
                  value={formState.address}
                  onChangeText={(t) => setFormState(prev => ({ ...prev, address: t }))}
                  placeholder="Enter your full address"
                  placeholderTextColor={colors.placeholder}
                  multiline
                  onFocus={() => setFocusedField('address')}
                  onBlur={() => setFocusedField(null)}
                />
              </View>
            </View>

          </View>

          <View>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
              onPress={handleProfileUpdate}
              disabled={imageLoading || updateLoading}
              activeOpacity={0.8}
            >
              {updateLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryButtonText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* Custom Alert Modal */}
      <Modal
        visible={modalData.visible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.modalIndicator, { backgroundColor: modalData.type === 'error' ? colors.danger : colors.primary }]} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {modalData.title}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {modalData.message}
            </Text>

            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.border }]}
              onPress={closeModal}
            >
              <Text style={[styles.modalButtonText, { color: colors.text }]}>{t('Close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: 24, paddingBottom: 40 },

  // Profile Section
  profileSection: { alignItems: 'center', marginBottom: 32, marginTop: 20 },
  avatarWrapper: {
    position: 'relative',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  avatarContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  editBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    elevation: 4,
  },
  editIcon: { width: 16, height: 16 },

  // Form
  formContainer: { marginBottom: 24 },
  inputGroup: { marginBottom: 24 },
  label: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    opacity: 0.8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    minHeight: 56,
    // Subtle shadow for depth
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    paddingVertical: 10,
  },
  lockIconContainer: {
    marginLeft: 10,
    opacity: 0.7,
  },
  helperText: {
    fontSize: 12,
    marginTop: 6,
    marginLeft: 4,
  },

  // Footer / Button

  primaryButton: {
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  modalIndicator: {
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 28,
    lineHeight: 24,
    opacity: 0.8,
  },
  modalButton: {
    paddingVertical: 14,
    width: '100%',
    borderRadius: 14,
    alignItems: 'center',
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
});