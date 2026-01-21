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
import { doc, getDoc, getDocFromCache, getDocFromServer } from 'firebase/firestore';
import { db } from '../Firebase/FirebaseConfig';

import { getUserSession } from '../Components/getUserSession';
import { saveUserSession } from '../Components/saveUserSession';
import { useAuth } from '../ContextAPI/AuthProvider';
import normalizePhone from '../Components/normalizePhone';
import { useTheme } from '../ContextAPI/ThemeProvider';

// --- Constants & Utilities ---
const { width } = Dimensions.get('window');

const LoginModes = {
  REGISTER: 'register',
  LOGIN: 'login',
  PHONE_INPUT: 'phone_input',
};

const Logger = {
  info: (msg, data) => console.log(`[INFO] ${msg}`, data || ''),
  error: (msg, error) => console.error(`[ERROR] ${msg}`, error || ''),
};

// --- Custom Components ---

// 1. Polished Feedback Modal (Replaces Alert.alert)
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
    <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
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

// 3. Role Toggle
const RoleToggle = ({ selectedRole, setSelectedRole, colors }) => (
  <View style={[styles.toggleContainer, { borderColor: colors.primary }]}>
    {['Tailor', 'Customer'].map((role) => (
      <TouchableOpacity
        key={role}
        style={[
          styles.toggleButton,
          { backgroundColor: selectedRole === role ? colors.primary : colors.card },
        ]}
        onPress={() => setSelectedRole(role)}
        activeOpacity={0.7}
      >
        <Text style={[styles.toggleText, { color: selectedRole === role ? '#fff' : colors.primary }]}>
          {role}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
);

// --- Main Component ---
const Login = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { setUser } = useAuth();

  // Theme Colors Memoized
  const colors = useMemo(() => ({
    background: isDark ? '#121212' : '#f5f5f5',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#333333',
    subText: isDark ? '#bbbbbb' : '#666666',
    modalBg: isDark ? '#252525' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : '#999999',
    border: isDark ? '#333333' : '#e0e0e0',
    primary: '#007bff',
    error: '#ff4d4d',
  }), [isDark]);

  // State
  const [state, setState] = useState({
    phoneNumber: '',
    password: '',
    name: '',
    address: '',
    selectedRole: 'Tailor',
    mode: LoginModes.PHONE_INPUT,
    isLoading: false,
    showPassword: false,
  });

  const [errors, setErrors] = useState({ phone: '', pass: '', name: '', address: '' });
  const [modal, setModal] = useState({ visible: false, title: '', message: '', type: 'info' });

  const updateState = (key, value) => setState(prev => ({ ...prev, [key]: value }));

  // Validation
  const validatePhone = (number) => /^(\+92|0)?3[0-9]{9}$/.test(number);

  // Modal Helper
  const showAlert = (title, message, type = 'error') => {
    setModal({ visible: true, title, message, type });
  };

  // Initial Session Check
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const session = await getUserSession();
        if (mounted && session?.phone) {
          updateState('phoneNumber', session.phone);
          updateState('mode', LoginModes.LOGIN);
        }
      } catch (e) {
        Logger.error('Session check failed', e);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // Firebase Helper: Offline First Pattern
  const fetchUserDocument = async (formattedPhone) => {
    const userDocRef = doc(db, 'UsersData', formattedPhone);
    try {
      // Try Cache First
      Logger.info('Attempting fetch from cache...');
      const docSnap = await getDocFromCache(userDocRef);
      if (docSnap.exists()) return docSnap;
    } catch (e) {
      Logger.info('Cache miss or error, switching to server...');
    }

    // Fallback to Server
    try {
      return await getDocFromServer(userDocRef);
    } catch (e) {
      Logger.error('Server fetch failed', e);
      throw e;
    }
  };

  const handleCheckPhone = async () => {
    setErrors({ phone: '', pass: '', name: '', address: '' });
    if (!state.phoneNumber) return setErrors(p => ({ ...p, phone: 'Phone number is required.' }));
    if (!validatePhone(state.phoneNumber)) return setErrors(p => ({ ...p, phone: 'Invalid phone number format.' }));

    updateState('isLoading', true);
    const formattedPhone = normalizePhone(state.phoneNumber);

    try {
      const userSnap = await fetchUserDocument(formattedPhone);

      if (userSnap.exists()) {
        updateState('mode', LoginModes.LOGIN);
        updateState('password', '');
      } else {
        updateState('mode', LoginModes.REGISTER);
        updateState('password', '');
        updateState('name', '');
        updateState('address', '');
        updateState('selectedRole', 'Tailor');
      }
    } catch (error) {
      showAlert('Connection Error', 'Could not verify phone number. Please check your internet.');
    } finally {
      updateState('isLoading', false);
    }
  };

  const handleSendOTP = async () => {
    const netState = await NetInfo.fetch();
    if (!netState.isConnected) {
      return showAlert('No Internet', 'Please check your internet connection.');
    }

    setErrors({ phone: '', pass: '', name: '', address: '' });

    // Validation for Registration Fields
    if (state.mode === LoginModes.REGISTER) {
      let hasError = false;
      if (!state.name.trim()) {
        setErrors(p => ({ ...p, name: 'Name is required.' }));
        hasError = true;
      }
      if (!state.address.trim()) {
        setErrors(p => ({ ...p, address: 'Address is required.' }));
        hasError = true;
      }
      if (hasError) return;
    }

    if (!state.password) return setErrors(p => ({ ...p, pass: 'Password is required.' }));
    if (state.password.length < 6) return setErrors(p => ({ ...p, pass: 'Password too short (min 6 chars).' }));

    const formattedPhone = normalizePhone(state.phoneNumber);
    updateState('isLoading', true);

    try {
      const UsersInfo = {
        Name: state.name,
        Phone: formattedPhone,
        Address: state.address,
        Role: state.selectedRole,
        Password: state.password,
        Mode: 'register',
      };
      navigation.navigate('OtpVerification', { UsersInfo });
    } catch (error) {
      Logger.error('OTP Init Error', error);
      showAlert('Error', 'Failed to initiate OTP. Try again.');
    } finally {
      updateState('isLoading', false);
    }
  };

  const handleLoginWithPassword = async () => {
    setErrors(p => ({ ...p, pass: '' }));
    if (!state.password) return setErrors(p => ({ ...p, pass: 'Password is required.' }));

    const formattedPhone = normalizePhone(state.phoneNumber);
    updateState('isLoading', true);

    try {
      const userSnap = await fetchUserDocument(formattedPhone);

      if (!userSnap.exists()) {
        showAlert('User Not Found', 'Please register first.');
        updateState('mode', LoginModes.REGISTER);
        updateState('password', '');
        return;
      }

      const userData = userSnap.data();
      // Note: In production, use hashed passwords. Comparing plaintext as per existing logic.
      if (userData.Password !== state.password) {
        showAlert('Login Failed', 'Incorrect password.');
        updateState('isLoading', false);
        return;
      }

      await saveUserSession({
        phone: formattedPhone,
        role: userData.Role,
      });

      setUser({ phone: formattedPhone, role: userData.Role });
    } catch (error) {
      Logger.error('Login Error', error);
      showAlert('Login Failed', 'Something went wrong. Please try again.');
    } finally {
      updateState('isLoading', false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, width: '100%' }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoContainer}>
            <Image
              source={require('../Resource/sewing-machine1.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={[styles.title, { color: colors.text }]}>STITCHING APP</Text>
            <Text style={[styles.subtitle, { color: colors.subText }]}>
              {state.mode === LoginModes.LOGIN
                ? 'Welcome back! Login to continue.'
                : state.mode === LoginModes.REGISTER
                  ? 'Join us! Create a new account.'
                  : 'Enter your phone number to get started.'}
            </Text>
          </View>

          <View style={styles.formContainer}>
            <CustomInput
              label="Phone Number"
              value={state.phoneNumber}
              onChangeText={(text) => {
                updateState('phoneNumber', text);
                updateState('mode', LoginModes.PHONE_INPUT);
                updateState('password', '');
                setErrors({ phone: '', pass: '', name: '', address: '' });
              }}
              placeholder="+92XXXXXXXXXX"
              keyboardType="phone-pad"
              editable={!state.isLoading}
              colors={colors}
              error={errors.phone}
            />

            {state.mode === LoginModes.PHONE_INPUT && (
              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                onPress={handleCheckPhone}
                disabled={state.isLoading}
              >
                {state.isLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Continue</Text>
                )}
              </TouchableOpacity>
            )}

            {(state.mode === LoginModes.LOGIN || state.mode === LoginModes.REGISTER) && (
              <View style={styles.animContainer}>

                {/* Registration Specific Fields */}
                {state.mode === LoginModes.REGISTER && (
                  <>
                    <CustomInput
                      label={state.selectedRole === 'Tailor' ? 'Shop Name / Full Name' : 'Full Name'}
                      value={state.name}
                      onChangeText={(text) => {
                        updateState('name', text);
                        setErrors(p => ({ ...p, name: '' }));
                      }}
                      placeholder={state.selectedRole === 'Tailor' ? 'Enter shop or full name' : 'Enter your full name'}
                      editable={!state.isLoading}
                      colors={colors}
                      error={errors.name}
                    />
                    <CustomInput
                      label="Address"
                      value={state.address}
                      onChangeText={(text) => {
                        updateState('address', text);
                        setErrors(p => ({ ...p, address: '' }));
                      }}
                      placeholder="Enter your address"
                      editable={!state.isLoading}
                      colors={colors}
                      error={errors.address}
                    />
                  </>
                )}

                <CustomInput
                  label="Password"
                  value={state.password}
                  onChangeText={(text) => {
                    updateState('password', text);
                    setErrors(p => ({ ...p, pass: '' }));
                  }}
                  placeholder="Enter your password"
                  secureTextEntry={!state.showPassword}
                  toggleSecure={() => updateState('showPassword', !state.showPassword)}
                  isSecure={!state.showPassword}
                  editable={!state.isLoading}
                  colors={colors}
                  error={errors.pass}
                />

                {state.mode === LoginModes.LOGIN && (
                  <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} style={styles.forgotPassContainer}>
                    <Text style={[styles.forgotPassword, { color: colors.primary }]}>Forgot Password?</Text>
                  </TouchableOpacity>
                )}

                {state.mode === LoginModes.REGISTER && (
                  <View style={{ marginTop: 15 }}>
                    <RoleToggle
                      selectedRole={state.selectedRole}
                      setSelectedRole={(role) => updateState('selectedRole', role)}
                      colors={colors}
                    />
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.primaryButton, { backgroundColor: colors.primary, marginTop: 20 }]}
                  onPress={state.mode === LoginModes.LOGIN ? handleLoginWithPassword : handleSendOTP}
                  disabled={state.isLoading}
                >
                  {state.isLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>
                      {state.mode === LoginModes.LOGIN ? 'Login' : 'Send OTP'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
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
    marginBottom: 30,
    marginTop: 20,
  },
  logo: {
    width: width * 0.28,
    height: width * 0.28,
    marginBottom: 15,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    textAlign: 'center',
    paddingHorizontal: 30,
  },
  formContainer: {
    width: '90%',
    maxWidth: 400,
  },
  inputWrapper: {
    marginBottom: 15,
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
    height: 50,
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
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
  forgotPassContainer: {
    alignSelf: 'flex-end',
    marginBottom: 10,
  },
  forgotPassword: {
    fontSize: 14,
    fontWeight: '600',
  },
  toggleContainer: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleText: {
    fontSize: 15,
    fontWeight: '600',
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
    width: '80%',
    padding: 20,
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
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
    opacity: 0.8,
  },
  modalButton: {
    paddingHorizontal: 30,
    paddingVertical: 10,
    borderRadius: 20,
  },
  modalButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default Login;