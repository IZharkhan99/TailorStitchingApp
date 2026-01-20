import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Switch,
  Modal,
  ScrollView,
  Alert,
  Dimensions,
  StatusBar,
  ActivityIndicator
} from 'react-native';
import {
  getFirestore,
  doc,
  getDocFromCache,
  getDocFromServer,
} from '@react-native-firebase/firestore';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../ContextAPI/AuthProvider';
import { useTheme } from '../ContextAPI/ThemeProvider';
import { getUserSession } from '../Components/getUserSession';

const { width } = Dimensions.get('window');

const icons = {
  profilePlaceholder: require('../Resource/profile_fill.png'),
};

export default function CustomerProfile({ navigation }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const { logout } = useAuth();

  // Modernized Color Palette (Matches Reference UI)
  const colors = {
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    highlightCard: isDark ? '#252525' : '#E8F4FF',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    border: isDark ? '#333333' : '#E5E7EB',
    divider: isDark ? '#333333' : '#F0F0F0',
    primary: '#007AFF',
    danger: '#FF3B30',
    shadow: isDark ? '#000000' : '#8898AA',
  };

  const [profileImage, setProfileImage] = useState(icons.profilePlaceholder);
  const [showTerms, setShowTerms] = useState(false);
  const [showFAQs, setShowFAQs] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchUserData();
    }, []),
  );

  /**
   * Firebase Modernization: Cache-First Strategy
   * 1. Attempt to retrieve document from local cache.
   * 2. If cache misses or fails, fall back to server fetch.
   */
  const fetchUserData = async () => {
    setLoading(true);
    try {
      const session = await getUserSession();
      // Handle session structure (object with phone or direct phone string)
      const uniquePhone = session?.phone || (typeof session === 'string' ? session : null);

      if (!uniquePhone) {
        console.log('No valid phone found in session');
        setLoading(false);
        return;
      }

      const db = getFirestore();
      const userDocRef = doc(db, 'UsersData', uniquePhone);

      let fetchedData = null;

      // 1. Try Cache
      try {
        const docSnap = await getDocFromCache(userDocRef);
        if (docSnap.exists()) {
          fetchedData = docSnap.data();
        }
      } catch (e) {
        // Cache miss is expected if first load
        console.log('Cache miss, fetching from server...');
      }

      // 2. Fallback to Server if cache failed or empty
      if (!fetchedData) {
        try {
          const serverSnap = await getDocFromServer(userDocRef);
          if (serverSnap.exists()) {
            fetchedData = serverSnap.data();
          }
        } catch (serverError) {
          console.error('Server fetch failed:', serverError);
        }
      }

      if (fetchedData) {
        setUserData(fetchedData);
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      setLoading(false);
    }
  };

  const confirmLogout = () => setShowLogoutModal(true);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      Alert.alert('Logout Failed', error.message);
    }
  };

  // --- REUSABLE COMPONENT: Setting Row ---
  const SettingItem = ({ icon, title, onPress, highlight, isDestructive, rightElement }) => (
    <TouchableOpacity
      style={[
        styles.settingRow,
        { backgroundColor: highlight ? colors.highlightCard : colors.card },
      ]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={styles.iconContainer}>
        {typeof icon === 'string' ? (
          <Text style={{ fontSize: 20, color: isDestructive ? colors.danger : colors.text }}>{icon}</Text>
        ) : (
          <Image
            source={icon}
            style={[styles.settingIconImage, { tintColor: isDestructive ? colors.danger : colors.primary }]}
          />
        )}
      </View>
      <Text
        style={[
          styles.settingText,
          { color: isDestructive ? colors.danger : colors.text, fontWeight: isDestructive ? '600' : '400' },
        ]}
      >
        {title}
      </Text>
      {rightElement ? (
        rightElement
      ) : (
        <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Profile Header Card */}
        <View style={[styles.profileCard, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.profileHeader}>
            <Image
              source={userData?.Image ? { uri: userData.Image } : profileImage}
              style={[styles.avatar, { borderColor: colors.border }]}
            />
            <View style={styles.profileInfo}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.primary} style={{ alignSelf: 'flex-start' }} />
              ) : (
                <>
                  <Text style={[styles.nameText, { color: colors.text }]}>{userData?.Name || 'User'}</Text>
                  <Text style={[styles.phoneText, { color: colors.subText }]}>{userData?.Phone || 'No Phone'}</Text>
                  {userData?.Address ? (
                    <Text style={[styles.phoneText, { color: colors.subText, marginTop: 4 }]}>
                      {userData.Address}
                    </Text>
                  ) : null}
                </>
              )}
              <TouchableOpacity
                style={styles.viewProfileBtn}
                onPress={() => navigation.navigate('EditProfile', { userData: userData })}
              >
                <Text style={[styles.viewProfileText, { color: colors.primary }]}>Edit Profile</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Preferences Section */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>PREFERENCES</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem
            icon={isDark ? '🌙' : '☀︎'}
            title={isDark ? 'Dark Mode' : 'Light Mode'}
            onPress={toggleTheme}
            rightElement={
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ false: '#D1D1D6', true: colors.primary }}
                thumbColor={'#fff'}
                ios_backgroundColor="#D1D1D6"
              />
            }
          />
        </View>

        {/* Support Section */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>SUPPORT</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem icon="📖" title="Terms & Conditions" onPress={() => setShowTerms(true)} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="❓" title="FAQs" onPress={() => setShowFAQs(true)} />
        </View>

        {/* Actions Section */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>ACTIONS</Text>
        <TouchableOpacity
          style={[
            styles.logoutButton,
            {
              backgroundColor: colors.card,
              shadowColor: colors.shadow,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            },
          ]}
          onPress={confirmLogout}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.iconContainer}>
              <Text style={{ fontSize: 20, color: colors.danger }}>➜]</Text>
            </View>
            <Text style={[styles.logoutText, { color: colors.danger }]}>Log Out</Text>
          </View>
          <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* --- MODALS --- */}

      {/* Logout Confirmation */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { width: 280, backgroundColor: colors.modalBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text, textAlign: 'center' }]}>Log Out</Text>
            <Text style={{ textAlign: 'center', color: colors.subText, marginBottom: 20, marginTop: 5 }}>
              Are you sure you want to log out?
            </Text>

            <TouchableOpacity
              style={[styles.dangerButton, { backgroundColor: '#FFEEED' }]}
              onPress={() => {
                setShowLogoutModal(false);
                handleLogout();
              }}
            >
              <Text style={[styles.dangerButtonText, { color: colors.danger }]}>Log Out</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.secondaryButton, { marginTop: 10 }]}
              onPress={() => setShowLogoutModal(false)}
            >
              <Text style={[styles.secondaryButtonText, { color: colors.text }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Info Modals (Terms & FAQs) Wrapper */}
      {[
        { visible: showTerms, setVisible: setShowTerms, title: 'Terms & Conditions', content: 'Terms' },
        { visible: showFAQs, setVisible: setShowFAQs, title: 'FAQs', content: 'Faq' },
      ].map((m, i) => (
        <Modal
          key={i}
          visible={m.visible}
          transparent
          animationType="slide"
          onRequestClose={() => m.setVisible(false)}
        >
          <View style={styles.fullScreenModal}>
            <View style={[styles.fullScreenModalContent, { backgroundColor: colors.modalBg }]}>
              <View style={styles.modalHeaderRow}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{m.title}</Text>
                <TouchableOpacity onPress={() => m.setVisible(false)} style={styles.roundCloseBtn}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={{ padding: 20 }}>
                {m.content === 'Terms' ? <TermsText color={colors.text} /> : <FaqText color={colors.text} subColor={colors.subText} />}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ))}
    </SafeAreaView>
  );
}

