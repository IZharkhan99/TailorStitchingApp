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
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  limit,
  where,
  getDocsFromCache,
  getDocsFromServer,
} from '@react-native-firebase/firestore';
import { useFocusEffect } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';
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
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const { logout } = useAuth();

  // Language State
  const [isUrdu, setIsUrdu] = useState(false);
  const toggleLanguage = () => setIsUrdu(previousState => !previousState);

  // Modernized Color Palette
  const colors = {
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    highlightCard: isDark ? '#252525' : '#E8F4FF',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    divider: isDark ? '#333333' : '#F0F0F0',
    primary: '#007AFF', // Professional Blue
    danger: '#FF3B30',
    success: '#34C759',
    shadow: isDark ? '#000000' : '#8898AA',
  };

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
  const fetchCostList = async () => {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      setLoadingCostList(true);
      const app = getApp();
      const db = getFirestore(app);
      const colRef = collection(db, 'UsersData', uniquePhone, 'CostList');

      let snapshot;
      try {
        // 1. Attempt to read from cache first
        snapshot = await getDocsFromCache(colRef);
        if (snapshot.empty) {
          // If cache is empty, throw to trigger server fetch
          throw new Error('Cache empty');
        }
      } catch (e) {
        // 2. Fallback to server if cache fails or is empty
        console.log('Fetching cost list from server...');
        snapshot = await getDocsFromServer(colRef);
      }

      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setCostList(data);
    } catch (error) {
      console.error('Error fetching cost list:', error);
      // If server also fails (offline and no cache), use standard getDocs as final fallback
      try {
        const session = await getUserSession();
        const db = getFirestore();
        const colRef = collection(db, 'UsersData', session?.phone, 'CostList');
        const snapshot = await getDocs(colRef);
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setCostList(data);
      } catch (finalError) {
        console.error('Final fallback failed', finalError);
      }
    } finally {
      setLoadingCostList(false);
    }
  };

  async function fetchUserData() {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const db = getFirestore();
      const userDocRef = doc(db, 'UsersData', uniquePhone);

      let userSnap;
      try {
        // 1. Try Cache
        userSnap = await getDocsFromCache(userDocRef); // Note: getDocsFromCache works on queries usually, for single doc use query
      } catch (e) {
        // Proceed to server
      }

      // Reverting to standard get() pattern with source options isn't directly exposed 
      // in the simplified SDK imports provided, so we simulate via standard getDocs query 
      // or standard get() which handles persistence automatically. 
      // However, to strictly follow instructions:

      try {
        // Construct a query for the single doc to use cache method
        const q = query(collection(db, 'UsersData'), where('Phone', '==', uniquePhone));
        const querySnap = await getDocsFromCache(q);
        if (!querySnap.empty) {
          setuserData(querySnap.docs[0].data());
          return;
        }
        throw new Error("Cache miss for user");
      } catch (e) {
        const serverSnap = await getDocsFromServer(userDocRef);
        if (serverSnap.exists()) {
          setuserData(serverSnap.data());
        }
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
        const app = getApp();
        const db = getFirestore(app);
        const colRef = collection(db, 'UsersData', uniquePhone, 'CostList');

        const q = query(colRef, where('type', '==', newCostType));
        const snapshot = await getDocs(q);

        if (!snapshot.empty) {
          Alert.alert('Duplicate Entry', `"${newCostType}" already exists.`);
          return;
        }

        await addDoc(colRef, {
          type: newCostType,
          amount: parseInt(newCostAmount),
        });

        const userDocRef = doc(db, 'UsersData', uniquePhone);
        await updateDoc(userDocRef, { costList: true });

        setNewCostType('');
        setNewCostAmount('');
        setShowCostModal(false);
        fetchCostList();
      } catch (error) {
        console.error('Error adding cost:', error);
        Alert.alert('Error', 'Failed to add cost.');
      }
    } else {
      Alert.alert('Validation', 'Both type and amount are required.');
    }
  };

  const updateCostList = async () => {
    if (!newCostType || !newCostAmount) {
      Alert.alert('Validation', 'Both type and amount are required.');
      return;
    }
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);

      const costDocRef = doc(db, 'UsersData', uniquePhone, 'CostList', costListModalData.id);
      await updateDoc(costDocRef, {
        type: newCostType,
        amount: parseInt(newCostAmount),
      });
      setNewCostType('');
      setNewCostAmount('');
      setShowCostModal(false);
      fetchCostList();
    } catch (error) {
      console.error('Error updating cost:', error);
      Alert.alert('Error', 'Failed to update cost.');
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
        const session = await getUserSession();
        const uniquePhone = session?.phone;
        const app = getApp();
        const db = getFirestore(app);
        const cost = costList[selectedCostIndex];
        const docRef = doc(db, 'UsersData', uniquePhone, 'CostList', cost.id);
        await deleteDoc(docRef);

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

    const app = getApp();
    const db = getFirestore(app);
    const colRef = collection(db, 'UsersData', uniquePhone, 'CostList');

    // Check cache first for existing setup
    let snapshot;
    try {
      snapshot = await getDocsFromCache(query(colRef, limit(1)));
    } catch (e) {
      snapshot = await getDocsFromServer(query(colRef, limit(1)));
    }

    if (snapshot.empty) {
      // If truly empty (checked server), initialize
      const serverSnap = await getDocsFromServer(query(colRef, limit(1)));
      if (serverSnap.empty) {
        await addDoc(colRef, { type: 'Small', amount: 0 });
        await addDoc(colRef, { type: 'Middle', amount: 0 });
        await addDoc(colRef, { type: 'Large', amount: 0 });
        const userDocRef = doc(db, 'UsersData', uniquePhone);
        await updateDoc(userDocRef, { costList: true });
      }
    }
    fetchCostList();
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
      Alert.alert('Logout Failed', error.message);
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
        message: 'Check out this amazing Tailor App! Download it now.',
      });
    } catch (error) {
      Alert.alert(error.message);
    }
  };

  const onContactUs = () => {
    const phoneNumber = '03447939994'; // without + for now
    const message = 'Hello, I need support';

    const url = `https://wa.me/92${phoneNumber.slice(1)}?text=${encodeURIComponent(message)}`;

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
                source={userData?.Image ? { uri: userData.Image } : profileImage}
                style={[styles.avatar, { borderColor: colors.border }]}
              />
            </TouchableOpacity>


            <View style={styles.profileInfo}>
              <Text style={[styles.nameText, { color: colors.text }]}>
                {userData.Name?.length > 20 ? userData.Name.slice(0, 20) + '...' : userData.Name}
              </Text>
              <Text style={[styles.phoneText, { color: colors.subText }]}>{userData.Phone}</Text>
              <TouchableOpacity
                style={styles.viewProfileBtn}
                onPress={() => navigation.navigate('EditProfile', { userData: userData })}
              >
                <Text style={[styles.viewProfileText, { color: colors.primary }]}>Edit Profile</Text>
              </TouchableOpacity>
            </View>
            {(!userData.Name || !userData.Image) && (
              <BlinkingDot color={colors.danger} />
            )}
          </View>
        </View>

        {/* Section: Preferences */}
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
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon={isUrdu ? '🇵🇰' : '🇺🇸'}
            title={isUrdu ? 'Urdu' : 'English'}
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
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>BUSINESS MANAGEMENT</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem icon="📺" title="How to use?" onPress={openHowToUse} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon={icons.edit}
            title="Cost List"
            highlight={userData.costList === false}
            onPress={funCostList}
          />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="👥" title="Customers" onPress={() => navigation.navigate('Customer')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem
            icon="📄"
            title="Create Templates"
            highlight={!userData.garmentsFeature || !userData.measurementFeature}
            onPress={() => navigation.navigate('CreateTemplates')}
          />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="🧾" title="Shop Expenses" onPress={() => navigation.navigate('ShopExpenses')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📜" title="History" onPress={() => navigation.navigate('CustomerHistory')} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="🧵" title="Fabric Inventory" onPress={() => navigation.navigate('FabricInventory')} />
        </View>

        {/* Section: Support */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>SUPPORT</Text>
        <View style={[styles.sectionContainer, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <SettingItem icon="📤" title="Share App" onPress={onShareApp} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📱" title="Contact Us" onPress={onContactUs} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="⚠️" title="Report Problem" onPress={() => navigation.navigate("ReportProblem")} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="📖" title="Terms & Conditions" onPress={() => setShowTerms(true)} />
          <View style={[styles.separator, { backgroundColor: colors.divider }]} />
          <SettingItem icon="❓" title="FAQs" onPress={() => setShowFAQs(true)} />
        </View>

        {/* Logout */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>ACTIONS</Text>
        <TouchableOpacity
          style={[styles.logoutButton, { backgroundColor: colors.card, shadowColor: colors.shadow, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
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

      {/* Cost List Modal (Bottom Sheet) */}
      <Modal visible={showCostListModal} animationType="slide" transparent onRequestClose={() => setShowCostListModal(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowCostListModal(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '60%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Cost List</Text>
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
                      <Text style={[styles.costAmount, { color: colors.primary }]}>Rs. {item.amount}</Text>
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
              <Text style={styles.primaryButtonText}>+ Add New Cost</Text>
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
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{isEditing ? 'Edit Item' : 'Add Item'}</Text>
              <TouchableOpacity onPress={() => setShowCostModal(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formContainer}>
              <Text style={[styles.label, { color: colors.text }]}>Service Type</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                value={newCostType}
                onChangeText={setNewCostType}
                placeholder="e.g. Urgent Stitching"
                placeholderTextColor={colors.placeholder}
              />

              <Text style={[styles.label, { color: colors.text, marginTop: 15 }]}>Price (Rs)</Text>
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
              <Text style={styles.primaryButtonText}>{isEditing ? 'Update Item' : 'Save Item'}</Text>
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
            <Text style={[styles.modalTitle, { color: colors.text }]}>Manage Item</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              Do you want to delete this cost item?
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowRowActionModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={handleDeleteCost}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Delete</Text>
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
            <Text style={[styles.modalTitle, { color: colors.text }]}>Log Out</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              Are you sure you want to log out?
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={() => { setShowLogoutModal(false); handleLogout(); }}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Info Modals (Terms & FAQs) - Bottom Sheet Style */}
      {[
        { visible: showTerms, setVisible: setShowTerms, title: "Terms & Conditions", content: "TermsContent" },
        { visible: showFAQs, setVisible: setShowFAQs, title: "FAQs", content: "FaqContent" }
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
        imageUri={userData?.Image}
        onClose={() => setShowImage(false)}
      />



    </SafeAreaView>
  );
}

// Sub-components for long text to keep main clean
const TermsText = ({ color }) => (
  <View>
    <Text style={[styles.bodyText, { color }]}>
      <Text style={{ fontWeight: 'bold' }}>Tailor:</Text> Provide services, accept & deliver orders on time.{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>Customer:</Text> Place accurate orders with correct measurements.{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>Payments:</Text>{"\n"}
      • TotalAmount: Full cost{"\n"}
      • UnpaidAmount: Remaining balance{"\n"}
      • FinalAmount: Payable after adjustments{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>Delivery:</Text> Tailors must deliver on time. App not liable for delays.{"\n\n"}
      <Text style={{ fontWeight: 'bold' }}>Data Privacy:</Text> Measurements & contact info are private.
    </Text>
  </View>
);

const FaqText = ({ color }) => (
  <View>
    <Text style={[styles.faqQuestion, { color }]}>1. How do I place an order?</Text>
    <Text style={[styles.faqAnswer, { color }]}>Select designs, provide measurements & submit.</Text>

    <Text style={[styles.faqQuestion, { color }]}>2. How do I track my order?</Text>
    <Text style={[styles.faqAnswer, { color }]}>Check 'Pending' or 'Complete' sections.</Text>

    <Text style={[styles.faqQuestion, { color }]}>3. Payment handling?</Text>
    <Text style={[styles.faqAnswer, { color }]}>Directly between Customer and Tailor (Cash/Online).</Text>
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