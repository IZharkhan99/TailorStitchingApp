import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Switch,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  Alert,
  Dimensions,
  ActivityIndicator,
  Platform,
  StatusBar,
  Animated,
  Linking,
  Share,
  KeyboardAvoidingView
} from 'react-native';
import { getCosts, addCost, updateCost, deleteCost, getProfile } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { useAuth } from '../ContextAPI/AuthProvider';
import { useTheme } from '../ContextAPI/ThemeProvider';
import ImageViewerModal from '../Components/ImageViewerModal';

const { width } = Dimensions.get('window');

const icons = {
  profilePlaceholder: require('../Resource/profile_fill.png'),
  edit: require('../Resource/edit.png'),
};

// Helper Component for Blinking Dot
const BlinkingDot = ({ color }) => {
  const opacity = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View
      style={{
        width: 10,
        height: 10,
        borderRadius: 6,
        backgroundColor: color,
        marginRight: 8,
        opacity: opacity,
      }}
    />
  );
};

export default function ProfileScreen({ navigation }) {
  const { theme, toggleTheme, colors, isDark } = useTheme();
  const { logout } = useAuth();
  const { t, isUrdu, toggleLanguage } = useLanguage();

  // Modernized Color Palette removed as it is now in useTheme() hook

  const [profileImage, setProfileImage] = useState(icons.profilePlaceholder);
  const [showTerms, setShowTerms] = useState(false);
  const [showFAQs, setShowFAQs] = useState(false);
  const [costList, setCostList] = useState([]);
  const [loadingCostList, setLoadingCostList] = useState(false);
  const [showCostModal, setShowCostModal] = useState(false);
  const [showCostListModal, setShowCostListModal] = useState(false);
  const [newCostType, setNewCostType] = useState('');
  const [newCostAmount, setNewCostAmount] = useState('');
  const [selectedCostIndex, setSelectedCostIndex] = useState(-1);
  const [showRowActionModal, setShowRowActionModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [userData, setuserData] = useState('');
  const [costListModalData, setCostListModalData] = useState();
  const [isEditing, setIsEditing] = useState(true);
  const [showImage, setShowImage] = useState(false);


  useFocusEffect(
    useCallback(() => {
      fetchCostList();
      fetchUserData();
    }, []),
  );

  // --- LOGIC: Cache First Strategy ---
  // --- LOGIC: migration to dataService ---
  const fetchCostList = async () => {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;
      setLoadingCostList(true);

      const { data } = await getCosts(uniquePhone);
      setCostList(data || []);
    } catch (error) {
      console.error('Error fetching cost list:', error);
    } finally {
      setLoadingCostList(false);
    }
  };

  async function fetchUserData() {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;
      const profile = await getProfile(uniquePhone);
      if (profile) {
        setuserData(profile);
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
    }
  }
  // --- END LOGIC ---

  const addCostList = async () => {
    if (newCostType && newCostAmount) {
      try {
        const session = await getUserSession();
        const uniquePhone = session?.phone;
        if (!uniquePhone) return;

        const exists = costList.find(c => c.type.toLowerCase() === newCostType.toLowerCase());
        if (exists) {
          Alert.alert(t('Duplicate Entry'), `"${newCostType}" ${t('already exists')}.`);
          return;
        }

        await addCost({
          tailor_phone: uniquePhone,
          type: newCostType,
          amount: parseFloat(newCostAmount),
        });

        setNewCostType('');
        setNewCostAmount('');
        setShowCostModal(false);
        fetchCostList();
      } catch (error) {
        console.error('Error adding cost:', error);
        Alert.alert(t('Error'), t('Failed to add cost.'));
      }
    } else {
      Alert.alert(t('Validation'), t('Both type and amount are required.'));
    }
  };

  const updateCostList = async () => {
    if (!newCostType || !newCostAmount) {
      Alert.alert(t('Validation'), t('Both type and amount are required.'));
      return;
    }
    try {
      await updateCost(costListModalData.id, {
        type: newCostType,
        amount: parseFloat(newCostAmount),
      });
      setNewCostType('');
      setNewCostAmount('');
      setShowCostModal(false);
      fetchCostList();
    } catch (error) {
      console.error('Error updating cost:', error);
      Alert.alert(t('Error'), t('Failed to update cost.'));
    }
  };

  const startEditCost = item => {
    setCostListModalData(item);
    setNewCostType(item.type);
    setNewCostAmount(item.amount.toString());
    setIsEditing(true);
    setShowCostModal(true);
  };

  const openAddCostModal = () => {
    setNewCostType('');
    setNewCostAmount('');
    setIsEditing(false);
    setShowCostModal(true);
  };

  const handleDeleteCost = async () => {
    if (selectedCostIndex !== -1) {
      try {
        const cost = costList[selectedCostIndex];
        await deleteCost(cost.id);
        setShowRowActionModal(false);
        setSelectedCostIndex(-1);
        fetchCostList();
      } catch (error) {
        console.error('Error deleting cost:', error);
      }
    }
  };

  async function funCostList() {
    const session = await getUserSession();
    const uniquePhone = session?.phone;
    if (!uniquePhone) return;

    const { data } = await getCosts(uniquePhone);
    if (!data || data.length === 0) {
      await addCost({ tailor_phone: uniquePhone, type: 'Normal', amount: 0 });
      await addCost({ tailor_phone: uniquePhone, type: 'Urgent', amount: 0 });
      fetchCostList();
    }
    setShowCostListModal(true);
  }

  const handleLongPressCostRow = idx => {
    setSelectedCostIndex(idx);
    setShowRowActionModal(true);
  };

  const confirmLogout = () => {
    setShowLogoutModal(true);
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      Alert.alert(t('error'), error.message);
    }
  };

  // --- NEW HANDLERS FOR TABS ---
  const openHowToUse = () => {
    // Navigate to YouTube or Facebook
    Linking.openURL('https://www.youtube.com');
  };

  const onShareApp = async () => {
    try {
      await Share.share({
        message: t('share_app_message'),
      });
    } catch (error) {
      Alert.alert(error.message);
    }
  };

  const onContactUs = () => {
    const phoneNumber = '03447939994'; // without + for now
    const message = 'Hello, I need support';

    const url = `https://wa.me/92${phoneNumber.slice(1)}?text=${encodeURIComponent(t('contact_us_message'))}`;

    Linking.openURL(url).catch(err =>
      console.error('Failed to open WhatsApp', err)
    );
  };

  // --- UI COMPONENTS ---

  const SettingItem = ({ icon, title, onPress, highlight, isDestructive, rightElement }) => (
    <TouchableOpacity
      style={[
        styles.settingRow,
        { backgroundColor: colors.card },
      ]}
      activeOpacity={0.7}
      onPress={onPress}
    >

      <View style={styles.iconContainer}>
        {typeof icon === 'string' ? (
          <Text style={{ fontSize: 20 }}>{icon}</Text>
        ) : (
          <Image source={icon} style={[styles.settingIconImage, { tintColor: isDestructive ? colors.danger : colors.primary }]} />
        )}
      </View>
      <Text style={[styles.settingText, { color: isDestructive ? colors.danger : colors.text, fontWeight: isDestructive ? '600' : '400' }]}>
        {title}
      </Text>
      {highlight && (
        <BlinkingDot color={colors.danger} />
      )}
      {rightElement ? rightElement : <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Profile Header */}
        <View style={[styles.profileCard, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.profileHeader}>
            <TouchableOpacity onPress={() => setShowImage(true)}>
              <Image
                source={userData.image_url ? { uri: userData.image_url } : require('../../assets/images/user.png')}
                style={styles.profileImage}
              />
            </TouchableOpacity>
            <View style={styles.profileInfo}>
              <Text style={[styles.nameText, { color: colors.text }]}>
                {userData.name?.length > 20 ? userData.name.slice(0, 20) + '...' : (userData.name || t('appName'))}
              </Text>
              <Text style={[styles.phoneText, { color: colors.subText }]}>{userData.phone}</Text>
              <TouchableOpacity
                style={styles.viewProfileBtn}
                onPress={() => navigation.navigate('EditProfile', { userData: userData })}
              >
                <Text style={[styles.viewProfileText, { color: colors.primary }]}>{t('Edit Profile')}</Text>
              </TouchableOpacity>
            </View>
            {(!userData.name || !userData.image_url) && (
              <BlinkingDot color={colors.danger} />
            )}
          </View>
        </View>

        {/* Section: Preferences */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>{t('preferences')}</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem
            icon={isDark ? '🌙' : '☀︎'}
            title={isDark ? t('darkMode') : t('lightMode')}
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
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon={isUrdu ? '🇵🇰' : '🇺🇸'}
            title={isUrdu ? t('urdu') : t('english')}
            onPress={toggleLanguage}
            rightElement={
              <Switch
                value={isUrdu}
                onValueChange={toggleLanguage}
                trackColor={{ false: '#D1D1D6', true: colors.primary }}
                thumbColor={'#fff'}
                ios_backgroundColor="#D1D1D6"
              />
            }
          />
        </View>

        {/* Section: Business */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>{t('businessManagement')}</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem icon="📺" title={t('howToUse')} onPress={openHowToUse} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon={icons.edit}
            title={t('costList')}
            highlight={userData.costList === false}
            onPress={funCostList}
          />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="👥" title={t('customers')} onPress={() => navigation.navigate('Customer')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon="📄"
            title={t('createTemplates')}
            highlight={!userData.garmentsFeature || !userData.measurementFeature}
            onPress={() => navigation.navigate('CreateTemplates')}
          />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="🧾" title={t('shopExpenses')} onPress={() => navigation.navigate('ShopExpenses')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📜" title={t('history')} onPress={() => navigation.navigate('CustomerHistory')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="🧵" title={t('fabricInventory')} onPress={() => navigation.navigate('FabricInventory')} />
        </View>

        {/* Section: Support */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>{t('support')}</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem icon="📤" title={t('shareApp')} onPress={onShareApp} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📱" title={t('contactUs')} onPress={onContactUs} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="⚠️" title={t('reportProblem')} onPress={() => navigation.navigate("ReportProblem")} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📖" title={t('termsConditions')} onPress={() => setShowTerms(true)} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="❓" title={t('FAQs')} onPress={() => setShowFAQs(true)} />
        </View>

        {/* Logout */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>{t('actions')}</Text>
        <TouchableOpacity
          style={[styles.logoutButton, { backgroundColor: colors.card, shadowColor: colors.shadow, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
          onPress={confirmLogout}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.iconContainer}>
              <Text style={{ fontSize: 20, color: colors.danger }}>➜]</Text>
            </View>
            <Text style={[styles.logoutText, { color: colors.danger }]}>{t('logout')}</Text>
          </View>
          <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* --- MODALS --- */}

      {/* Cost List Modal (Bottom Sheet) */}
      <Modal visible={showCostListModal} animationType="slide" transparent onRequestClose={() => setShowCostListModal(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowCostListModal(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '60%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('costList')}</Text>
              <TouchableOpacity onPress={() => setShowCostListModal(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.divider }]} />

            {loadingCostList ? (
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
            ) : (
              <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                {costList.sort((a, b) => a.type.localeCompare(b.type)).map((item, idx) => (
                  <TouchableOpacity
                    key={item.id || idx}
                    style={[styles.costRow, { borderColor: colors.border }]}
                    onLongPress={() => handleLongPressCostRow(idx)}
                    activeOpacity={0.6}
                  >
                    <View style={styles.costRowLeft}>
                      <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                      <Text style={[styles.costType, { color: colors.text }]}>{item.type}</Text>
                    </View>
                    <View style={styles.costRowRight}>
                      <Text style={[styles.costAmount, { color: colors.primary }]}>{t('rs.')} {item.amount}</Text>
                      <TouchableOpacity onPress={() => startEditCost(item)} style={styles.miniEditBtn}>
                        <Image source={icons.edit} style={{ width: 16, height: 16, tintColor: colors.subText }} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              onPress={() => { setShowCostModal(true); openAddCostModal(); }}
              style={[styles.primaryButton, { backgroundColor: colors.primary, marginTop: 'auto' }]}
            >
              <Text style={styles.primaryButtonText}>+ {t('addItem')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add/Edit Cost Item Modal (Bottom Sheet Form) */}
      <Modal visible={showCostModal} animationType="slide" transparent onRequestClose={() => setShowCostModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowCostModal(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{isEditing ? t('editItem') : t('addItem')}</Text>
              <TouchableOpacity onPress={() => setShowCostModal(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formContainer}>
              <Text style={[styles.label, { color: colors.text }]}>{t('serviceType')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                value={newCostType}
                onChangeText={setNewCostType}
                placeholder={t('urgentStitching')}
                placeholderTextColor={colors.placeholder}
              />

              <Text style={[styles.label, { color: colors.text, marginTop: 15 }]}>{t('priceRs')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                value={newCostAmount}
                onChangeText={setNewCostAmount}
                placeholder="e.g. 1500"
                keyboardType="numeric"
                placeholderTextColor={colors.placeholder}
              />
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary }]}
              onPress={isEditing ? updateCostList : addCostList}
            >
              <Text style={styles.primaryButtonText}>{isEditing ? t('updateItem') : t('saveItem')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete Confirmation Modal (Alert Style) */}
      <Modal visible={showRowActionModal} transparent animationType="fade" onRequestClose={() => setShowRowActionModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('manageItem')}</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {t('deleteCostConfirm')}
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowRowActionModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={handleDeleteCost}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal (Alert Style) */}
      <Modal visible={showLogoutModal} transparent animationType="fade" onRequestClose={() => setShowLogoutModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('logout')}</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {t('logoutConfirm')}
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={() => { setShowLogoutModal(false); handleLogout(); }}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('logout')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Info Modals (Terms & FAQs) - Bottom Sheet Style */}
      {[
        { visible: showTerms, setVisible: setShowTerms, title: t('termsConditions'), content: "TermsContent" },
        { visible: showFAQs, setVisible: setShowFAQs, title: t('FAQs'), content: "FaqContent" }
      ].map((m, i) => (
        <Modal key={i} visible={m.visible} transparent animationType="slide" onRequestClose={() => m.setVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableOpacity style={styles.modalBackdrop} onPress={() => m.setVisible(false)} activeOpacity={1} />
            <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '80%' }]}>
              <View style={styles.dragIndicator} />
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>{m.title}</Text>
                <TouchableOpacity onPress={() => m.setVisible(false)}>
                  <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                {m.content === "TermsContent" ? (
                  <TermsText color={colors.text} />
                ) : (
                  <FaqText color={colors.text} />
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ))}

      <ImageViewerModal
        visible={showImage}
        imageUri={userData?.image_url}
        onClose={() => setShowImage(false)}
      />



    </SafeAreaView>
  );
}

// Sub-components for long text to keep main clean
const TermsText = ({ color }) => (
  <View>
    <Text style={[styles.bodyText, { color }]}>
      <Text style={{ fontWeight: 'bold' }}>{t('tailor')}:</Text> {t('terms_tailor_desc')}{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>{t('customer')}:</Text> {t('terms_customer_desc')}{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>{t('payments')}:</Text>{"\n"}
      • {t('totalAmount')}: {t('terms_total_desc')}{"\n"}
      • {t('unpaidAmount')}: {t('terms_unpaid_desc')}{"\n"}
      • {t('finalAmount')}: {t('terms_final_desc')}{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>{t('delivery')}:</Text> {t('terms_delivery_desc')}{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>{t('dataPrivacy')}:</Text> {t('terms_privacy_desc')}
    </Text>
  </View>
);

const FaqText = ({ color }) => (
  <View>
    <Text style={[styles.faqQuestion, { color }]}>1. {t('faq_q1')}</Text>
    <Text style={[styles.faqAnswer, { color }]}>{t('faq_a1')}</Text>

    <Text style={[styles.faqQuestion, { color }]}>2. {t('faq_q2')}</Text>
    <Text style={[styles.faqAnswer, { color }]}>{t('faq_a2')}</Text>

    <Text style={[styles.faqQuestion, { color }]}>3. {t('faq_q3')}</Text>
    <Text style={[styles.faqAnswer, { color }]}>{t('faq_a3')}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  // Profile Card
  profileCard: {
    borderRadius: 16,
    padding: 10,
    marginBottom: 24,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
  },
  profileInfo: {
    marginLeft: 16,
    flex: 1,
    justifyContent: 'center',
  },
  nameText: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 2,
  },
  phoneText: {
    fontSize: 14,
  },
  viewProfileBtn: {
    marginTop: 6,
  },
  viewProfileText: {
    fontSize: 14,
    fontWeight: '600',
  },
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
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  iconContainer: {
    width: 28,
    alignItems: 'center',
    marginRight: 12,
  },
  settingIconImage: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  settingText: {
    flex: 1,
    fontSize: 16,
  },
  chevron: {
    fontSize: 20,
    fontWeight: '300',
  },
  separator: {
    height: 1,
    marginLeft: 56,
  },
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
  logoutText: {
    fontSize: 16,
    fontWeight: '700',
  },
  // --- NEW MODAL STYLES (Matched to ReportProblem.js) ---
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  modalBackdrop: {
    flex: 1
  },
  // Bottom Sheet Style (for Forms/Lists)
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '40%',
    maxHeight: '90%',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: {
    width: 40,
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700'
  },
  // Alert Style (for Confirmations)
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 'auto',
    marginTop: 'auto',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center'
  },
  modalMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
    opacity: 0.8
  },
  modalActionRow: {
    flexDirection: 'row',
    width: '100%'
  },
  modalButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600'
  },
  // ----------------------------------------------------

  divider: {
    height: 1,
    width: '100%',
    marginBottom: 16,
  },
  // Cost List Items
  costRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  costRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 12,
  },
  costType: {
    fontSize: 16,
    fontWeight: '500',
  },
  costRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  costAmount: {
    fontSize: 16,
    fontWeight: '700',
    marginRight: 10,
  },
  miniEditBtn: {
    padding: 4,
  },
  // Form Inputs
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  // Buttons
  primaryButton: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  // Text Content
  bodyText: {
    fontSize: 15,
    lineHeight: 24,
  },
  faqQuestion: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 15,
    marginBottom: 5,
  },
  faqAnswer: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 10,
    opacity: 0.8,
  },
});