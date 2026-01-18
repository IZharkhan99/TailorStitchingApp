import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Image,
  SafeAreaView,
  Dimensions,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Modal,
  Animated,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { doc, getDocFromCache, getDocFromServer } from 'firebase/firestore';
import { db } from '../Firebase/FirebaseConfig';

import normalizePhone from '../Components/normalizePhone';
import { useTheme } from '../ContextAPI/ThemeProvider';

// --- Constants & Utilities ---
const { width } = Dimensions.get('window');

const Steps = {
  PHONE_INPUT: 'phone_input',
  NEW_PASSWORD: 'new_password',
};

const Logger = {
  info: (msg, data) => console.log(`[INFO] ${msg}`, data || ''),
  error: (msg, error) => console.error(`[ERROR] ${msg}`, error || ''),
};

// --- Custom Components (Adapted from Reference) ---

// 1. Polished Feedback Modal
const FeedbackModal = ({ visible, title, message, type = 'error', onClose, themeColors }) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }).start();
    } else {
      scaleAnim.setValue(0);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Animated.View style={[styles.modalContent, { backgroundColor: themeColors.modalBg, transform: [{ scale: scaleAnim }] }]}>
          <Text style={[styles.modalTitle, { color: type === 'error' ? themeColors.error : themeColors.primary }]}>
            {title}
          </Text>
          <Text style={[styles.modalMessage, { color: themeColors.text }]}>{message}</Text>
          <TouchableOpacity style={[styles.modalButton, { backgroundColor: themeColors.primary }]} onPress={onClose}>
            <Text style={styles.modalButtonText}>OK</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
};

// 2. Reusable Input Field
const CustomInput = ({ label, value, onChangeText, error, placeholder, secureTextEntry, toggleSecure, isSecure, colors, ...props }) => (
  <View style={styles.inputWrapper}>
    {label && <Text style={[styles.label, { color: colors.text }]}>{label}</Text>}
    <View style={styles.inputContainer}>
      <TextInput
        style={[
          styles.input,
          { backgroundColor: colors.inputBg, color: colors.text, borderColor: error ? colors.error : colors.border },
        ]}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        {...props}
      />
      {toggleSecure && (
        <TouchableOpacity onPress={toggleSecure} style={styles.eyeIcon}>
          <Text style={{ fontSize: 18 }}>{isSecure ? '👁️' : '🙈'}</Text>
        </TouchableOpacity>
      )}
    </View>
    {error ? <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text> : null}
  </View>
);

