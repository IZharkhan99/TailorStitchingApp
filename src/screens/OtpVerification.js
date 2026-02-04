import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StyleSheet,
  Keyboard,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import {
  getAuth,
  PhoneAuthProvider,
  signInWithCredential,
} from 'firebase/auth';
import { db } from '../Firebase/FirebaseConfig';
import { doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';
import formatDateTime from '../Components/formateDateTime';
import { saveUserSession } from '../Components/saveUserSession';
import { useAuth } from '../ContextAPI/AuthProvider';
import { useLocation } from '../Components/useLocation';
import { initOneSignalUser, getOneSignalData } from '../Components/OneSignalHelper';
import { useTheme } from '../ContextAPI/ThemeProvider';

const OtpVerification = ({ navigation, route }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#bbbbbb' : '#777777',
    highlightCard: isDark ? '#1A2A3A' : '#E0F7FF',
    modalBg: isDark ? '#1E1E1E' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#eee',
    iconTint: '#1e90ff',
  };

  const length = 6;
  const [otp, setOtp] = useState([]);
  const [error, setError] = useState('');
  const [isGenerating, setIsGenerating] = useState(true);
  const [isOneSignalReady, setIsOneSignalReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputs = useRef([]);
  const { UsersInfo } = route.params;
  const { login } = useAuth();
  const { location, locationReady } = useLocation();

  // 🔹 On mount
  useEffect(() => {
    console.log('📍 OtpVerification mounted for:', UsersInfo);

    // Start OTP generation
    getOTP();

    // Initialize OneSignal user
    initOneSignal();

  }, []);

  // 🔹 Initialize OneSignal
  const initOneSignal = async () => {
    try {
      const result = await initOneSignalUser(UsersInfo?.Phone);
      if (result?.oneSignalId) {
        console.log('✅ OneSignal ready:', result);
      } else {
        console.warn('⚠️ OneSignal IDs not yet ready');
      }
      setIsOneSignalReady(true);
    } catch (e) {
      console.error('❌ OneSignal init failed:', e);
      setIsOneSignalReady(true); // let app continue anyway
    }
  };

  // 🔹 Generate OTP (simulated)
  const getOTP = async () => {
    const otp = await generateOtpWithDelay();
    const otpArray = otp.split('');
    setOtp(otpArray);
    console.log('✅ OTP Generated:', otp);
  };

  const generateOtpWithDelay = async () => {
    return new Promise((resolve) => {
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const delay = Math.floor(2000 + Math.random() * 2000);
      setTimeout(() => resolve(otp), delay);
    });
  };

  // 🔹 Loader control — wait for all
  useEffect(() => {
    if (locationReady && isOneSignalReady && otp.length > 0) {
      setIsGenerating(false);
    }
  }, [locationReady, isOneSignalReady, otp]);

  // 🔹 OTP input change
  const handleChange = (text, index) => {
    if (/^\d$/.test(text)) {
      const newOtp = [...otp];
      newOtp[index] = text;
      setOtp(newOtp);
      setError('');
      if (index < length - 1) inputs.current[index + 1].focus();
      else Keyboard.dismiss();
    } else if (text === '') {
      const newOtp = [...otp];
      newOtp[index] = '';
      setOtp(newOtp);
    }
  };

  // 🔹 Verify OTP (and handle OneSignal + Firestore)
  const handleVerify = async () => {
    const { oneSignalId, pushToken } = getOneSignalData();
    console.log('📦 OneSignal Data:', { oneSignalId, pushToken });
    console.log('📍 Location Data:', location);

    setIsLoading(true);

    // Here you can plug in actual OTP check if needed
    const enteredCode = otp.join('');
    if (enteredCode.length < length) {
      setError('Please enter the complete OTP');
      setIsLoading(false);
      return;
    }

    try {
      const userRef = doc(db, 'UsersData', UsersInfo.Phone);

      if (UsersInfo.Mode === 'changePass') {
        await updateDoc(userRef, {
          Password: UsersInfo.Password,
        });

        await saveUserSession({
          phone: UsersInfo.Phone,
          role: UsersInfo.Role,
        });

        await login({ phone: UsersInfo.Phone, role: UsersInfo.Role });
        //Alert.alert('Success', 'Password updated successfully!');
      }
      else if (UsersInfo.Mode === 'register') {
        //     // Calculate Expiration Date (2 months from now)
        const now = new Date();
        const expiredDate = new Date(now);
        expiredDate.setMonth(expiredDate.getMonth() + 2);

        //     // Helper to format date as DD/MM/YYYY h:mm A
        const formatExpiredDate = (date) => {
          const day = String(date.getDate()).padStart(2, '0');
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const year = date.getFullYear();
          let hours = date.getHours();
          const minutes = String(date.getMinutes()).padStart(2, '0');
          const ampm = hours >= 12 ? 'PM' : 'AM';
          hours = hours % 12;
          hours = hours ? hours : 12;
          return `${day}/${month}/${year} ${hours}:${minutes} ${ampm}`;
        };

        //     // New registration
        let userDoc = {
          uid: UsersInfo.Phone,
          Name: UsersInfo.Name,
          Phone: UsersInfo.Phone,
          Password: UsersInfo.Password,
          Image: '',
          Address: UsersInfo.Address,
          Location: {
            latitude: location?.latitude ?? 0,
            longitude: location?.longitude ?? 0,
            timestamp: location?.timestamp
              ? new Date(location.timestamp).toLocaleString()
              : 0,
          },
          Role: UsersInfo.Role,
          createdAt: formatDateTime(),
          ExpiredOn: formatExpiredDate(expiredDate),
          OneSignalId: oneSignalId || null,
          PushToken: pushToken || null,
        };

        if (UsersInfo.Role === 'Tailor') {
          userDoc = {
            ...userDoc,
            profilePicture: false,
            costList: false,
            garmentsFeature: false,
            measurementFeature: false,
            Ratings: [],
          };
        }

        await setDoc(userRef, userDoc);

        await saveUserSession({
          phone: userDoc.Phone,
          role: userDoc.Role,
        });

        await login({ phone: userDoc.Phone, role: userDoc.Role });
        //Alert.alert('Success', 'Registration completed!');
      }
      else {
        Alert.alert('Error', 'Invalid mode provided.');
      }

      setIsLoading(false);
    } catch (error) {
      console.error('❌ OTP verification failed:', error);
      setIsLoading(false);
      Alert.alert('Error', 'Something went wrong. Try again.');
    }
  };

  // 🔹 Unified Loader for all (OTP + OneSignal + Location)
  if (isGenerating) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.iconTint} />
        <Text style={[styles.loaderText, { color: colors.text }]}>Generating OTP . . .</Text>
      </View>
    );
  }

  // 🔹 Main Screen
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.innerContainer}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <Image source={require('../Resource/sewing-machine.png')} style={{ width: 100, height: 100, tintColor: colors.iconTint }} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Verify OTP</Text>
        <Text style={[styles.subtitle, { color: colors.subText }]}>
          Enter the 6-digit code sent to {UsersInfo.Phone}
        </Text>

        <View style={styles.otpContainer}>
          {otp.map((digit, index) => (
            <TextInput
              key={index}
              ref={(ref) => (inputs.current[index] = ref)}
              style={[
                styles.otpInput,
                error && styles.inputError,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text
                }
              ]}
              keyboardType="number-pad"
              maxLength={1}
              value={digit}
              placeholderTextColor={colors.placeholder}
              onChangeText={(text) => handleChange(text, index)}
              onKeyPress={({ nativeEvent }) => {
                if (
                  nativeEvent.key === 'Backspace' &&
                  otp[index] === '' &&
                  index > 0
                ) {
                  inputs.current[index - 1].focus();
                }
              }}
              editable={false}
              selectTextOnFocus={false}
            />
          ))}
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <TouchableOpacity style={styles.button} onPress={handleVerify}>
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Verify</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default OtpVerification;

// ✅ STYLES
const styles = StyleSheet.create({
  container: { flex: 1 },
  innerContainer: { paddingHorizontal: 20, paddingTop: 100 },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    marginBottom: 30,
    textAlign: 'center',
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  otpInput: {
    width: 45,
    height: 50,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 20,
    borderRadius: 8,
  },
  inputError: { borderColor: 'red' },
  errorText: {
    color: 'red',
    marginBottom: 15,
    textAlign: 'center',
    fontSize: 14,
  },
  button: {
    backgroundColor: '#007bff',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },

  // 🔹 Loader styles
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loaderText: { marginTop: 10, fontSize: 16 },
  loaderSubText: { marginTop: 6, fontSize: 14 },
});