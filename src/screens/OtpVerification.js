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
import { registerUser, updatePassword } from '../Services/authService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import formatDateTime from '../Components/formateDateTime';
import { saveUserSession } from '../Components/saveUserSession';
import { useAuth } from '../ContextAPI/AuthProvider';
import { useLocation } from '../Components/useLocation';
import { useTheme } from '../ContextAPI/ThemeProvider';

const OtpVerification = ({ navigation, route }) => {
  const { theme, colors, isDark } = useTheme();

  const length = 6;
  const [otp, setOtp] = useState([]);
  const [error, setError] = useState('');
  const [isGenerating, setIsGenerating] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const inputs = useRef([]);
  const { UsersInfo } = route.params;
  const { login } = useAuth();
  const { location, locationReady } = useLocation();
  const { t } = useLanguage();

  // 🔹 On mount
  useEffect(() => {
    console.log('📍 OtpVerification mounted for:', UsersInfo);

    // Start OTP generation
    getOTP();
  }, []);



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
    if (locationReady && otp.length > 0) {
      setIsGenerating(false);
    }
  }, [locationReady, otp]);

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

  // 🔹 Verify OTP
  const handleVerify = async () => {
    console.log('📍 Location Data:', location);

    setIsLoading(true);

    const enteredCode = otp.join('');
    if (enteredCode.length < length) {
      setError(t('invalidOtp') || 'Please enter the complete OTP');
      setIsLoading(false);
      return;
    }

    try {
      if (UsersInfo.Mode === 'changePass') {
        await updatePassword(UsersInfo.Phone, UsersInfo.Password);

        await saveUserSession({
          phone: UsersInfo.Phone,
          role: UsersInfo.Role,
        });

        await login({ phone: UsersInfo.Phone, role: UsersInfo.Role });
      }
      else if (UsersInfo.Mode === 'register') {
        await registerUser({
          Phone: UsersInfo.Phone,
          Name: UsersInfo.Name,
          Address: UsersInfo.Address || '',
          Role: UsersInfo.Role,
          Password: UsersInfo.Password,
          Location: {
            latitude: location?.latitude ?? 0,
            longitude: location?.longitude ?? 0,
            timestamp: location?.timestamp ? new Date(location.timestamp).toLocaleString() : 0,
          },
        });

        await saveUserSession({
          phone: UsersInfo.Phone,
          role: UsersInfo.Role,
        });

        await login({ phone: UsersInfo.Phone, role: UsersInfo.Role });
      }
      else {
        Alert.alert(t('error') || 'Error', 'Invalid mode provided.');
      }

      setIsLoading(false);
    } catch (error) {
      console.error('❌ OTP verification failed:', error);
      setIsLoading(false);
      Alert.alert(t('error') || 'Error', String(error.message || 'Something went wrong. Try again.'));
    }
  };

  // 🔹 Unified Loader for all (OTP + Location)
  if (isGenerating) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loaderText, { color: colors.text }]}>Generating OTP . . .</Text>
      </View>
    );
  }

  // 🔹 Main Screen
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.innerContainer}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <Image source={require('../Resource/sewing-machine.png')} style={{ width: 100, height: 100, tintColor: colors.primary }} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{t('verifyOtp')}</Text>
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
            <Text style={styles.buttonText}>{t('verifyOtp')}</Text>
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