// --- Main Component ---
const ForgotPassword = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Theme Colors Memoized
  const colors = useMemo(() => ({
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#bbbbbb' : '#777777',
    modalBg: isDark ? '#252525' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : '#999999',
    border: isDark ? '#333333' : '#e0e0e0',
    primary: '#1e90ff',
    error: '#ff4d4d',
  }), [isDark]);

  // State Management
  const [state, setState] = useState({
    phoneNumber: '',
    password: '',
    confirmPassword: '',
    step: Steps.PHONE_INPUT,
    isLoading: false,
    showPassword: false,
    showConfirmPassword: false,
    userData: null,
  });

  const [errors, setErrors] = useState({ phone: '', pass: '', confirm: '' });
  const [modal, setModal] = useState({ visible: false, title: '', message: '', type: 'info' });

  const updateState = (key, value) => setState(prev => ({ ...prev, [key]: value }));
  const showAlert = (title, message, type = 'error') => setModal({ visible: true, title, message, type });

  // Helper: Offline First Fetch
  const fetchUserDocument = async (formattedPhone) => {
    const userDocRef = doc(db, 'UsersData', formattedPhone);
    try {
      Logger.info('Attempting fetch from cache...');
      const docSnap = await getDocFromCache(userDocRef);
      if (docSnap.exists()) return docSnap;
    } catch (e) {
      Logger.info('Cache miss, switching to server...');
    }

    try {
      return await getDocFromServer(userDocRef);
    } catch (e) {
      Logger.error('Server fetch failed', e);
      throw e;
    }
  };

  // Handler: Verify Phone Number
  const handleNext = async () => {
    setErrors({ phone: '', pass: '', confirm: '' });
    
    if (!state.phoneNumber) return setErrors(p => ({ ...p, phone: 'Phone number is required.' }));
    
    const phoneRegex = /^(\+?[0-9]{1,4})?[\s.-]?[0-9]{3}[\s.-]?[0-9]{3}[\s.-]?[0-9]{4}$/;
    if (!phoneRegex.test(state.phoneNumber)) return setErrors(p => ({ ...p, phone: 'Invalid phone format.' }));

    updateState('isLoading', true);
    const formattedPhone = normalizePhone(state.phoneNumber);

    try {
      const userSnap = await fetchUserDocument(formattedPhone);

      if (userSnap.exists()) {
        updateState('userData', userSnap.data());
        updateState('step', Steps.NEW_PASSWORD);
      } else {
        showAlert('User Not Found', 'This phone number is not registered.');
      }
    } catch (error) {
      showAlert('Connection Error', 'Could not verify details. Please check connection.');
    } finally {
      updateState('isLoading', false);
    }
  };

  // Handler: Submit Change
  const handleChangePassword = async () => {
    setErrors({ phone: '', pass: '', confirm: '' });

    if (!state.password) return setErrors(p => ({ ...p, pass: 'Password is required.' }));
    if (state.password.length < 6) return setErrors(p => ({ ...p, pass: 'Min 6 characters required.' }));
    if (state.password !== state.confirmPassword) return setErrors(p => ({ ...p, confirm: 'Passwords do not match.' }));

    const netState = await NetInfo.fetch();
    if (!netState.isConnected) return showAlert('No Internet', 'Internet is required to proceed.');

    updateState('isLoading', true);

    try {
      const formattedPhone = normalizePhone(state.phoneNumber);
      const UsersInfo = {
        Phone: formattedPhone,
        Role: state.userData?.Role,
        Password: state.password,
        Mode: 'changePass',
      };

      // Mock Verification ID preserved from original logic
      const mockVerificationId = 'STATIC_VERIFICATION_ID';
      
      Logger.info('Navigating to OTP', UsersInfo);
      
      navigation.navigate('OtpVerification', {
        VerificationId: mockVerificationId,
        UsersInfo,
      });
    } catch (error) {
      Logger.error('Navigation Error', error);
      showAlert('Error', 'Failed to initiate password change.');
    } finally {
      updateState('isLoading', false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoContainer}>
            <Image
              source={require('../Resource/sewing-machine.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={[styles.title, { color: colors.text }]}>
              {state.step === Steps.NEW_PASSWORD ? 'Reset Password' : 'Forgot Password'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.subText }]}>
              {state.step === Steps.NEW_PASSWORD
                ? 'Enter your new password below.'
                : 'Enter your registered phone number to continue.'}
            </Text>
          </View>

          <View style={styles.formContainer}>
            {state.step === Steps.PHONE_INPUT && (
              <CustomInput
                label="Phone Number"
                placeholder="Enter your phone number"
                value={state.phoneNumber}
                onChangeText={(text) => {
                  updateState('phoneNumber', text);
                  setErrors(p => ({ ...p, phone: '' }));
                }}
                keyboardType="phone-pad"
                colors={colors}
                error={errors.phone}
                editable={!state.isLoading}
              />
            )}

            {state.step === Steps.NEW_PASSWORD && (
              <View style={styles.animContainer}>
                <CustomInput
                  label="New Password"
                  placeholder="Enter new password"
                  value={state.password}
                  onChangeText={(text) => {
                    updateState('password', text);
                    setErrors(p => ({ ...p, pass: '' }));
                  }}
                  secureTextEntry={!state.showPassword}
                  toggleSecure={() => updateState('showPassword', !state.showPassword)}
                  isSecure={!state.showPassword}
                  colors={colors}
                  error={errors.pass}
                  editable={!state.isLoading}
                />

                <CustomInput
                  label="Confirm Password"
                  placeholder="Confirm new password"
                  value={state.confirmPassword}
                  onChangeText={(text) => {
                    updateState('confirmPassword', text);
                    setErrors(p => ({ ...p, confirm: '' }));
                  }}
                  secureTextEntry={!state.showConfirmPassword}
                  toggleSecure={() => updateState('showConfirmPassword', !state.showConfirmPassword)}
                  isSecure={!state.showConfirmPassword}
                  colors={colors}
                  error={errors.confirm}
                  editable={!state.isLoading}
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary }]}
              onPress={state.step === Steps.PHONE_INPUT ? handleNext : handleChangePassword}
              disabled={state.isLoading}
            >
              {state.isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>
                  {state.step === Steps.PHONE_INPUT ? 'Next' : 'Change Password'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <FeedbackModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        type={modal.type}
        onClose={() => setModal(p => ({ ...p, visible: false }))}
        themeColors={colors}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
    marginTop: 20,
  },
  logo: {
    width: width * 0.25,
    height: width * 0.25,
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 20,
  },
  formContainer: {
    width: '90%',
    maxWidth: 400,
  },
  inputWrapper: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginLeft: 4,
  },
  inputContainer: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    height: 55,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 15,
    fontSize: 16,
  },
  eyeIcon: {
    position: 'absolute',
    right: 15,
    padding: 5,
  },
  errorText: {
    fontSize: 12,
    marginTop: 5,
    marginLeft: 5,
  },
  primaryButton: {
    height: 55,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  animContainer: {
    width: '100%',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  modalContent: {
    width: '85%',
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  modalMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
    opacity: 0.8,
  },
  modalButton: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
  },
  modalButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});

export default ForgotPassword;