// --- SUB-COMPONENTS FOR CONTENT ---

const TermsText = ({ color }) => (
  <View>
    <Text style={[styles.bodyText, { color }]}>
      <Text style={{ fontWeight: 'bold' }}>Tailor: </Text> Provide services, accept & deliver orders on time.{'\n\n'}
      <Text style={{ fontWeight: 'bold' }}>Customer: </Text> Place accurate orders with correct measurements.{'\n\n'}
      <Text style={{ fontWeight: 'bold' }}>Payments:</Text>{'\n'}
      • TotalAmount: Full cost{'\n'}
      • UnpaidAmount: Remaining balance{'\n'}
      • FinalAmount: Payable after adjustments{'\n\n'}
      <Text style={{ fontWeight: 'bold' }}>Data Privacy:</Text> collected to process orders. Not shared without consent.
    </Text>
  </View>
);

const FaqText = ({ color, subColor }) => (
  <View>
    <Text style={[styles.faqQuestion, { color }]}>1. How do I place an order?</Text>
    <Text style={[styles.faqAnswer, { color: subColor }]}>Select designs, provide measurements & submit.</Text>

    <Text style={[styles.faqQuestion, { color }]}>2. How do I track my order?</Text>
    <Text style={[styles.faqAnswer, { color: subColor }]}>Check 'Pending' or 'Complete' sections.</Text>

    <Text style={[styles.faqQuestion, { color }]}>3. Payment handling?</Text>
    <Text style={[styles.faqAnswer, { color: subColor }]}>Directly between Customer and Tailor (Cash/Online).</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },
  // Profile Card
  profileCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  profileHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2 },
  profileInfo: { marginLeft: 16, flex: 1, justifyContent: 'center' },
  nameText: { fontSize: 20, fontWeight: '700', marginBottom: 2 },
  phoneText: { fontSize: 14 },
  viewProfileBtn: { marginTop: 6 },
  viewProfileText: { fontSize: 14, fontWeight: '600' },
  // Sections
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  sectionContainer: {
    borderRadius: 12,
    marginBottom: 24,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 3,
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 16 },
  iconContainer: { width: 28, alignItems: 'center', marginRight: 12 },
  settingIconImage: { width: 22, height: 22, resizeMode: 'contain' },
  settingText: { flex: 1, fontSize: 16 },
  chevron: { fontSize: 20, fontWeight: '300' },
  separator: { height: 1, marginLeft: 56 },
  // Logout
  logoutButton: {
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  logoutText: { fontSize: 16, fontWeight: '700' },
  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    width: width * 0.9,
    maxWidth: 400,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  dangerButton: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', width: '100%' },
  dangerButtonText: { fontSize: 16, fontWeight: '600' },
  secondaryButton: { paddingVertical: 12, alignItems: 'center' },
  secondaryButtonText: { fontSize: 16 },
  // Full Screen Modal
  fullScreenModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  fullScreenModalContent: { height: '90%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 20 },
  roundCloseBtn: {
    backgroundColor: '#ccc',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyText: { fontSize: 15, lineHeight: 24 },
  faqQuestion: { fontSize: 16, fontWeight: '700', marginTop: 15, marginBottom: 5 },
  faqAnswer: { fontSize: 15, lineHeight: 22, marginBottom: 10, opacity: 0.8 },
});