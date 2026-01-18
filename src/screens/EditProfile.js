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
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  doc,
  updateDoc,
  getDocFromCache,
  getDocFromServer,
  getDoc
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import uploadImageToSupabase from '../Supabase/uploadImageToSupabase';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

export default function EditProfile({ navigation }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Unified Color Palette based on Reference
  const colors = useMemo(() => ({
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    primary: '#007AFF', // Professional Blue
    danger: '#FF3B30',
    success: '#34C759',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    shadow: isDark ? '#000000' : '#8898AA',
    disabled: isDark ? '#333333' : '#E0E0E0',
  }), [isDark]);

  const [formState, setFormState] = useState({
    image: '',
    name: '',
    phone: '',
    address: '',
  });
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [modalData, setModalData] = useState({ visible: false, title: '', message: '', type: 'info' });

  useEffect(() => {
    fetchUserData();
  }, []);

  // --- FIREBASE: Cache-First Strategy ---
  const fetchUserData = async () => {
    try {
      const session = await getUserSession();
      if (!session?.phone) return;

      const uniquePhone = session.phone;
      const db = getFirestore();
      const userDocRef = doc(db, 'UsersData', uniquePhone);

      let userData = null;

      // 1. Attempt Cache
      try {
        const cacheSnap = await getDocFromCache(userDocRef);
        if (cacheSnap.exists()) {
          userData = cacheSnap.data();
        } else {
          throw new Error('Cache miss');
        }
      } catch (e) {
        // 2. Fallback to Server
        try {
          const serverSnap = await getDocFromServer(userDocRef);
          if (serverSnap.exists()) {
             userData = serverSnap.data();
          }
        } catch (serverError) {
           console.warn('Server fetch failed, trying default get', serverError);
           // 3. Final Fallback (Default SDK behavior)
           const finalSnap = await getDoc(userDocRef);
           if (finalSnap.exists()) userData = finalSnap.data();
        }
      }

      if (userData) {
        setFormState({
          name: userData.Name || '',
          phone: userData.Phone || uniquePhone,
          address: userData.Address || '',
          image: userData.Image || '',
        });
      } else {
        setFormState(prev => ({ ...prev, phone: uniquePhone }));
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      showAlert('Error', 'Failed to load profile data.', 'error');
    } finally {
      setInitialLoading(false);
    }
  };

  const handleImageUpload = async () => {
    try {
      const session = await getUserSession();
      setLoading(true);
      
      // Upload logic preserved
      const result = await uploadImageToSupabase(session.phone, session.role || 'User');
      
      if (result?.publicUrl) {
        // Optimistic Update
        setFormState(prev => ({ ...prev, image: result.publicUrl }));
        
        const db = getFirestore();
        const userDocRef = doc(db, 'UsersData', session.phone);
        await updateDoc(userDocRef, { Image: result.publicUrl });
      } else {
        throw new Error('Upload failed');
      }
    } catch (error) {
      console.error('Image Upload Error:', error);
      showAlert('Upload Failed', 'Could not upload image. Please check your connection.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileUpdate = async () => {
    if (!formState.name.trim() || !formState.address.trim()) {
      showAlert('Validation', 'Name and Address cannot be empty.', 'warning');
      return;
    }

    try {
      setLoading(true);
      const session = await getUserSession();
      const db = getFirestore();
      const userDocRef = doc(db, 'UsersData', session.phone);

      await updateDoc(userDocRef, {
        Name: formState.name,
        Address: formState.address,
        lastUpdated: new Date().toISOString(),
      });

      showAlert('Success', 'Profile updated successfully!', 'success');
    } catch (error) {
      console.error('Update Error:', error);
      showAlert('Error', 'Could not update profile. Please try again.', 'error');
    } finally {
      setLoading(false);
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
          <View style={styles.profileHeader}>
            <TouchableOpacity 
              style={[styles.avatarContainer, { borderColor: colors.border }]}
              onPress={handleImageUpload}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Image 
                  source={formState.image ? { uri: formState.image } : require('../Resource/profile_fill.png')} 
                  style={styles.avatar} 
                />
              )}
              <View style={[styles.editBadge, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
                 <Image 
                    source={require('../Resource/edit.png')} 
                    style={[styles.editIcon, { tintColor: colors.primary }]} 
                 />
              </View>
            </TouchableOpacity>
            <Text style={[styles.hintText, { color: colors.subText }]}>
              {loading ? 'Uploading...' : 'Tap to change photo'}
            </Text>
          </View>

          {/* Form Fields */}
          <View style={[styles.formContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
            
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Full Name</Text>
              <TextInput
                style={[styles.input, { 
                  backgroundColor: colors.inputBg, 
                  borderColor: colors.border, 
                  color: colors.text 
                }]}
                value={formState.name}
                onChangeText={(t) => setFormState(prev => ({ ...prev, name: t }))}
                placeholder="Enter your full name"
                placeholderTextColor={colors.placeholder}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Phone Number</Text>
              <TextInput
                style={[styles.input, { 
                  backgroundColor: colors.disabled, 
                  borderColor: colors.border, 
                  color: colors.subText 
                }]}
                value={formState.phone}
                editable={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Address</Text>
              <TextInput
                style={[styles.input, { 
                  backgroundColor: colors.inputBg, 
                  borderColor: colors.border, 
                  color: colors.text,
                  minHeight: 100,
                  paddingTop: 12
                }]}
                value={formState.address}
                onChangeText={(t) => setFormState(prev => ({ ...prev, address: t }))}
                placeholder="Enter your full address"
                placeholderTextColor={colors.placeholder}
                multiline
                textAlignVertical="top"
              />
            </View>

          </View>

          <TouchableOpacity 
            style={[styles.primaryButton, { backgroundColor: colors.primary }]}
            onPress={handleProfileUpdate}
            disabled={loading}
          >
            {loading ? (
               <ActivityIndicator color="#fff" />
            ) : (
               <Text style={styles.primaryButtonText}>Save Changes</Text>
            )}
          </TouchableOpacity>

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
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {modalData.title}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {modalData.message}
            </Text>
            
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: modalData.type === 'error' ? colors.danger : colors.primary }]}
              onPress={closeModal}
            >
              <Text style={styles.primaryButtonText}>OK</Text>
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
  scrollContent: { padding: 20 },
  
  // Profile Header
  profileHeader: { alignItems: 'center', marginBottom: 30 },
  avatarContainer: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  editIcon: { width: 16, height: 16 },
  hintText: { marginTop: 12, fontSize: 14 },

  // Form
  formContainer: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  inputGroup: { marginBottom: 20 },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginLeft: 2,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },

  // Buttons
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: width * 0.85,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  modalButton: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 10,
    minWidth: 120,
    alignItems: 'center',
  },
});