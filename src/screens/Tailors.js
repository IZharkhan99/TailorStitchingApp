import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Alert,
  TextInput,
  ActivityIndicator,
  Modal,
  ScrollView,
  Dimensions,
  StatusBar,
  Linking,
  Platform,
  RefreshControl,
} from 'react-native';
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  getDoc,
  getDocsFromCache,
  getDocsFromServer,
  serverTimestamp,
  addDoc,
} from 'firebase/firestore';
import { db } from '../Firebase/FirebaseConfig';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';
import normalizePhone from '../Components/normalizePhone';
import AppIcons from '../Components/AppIcons';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';
import ImageViewerModal from '../Components/ImageViewerModal';

const { width, height } = Dimensions.get('window');

// --- Configuration ---
const iconList = [
  { name: 'no' }, { name: 'ben' }, { name: 'chest' }, { name: 'col' },
  { name: 'cuff' }, { name: 'dsp' }, { name: 'fp' }, { name: 'hben' },
  { name: 'hem' }, { name: 'lo' }, { name: 'len' }, { name: 'loos' },
  { name: 'neck' }, { name: 'pat' }, { name: 'rd' }, { name: 'shal' },
  { name: 'shp' }, { name: 'sh' }, { name: 'srs' }, { name: 'ss' },
  { name: 'sp' }, { name: 'slv' }, { name: 'sd' }, { name: 'i1' },
  // ... extended icons if needed
];

// --- Helper: Format Count (e.g., 22, 1.3K) ---
const formatCount = (num) => {
  if (!num) return "0";

  const units = ["", "K", "M", "B", "T", "P", "E", "Z", "Y"];

  let number = typeof num === "bigint" ? Number(num) : Number(num);
  let unitIndex = 0;

  while (number >= 1000 && unitIndex < units.length - 1) {
    number /= 1000;
    unitIndex++;
  }

  return number.toFixed(1).replace(/\.0$/, "") + units[unitIndex];
};

// --- Helper: Cache First Strategy for Offline Robustness ---
const fetchDocsSmart = async (queryRef, forceServer = false) => {
  if (forceServer) {
    try {
      return await getDocsFromServer(queryRef);
    } catch (e) {
      console.warn('Force server fetch failed, falling back to default', e);
      return await getDocs(queryRef);
    }
  }
  try {
    // 1. Try Local Cache First
    const snapshot = await getDocsFromCache(queryRef);
    if (snapshot.empty) throw new Error('Cache empty');
    return snapshot;
  } catch (e) {
    // 2. Fallback to Server if Cache fails or is empty
    console.log('Cache miss/empty, fetching from server...');
    try {
      return await getDocsFromServer(queryRef);
    } catch (serverError) {
      console.warn('Server fetch failed, trying default getDocs fallback', serverError);
      // 3. Final fallback for intermittent connections
      return await getDocs(queryRef);
    }
  }
};

const fetchDocSmart = async (docRef) => {
  try {
    return await getDoc(docRef); // Default SDK behavior often prefers cache if available
  } catch (e) {
    console.warn('Doc fetch failed', e);
    return { exists: () => false, data: () => ({}) };
  }
};

export default function TailorsScreen() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  // Unified Theme Palette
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
    primary: '#007AFF',
    danger: '#FF3B30',
    success: '#34C759',
    shadow: isDark ? '#000000' : '#8898AA',
    measurementBoxBg: isDark ? '#252525' : '#F8F9FA',
    toggleInactive: isDark ? '#333333' : '#E0E0E0',
    toggleActiveText: '#FFFFFF',
  };

  // --- Data State ---
  const [tailors, setTailors] = useState([]);
  const [filteredTailors, setFilteredTailors] = useState([]);
  const [designs, setDesigns] = useState([]);
  const [fabrics, setFabrics] = useState([]);
  const [costList, setCostList] = useState([]);
  const [customer, setCustomer] = useState(null);

  // --- UI State ---
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleCount, setVisibleCount] = useState(5);
  const [showTailorModal, setShowTailorModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);

  // --- Selection State ---
  const [selectedTailor, setSelectedTailor] = useState(null);
  const [selectedDesign, setSelectedDesign] = useState(null);
  const [selectedFabric, setSelectedFabric] = useState(null);
  const [showCostList, setShowCostList] = useState(false);
  const [showDesignList, setShowDesignList] = useState(false);
  const [showMeasurements, setShowMeasurements] = useState(true);

  // Image Viewer State
  const [imageViewer, setImageViewer] = useState({ visible: false, images: [], index: 0 });
  const openImageViewer = (images, index = 0) =>
    setImageViewer({ visible: true, images, index });

  // --- Order Form State ---
  const [step3Description, setStep3Description] = useState('');
  const [clothType, setClothType] = useState('');
  const [clothColor, setClothColor] = useState('');
  const [orderTypeTop, setOrderTypeTop] = useState('Normal');
  const [orderTypeBottom, setOrderTypeBottom] = useState(null);
  const [updatedGarmentFeatures, setUpdatedGarmentFeatures] = useState([]);

  useFocusEffect(
    useCallback(() => {
      loadSessionAndTailors();
    }, [])
  );

  // Sync garment features when design changes
  useEffect(() => {
    if (showOrderModal && Array.isArray(selectedDesign?.garmentFeatures)) {
      setUpdatedGarmentFeatures(
        selectedDesign.garmentFeatures.map(f => ({ ...f }))
      );
    }
  }, [showOrderModal, selectedDesign]);

  // --- Search Logic ---
  useEffect(() => {
    if (searchText.trim() === '') {
      setFilteredTailors(tailors);
    } else {
      const lower = searchText.toLowerCase();
      setFilteredTailors(
        tailors.filter(t =>
          t.Name?.toLowerCase().includes(lower) ||
          normalizePhone(t.Phone)?.includes(lower) ||
          t.Address?.toLowerCase().includes(lower)
        )
      );
    }
    setVisibleCount(5);
  }, [searchText, tailors]);

  // --- Data Loading ---
  const loadSessionAndTailors = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      const session = await getUserSession();
      const phone = normalizePhone(session?.phone);
      if (phone) {
        await fetchTailorsAndMatchCustomer(phone, isRefresh);
      } else {
        // Handle guest or no session if needed
        if (!isRefresh) setLoading(false);
        if (isRefresh) setRefreshing(false);
      }
    } catch (error) {
      console.error('Error loading session:', error);
      if (!isRefresh) setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  };

  const fetchTailorsAndMatchCustomer = async (userPhone, isRefresh = false) => {
    try {
      const usersCollectionRef = collection(db, 'UsersData');
      // Fetch all potential tailors
      const querySnapshot = await fetchDocsSmart(usersCollectionRef, isRefresh);

      const tailorsDocs = querySnapshot.docs.filter(doc => doc.data().Role === 'Tailor');

      let firstMatchingDesigns = [];
      let firstMatchingCustomer = null;

      const tailorsWithMatch = await Promise.all(
        tailorsDocs.map(async (docSnap) => {
          const tailorData = { id: docSnap.id, ...docSnap.data() };

          // Check sub-collection for connection
          const customersRef = collection(db, 'UsersData', tailorData.id, 'Customers');
          const customerQuery = query(customersRef, where('phone', '==', userPhone));

          // Use smart fetch for sub-collection
          const customerSnapshot = await fetchDocsSmart(customerQuery, isRefresh);
          const hasCustomerMatch = !customerSnapshot.empty;

          if (hasCustomerMatch && !firstMatchingCustomer) {
            const customerDoc = customerSnapshot.docs[0];
            const rootUserSnap = await fetchDocSmart(doc(db, 'UsersData', userPhone));

            firstMatchingCustomer = {
              id: customerDoc.id,
              ...customerDoc.data(),
              ...(rootUserSnap.exists() ? rootUserSnap.data() : {}),
            };

            // Fetch designs for the first connected tailor
            const designsRef = collection(db, 'UsersData', tailorData.id, 'Customers', customerDoc.id, 'Designs');
            const designSnap = await fetchDocsSmart(designsRef, isRefresh);
            firstMatchingDesigns = designSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          }

          return { ...tailorData, hasCustomerMatch };
        })
      );

      const sortedTailors = tailorsWithMatch.sort((a, b) =>
        (b.hasCustomerMatch ? 1 : 0) - (a.hasCustomerMatch ? 1 : 0)
      );

      setTailors(sortedTailors);
      setFilteredTailors(sortedTailors);
      if (firstMatchingDesigns.length > 0) setDesigns(firstMatchingDesigns);
      if (firstMatchingCustomer) setCustomer(firstMatchingCustomer);

    } catch (error) {
      console.error('Error matching tailors:', error);
      Alert.alert('Network Error', 'Could not load tailors. Please check your connection.');
    } finally {
      if (isRefresh) setRefreshing(false);
      else setLoading(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadSessionAndTailors(true);
  }, []);

  const fetchTailorSpecifics = async (tailor) => {
    try {
      // 1. Fetch Fabrics
      const fabricsRef = collection(db, 'UsersData', tailor.id, 'Fabrices');
      const fabricsSnap = await fetchDocsSmart(fabricsRef);
      setFabrics(fabricsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      // 2. Fetch Cost List
      const costRef = collection(db, 'UsersData', tailor.id, 'CostList');
      const costSnap = await fetchDocsSmart(costRef);
      const costs = costSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setCostList(costs);

      if (costs.length > 0 && !orderTypeBottom) {
        setOrderTypeBottom(costs[0].type);
      }
    } catch (error) {
      console.error('Error fetching details:', error);
    }
  };

  // --- Actions ---
  const openTailorModal = (tailor) => {
    setSelectedTailor(tailor);
    setSelectedFabric(null);
    setShowCostList(false);
    setShowDesignList(false);
    fetchTailorSpecifics(tailor);
    setShowTailorModal(true);
  };

  const openOrderModal = (design) => {
    setSelectedDesign(design);
    setShowMeasurements(true);
    setStep3Description('');
    setClothType(selectedFabric ? selectedFabric.type : '');
    setClothColor(selectedFabric ? selectedFabric.color : '');
    setShowOrderModal(true);
  };

  const handleSelectGarmentOption = (featureIndex, option) => {
    setUpdatedGarmentFeatures(prev => {
      const copy = [...prev];
      copy[featureIndex] = { ...copy[featureIndex], option };
      return copy;
    });
  };

  const handleMessage = (selectedTailor) => {
    console.log(selectedTailor);
    navigation.navigate("ChatScreen", {
      receiverPhone: selectedTailor.Phone,
      receiverName: selectedTailor.Name,
      receiverImage: selectedTailor.Image,
    })
  };

  const validateOrder = () => {
    if (!selectedDesign) {
      Alert.alert('Error', 'No design selected.');
      return false;
    }
    if (!selectedFabric && (!clothType.trim() || !clothColor.trim())) {
      Alert.alert('Missing Info', 'Please select a fabric OR enter cloth type and color manually.');
      return false;
    }
    return true;
  };

  const generateUniqueId = () => {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
  };

  const handlePlaceOrder = async () => {
    if (!validateOrder()) return;

    const uniqueID = generateUniqueId();

    const orderData = {
      id: customer?.id,
      name: customer?.Name,
      phone: customer?.phone,
      address: customer?.address || '',
      measurements: selectedDesign?.measurements || [],
      garmentFeatures: updatedGarmentFeatures.map(f => ({
        section: f.section,
        option: f.option ? { name: f.option.name, iconName: f.option.iconName } : null,
      })),
      clothType: selectedFabric ? selectedFabric.type : clothType,
      clothColor: selectedFabric ? selectedFabric.color : clothColor,
      fabricId: selectedFabric ? selectedFabric.id : null,
      fabricImage: selectedFabric?.images || null,
      additionalInstructions: step3Description,
      orderTypeTop,
      orderTypeBottom,
      designType: selectedDesign.id,
      uniqueId: uniqueID,
      createdAt: serverTimestamp(),
      status: 'Pending'
    };


    try {
      // 2. Save Notification to Firestore
      await addDoc(
        collection(db, 'UsersData', selectedTailor.Phone, 'Notifications'),
        {
          title: 'New Order 👔',
          body: 'You have received a new order',
          type: 'order',
          data: {
            orderId: uniqueID,
            customerPhone: customer?.phone,
            orderDetails: orderData, // Saved full order data here
          },
          read: false,
          status: 'pending',
          createdAt: serverTimestamp(),
        }
      );

      // 3. Send Push Notification
      await SendPushNotification(
        selectedTailor.Phone,
        "Tailor Stitching App 👔",
        "You have a new order!",
        { type: "order", orderDetails: JSON.stringify(orderData) }
      );

      setShowOrderModal(false);
      Alert.alert("Success", "Your order has been placed successfully!");
      setSelectedFabric(null);
    } catch (e) {
      Alert.alert("Error", "Failed to place order. Try again.");
      console.error(e);
    }
  };

  // --- Render Helpers ---
  const renderTailorCard = ({ item }) => (
    <TouchableOpacity
      onPress={() => openTailorModal(item)}
      activeOpacity={0.9}
      style={[styles.card, { backgroundColor: colors.card, borderColor: item.hasCustomerMatch ? colors.primary : colors.border, borderWidth: item.hasCustomerMatch ? 1.5 : 1 }]}
    >
      <View style={styles.cardContent}>
        <Image source={item.Image ? { uri: item.Image } : require('../Resource/profile.png')} style={styles.avatar} />
        <View style={styles.cardInfo}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{item.Name?.length > 20 ? item.Name.slice(0, 20) + '...' : item.Name} {item.hasCustomerMatch && '🤝'}</Text>
            <View style={styles.ratingBadge}>
              <Text style={{ fontSize: 10, color: '#333' }}>⭐ {formatCount(item?.totalStars ?? 0)}</Text>
            </View>
          </View>
          <Text style={[styles.cardSub, { color: colors.subText }]}>{normalizePhone(item.Phone)}</Text>
          <Text numberOfLines={1} style={[styles.cardSub, { color: colors.subText, marginTop: 4 }]}>{item.Address}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (loading && tailors.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center' }]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Search Bar */}
      <View style={[styles.searchContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Image source={require('../Resource/search.png')} style={[styles.searchIcon, { tintColor: colors.subText }]} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search tailors..."
          placeholderTextColor={colors.placeholder}
          value={searchText}
          onChangeText={setSearchText}
        />
      </View>

      {/* Tailor List */}
      <FlatList
        data={filteredTailors.slice(0, visibleCount)}
        keyExtractor={item => item.id}
        renderItem={renderTailorCard}
        contentContainerStyle={{ paddingBottom: 20 }}
        onEndReached={() => setVisibleCount(v => v + 5)}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.centerEmpty}>
            <Text style={{ color: colors.subText }}>No tailors found.</Text>
          </View>
        }
      />

      {/* --- MODAL 1: TAILOR DETAILS --- */}
      <Modal visible={showTailorModal} transparent animationType="slide" onRequestClose={() => setShowTailorModal(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowTailorModal(false)} activeOpacity={1} />
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>

            {/* Drag Indicator */}
            <View style={[styles.dragIndicator, { backgroundColor: colors.border }]} />

            {/* Header */}
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Tailor Profile</Text>
              <TouchableOpacity onPress={() => setShowTailorModal(false)} style={styles.closeBtn}>
                <Text style={[styles.closeX, { color: colors.subText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {selectedTailor && (
                <>
                  {/* Profile Info */}
                  <View style={styles.profileSection}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => selectedTailor.Image && openImageViewer([selectedTailor.Image])}
                    >
                      <Image source={selectedTailor.Image ? { uri: selectedTailor.Image } : require('../Resource/profile.png')} style={[styles.largeAvatar, { borderColor: colors.border }]} />
                    </TouchableOpacity>
                    <Text style={[styles.profileName, { color: colors.text }]}>{selectedTailor.Name}</Text>
                    <Text style={[styles.profileAddress, { color: colors.subText }]}>{selectedTailor.Address}</Text>
                    <Text style={{ color: '#FFD700', marginTop: 4, fontWeight: '700' }}>⭐ {formatCount(selectedTailor.totalStars ?? 0)} <Text style={{ color: colors.subText, fontSize: 12, fontWeight: '400' }}>({(selectedTailor.avgRate ?? 0).toFixed(1)} avg)</Text></Text>
                  </View>

                  {/* Fabrics Section */}
                  <View style={styles.sectionContainer}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      Available Fabrics {selectedFabric && <Text style={{ fontSize: 14, fontWeight: 'normal', color: colors.primary }}>(Selected)</Text>}
                    </Text>
                    {fabrics.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ paddingLeft: 4, paddingRight: 20, paddingBottom: 10 }}
                      >
                        {fabrics.map((fab, idx) => {
                          const isSelected = selectedFabric?.id === fab.id;
                          const isImported = fab.imported === true || fab.imported === 'true' || fab.imported === 'Yes';

                          return (
                            <TouchableOpacity
                              key={idx}
                              onPress={() => setSelectedFabric(isSelected ? null : fab)}
                              activeOpacity={0.9}
                              style={[
                                styles.fabricCard,
                                {
                                  backgroundColor: colors.card,
                                  borderColor: isSelected ? colors.primary : colors.border,
                                  borderWidth: isSelected ? 2 : 1,
                                  shadowColor: colors.shadow
                                }
                              ]}
                            >
                              <View>
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  onPress={() => fab.images?.length > 0 && openImageViewer(fab.images, 0)}
                                >
                                  <Image
                                    source={fab.images?.[0] ? { uri: fab.images[0] } : require('../Resource/edit.png')}
                                    style={styles.fabricImg}
                                  />
                                </TouchableOpacity>
                                {isImported && (
                                  <View style={styles.importedBadge}>
                                    <Text style={styles.importedText}>IMPORTED</Text>
                                  </View>
                                )}
                                {isSelected && (
                                  <View style={[styles.checkBadge, { backgroundColor: colors.primary }]}>
                                    <Text style={{ color: 'white', fontWeight: 'bold' }}>✓</Text>
                                  </View>
                                )}
                              </View>
                              <View style={styles.fabricDetails}>
                                <Text numberOfLines={1} style={[styles.fabricBrand, { color: colors.text }]}>
                                  {fab.brand || 'Unbranded'}
                                </Text>
                                <Text numberOfLines={1} style={[styles.fabricSub, { color: colors.subText }]}>
                                  {fab.color} • {fab.type}
                                </Text>

                                <View style={[styles.divider, { backgroundColor: colors.divider, marginVertical: 6, height: 1 }]} />

                                <View style={styles.fabricRowBetween}>
                                  <Text style={[styles.fabricPrice, { color: colors.primary }]}>
                                    Rs. {fab.pricePerMeter}/m
                                  </Text>
                                  <View style={[styles.qtyBadge, { backgroundColor: colors.highlightCard }]}>
                                    <Text style={[styles.fabricQty, { color: colors.text }]}>Qty: {fab.quantity}/m</Text>
                                  </View>
                                </View>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    ) : (
                      <Text style={{ color: colors.subText, fontStyle: 'italic', marginLeft: 4 }}>No fabrics listed.</Text>
                    )}
                  </View>

                  {/* Designs Accordion */}
                  <TouchableOpacity
                    style={[styles.accordion, { backgroundColor: colors.highlightCard }]}
                    disabled={!selectedTailor.hasCustomerMatch}
                    onPress={() => setShowDesignList(!showDesignList)}
                  >
                    <Text style={[styles.accordionTitle, { color: colors.text }]}>My Designs</Text>
                    <Text style={{ color: colors.primary, fontSize: 18 }}>{showDesignList ? '−' : '+'}</Text>
                  </TouchableOpacity>

                  {showDesignList && (
                    <View style={styles.accordionContent}>
                      {designs.map(d => (
                        <TouchableOpacity
                          key={d.id}
                          style={[styles.designRow, { backgroundColor: colors.card }]}
                          onPress={() => openOrderModal(d)}
                        >
                          <Text style={{ color: colors.text, fontWeight: '500' }}>{d.id}</Text>
                          <Text style={{ color: colors.primary }}>Place Order ›</Text>
                        </TouchableOpacity>
                      ))}
                      {designs.length === 0 && <Text style={{ color: colors.subText }}>No designs found.</Text>}
                    </View>
                  )}

                  {/* Cost List Accordion */}
                  <TouchableOpacity
                    style={[styles.accordion, { backgroundColor: colors.highlightCard, marginTop: 10 }]}
                    disabled={!selectedTailor.hasCustomerMatch}
                    onPress={() => setShowCostList(!showCostList)}
                  >
                    <Text style={[styles.accordionTitle, { color: colors.text }]}>Pricing List</Text>
                    <Text style={{ color: colors.primary, fontSize: 18 }}>{showCostList ? '−' : '+'}</Text>
                  </TouchableOpacity>

                  {showCostList && (
                    <View style={styles.accordionContent}>
                      {costList.map((c, i) => (
                        <View key={i} style={styles.costRow}>
                          <Text style={{ color: colors.text }}>{c.type}</Text>
                          <Text style={{ color: colors.primary, fontWeight: 'bold' }}>Rs {c.amount}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {!selectedTailor.hasCustomerMatch &&
                    <Text style={[styles.warningText, { color: colors.danger }]}>⚠ Connect with this tailor to view designs and order.</Text>
                  }

                  {selectedTailor.hasCustomerMatch && (
                    <TouchableOpacity
                      style={[styles.whatsappBtn, { backgroundColor: colors.success }]}
                      onPress={() => handleMessage(selectedTailor)}
                    >
                      <AppIcons name="chat2" style={{ width: 20, height: 20, tintColor: 'white', marginRight: 8 }} />
                      <Text style={{ color: 'white', fontWeight: 'bold' }}>Message</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- MODAL 2: ORDER FORM --- */}
      <Modal visible={showOrderModal} transparent animationType="slide" onRequestClose={() => setShowOrderModal(false)}>
        <View style={styles.fullScreenModal}>
          <View style={[styles.fullScreenContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Place Order</Text>
              <TouchableOpacity onPress={() => setShowOrderModal(false)}>
                <Text style={[styles.closeX, { color: colors.subText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              {/* Toggle View */}
              <View style={styles.toggleRow}>
                <TouchableOpacity onPress={() => setShowMeasurements(true)} style={[styles.toggleBtn, { backgroundColor: showMeasurements ? colors.primary : colors.toggleInactive }]}>
                  <Text style={{ color: showMeasurements ? colors.toggleActiveText : colors.text, fontWeight: 'bold' }}>Measurements</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowMeasurements(false)} style={[styles.toggleBtn, { backgroundColor: !showMeasurements ? colors.primary : colors.toggleInactive }]}>
                  <Text style={{ color: !showMeasurements ? colors.toggleActiveText : colors.text, fontWeight: 'bold' }}>Features</Text>
                </TouchableOpacity>
              </View>

              {/* Measurements Grid */}
              {showMeasurements ? (
                <View style={styles.grid}>
                  {selectedDesign?.measurements?.map((m, i) => (
                    <View key={i} style={[styles.measureCard, { backgroundColor: colors.measurementBoxBg }]}>
                      <View style={styles.measureLeft}>
                        {m.iconName && <AppIcons name={m.iconName} style={[styles.measureIcon]} />}
                        <Text style={[styles.measureLabel, { color: colors.subText }]} numberOfLines={2}>{m.fieldName}</Text>
                      </View>
                      <View style={styles.measureValBox}>
                        <Text style={[styles.measureBig, { color: colors.text }]}>{m.x || 0}</Text>
                        {(m.y && m.z && m.y) && (
                          <View style={styles.fraction}>
                            <Text style={{ color: colors.text, fontSize: 10 }}>{m.y}</Text>
                            <View style={{ height: 1, backgroundColor: colors.text, width: 12 }} />
                            <Text style={{ color: colors.text, fontSize: 10 }}>{m.z}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <View>
                  {selectedDesign?.garmentFeatures?.map((feat, fIdx) => (
                    <View key={fIdx} style={[styles.featCard, { backgroundColor: colors.measurementBoxBg }]}>
                      <Text style={[styles.featTitle, { color: colors.text }]}>{feat.section}</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 5 }}>
                        {feat.options.map((opt, oIdx) => {
                          const isSelected = updatedGarmentFeatures[fIdx]?.option?.name === opt.name;
                          return (
                            <TouchableOpacity
                              key={oIdx}
                              style={[
                                styles.optCard,
                                {
                                  backgroundColor: isSelected ? colors.highlightCard : colors.card,
                                  borderColor: isSelected ? colors.primary : colors.border,
                                  borderWidth: isSelected ? 2 : 1
                                }
                              ]}
                              onPress={() => handleSelectGarmentOption(fIdx, opt)}
                            >
                              {opt.iconName && (
                                <AppIcons
                                  name={opt.iconName}
                                  style={[styles.featIconCard, { tintColor: isSelected ? colors.primary : colors.text }]}
                                />
                              )}
                              <Text
                                style={{
                                  color: isSelected ? colors.primary : colors.text,
                                  fontSize: 12,
                                  textAlign: 'center',
                                  fontWeight: isSelected ? '700' : '400'
                                }}
                                numberOfLines={2}
                              >
                                {opt.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ))}
                </View>
              )}

              {/* Order Details Input */}
              <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 20 }]}>Fabric Details</Text>
              {selectedFabric ? (
                <View style={[styles.selectedFabricPreview, { backgroundColor: colors.highlightCard }]}>
                  <Image source={selectedFabric.images?.[0] ? { uri: selectedFabric.images[0] } : require('../Resource/edit.png')} style={{ width: 40, height: 40, borderRadius: 8, marginRight: 10 }} />
                  <View>
                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>Fabric Selected</Text>
                    <Text style={{ color: colors.text }}>{selectedFabric.brand} ({selectedFabric.color})</Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedFabric(null)} style={{ marginLeft: 'auto' }}>
                    <Text style={{ color: colors.danger }}>Remove</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 15 }]}>Cloth Type</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder="Cloth Type (e.g., Cotton)"
                    placeholderTextColor={colors.placeholder}
                    value={clothType} onChangeText={setClothType}
                  />
                  <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 15 }]}>Color</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder="Cloth Color (e.g., Blue)"
                    placeholderTextColor={colors.placeholder}
                    value={clothColor} onChangeText={setClothColor}
                  />
                </>
              )}

              <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 15 }]}>Notes</Text>
              <TextInput
                style={[styles.input, { height: 80, backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, textAlignVertical: 'top' }]}
                multiline placeholder="Additional instructions..."
                placeholderTextColor={colors.placeholder}
                value={step3Description} onChangeText={setStep3Description}
              />

              {/* Priority & Cost Type */}
              <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 15 }]}>Priority</Text>
              <View style={styles.row}>
                {['Normal', 'Urgent'].map(t => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.prioBtn, {
                      backgroundColor: orderTypeTop === t ? colors.primary : colors.inputBg,
                      borderColor: orderTypeTop === t ? colors.primary : colors.border
                    }]}
                    onPress={() => setOrderTypeTop(t)}
                  >
                    <Text style={{ color: orderTypeTop === t ? '#FFF' : colors.text, fontWeight: '600' }}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {costList.length > 0 && (
                <>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 15 }]}>Cost Type</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {costList.map(c => (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.costTag, {
                          width: '31%',
                          backgroundColor: orderTypeBottom === c.type ? colors.primary : colors.inputBg,
                          borderColor: orderTypeBottom === c.type ? colors.primary : colors.border
                        }]}
                        onPress={() => setOrderTypeBottom(c.type)}
                      >
                        <Text style={{ color: orderTypeBottom === c.type ? '#FFF' : colors.text, fontSize: 12 }} numberOfLines={1}>{c.type}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.primary }]} onPress={handlePlaceOrder}>
                <Text style={styles.primaryBtnText}>Confirm Order</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- IMAGE VIEWER MODAL --- */}
      <ImageViewerModal
        visible={imageViewer.visible}
        images={imageViewer.images}
        initialIndex={imageViewer.index}
        onClose={() => setImageViewer(v => ({ ...v, visible: false }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  centerEmpty: { alignItems: 'center', marginTop: 50 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 48, marginBottom: 16 },
  searchIcon: { width: 20, height: 20, marginRight: 10 },
  searchInput: { flex: 1, fontSize: 16, height: 48 },

  // Card
  card: { borderRadius: 16, marginBottom: 16, padding: 12, shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  cardContent: { flexDirection: 'row' },
  row: { flexDirection: 'row', gap: 16 },
  avatar: { width: 60, height: 60, borderRadius: 30, marginRight: 12, backgroundColor: '#ddd' },
  cardInfo: { flex: 1, justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardSub: { fontSize: 13 },
  ratingBadge: { backgroundColor: 'rgba(255, 215, 0, 0.4)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },

  // Modal Base
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalBackdrop: { flex: 1 },
  modalContent: {
    width: '100%',
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  closeX: { fontSize: 22, fontWeight: '600' },
  closeBtn: { padding: 4 },

  // Profile
  profileSection: { alignItems: 'center', marginBottom: 20 },
  largeAvatar: { width: 90, height: 90, borderRadius: 45, marginBottom: 8, borderWidth: 3 },
  profileName: { fontSize: 20, fontWeight: '700' },
  profileAddress: { fontSize: 14, textAlign: 'center' },

  // Fabrics Refined
  sectionContainer: { marginBottom: 24 },
  sectionTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12, paddingHorizontal: 4 },
  fabricCard: {
    width: 160,
    borderRadius: 16,
    marginRight: 16,
    elevation: 4,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    marginBottom: 10, // space for shadow
  },
  fabricImg: { width: '100%', height: 110, backgroundColor: '#ececec', borderTopRightRadius: 15, borderTopLeftRadius: 15 },
  fabricDetails: { padding: 12 },
  fabricBrand: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  fabricSub: { fontSize: 12, marginBottom: 8 },
  fabricRowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  fabricPrice: { fontSize: 14, fontWeight: '700' },
  fabricQty: { fontSize: 11, fontWeight: '500' },
  qtyBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  importedBadge: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, zIndex: 1 },
  importedText: { color: '#fff', fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  checkBadge: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', zIndex: 1, borderWidth: 1.5, borderColor: '#fff' },

  // Accordions
  accordion: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 12 },
  accordionTitle: { fontWeight: '600', fontSize: 15 },
  accordionContent: { marginTop: 5, padding: 10 },
  designRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 8, marginBottom: 6, elevation: 1 },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  warningText: { marginTop: 15, textAlign: 'center', fontSize: 12, fontStyle: 'italic' },
  whatsappBtn: { marginTop: 20, borderRadius: 12, padding: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', elevation: 2 },

  // Full Screen Modal (Order)
  fullScreenModal: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  fullScreenContent: { height: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  toggleRow: { flexDirection: 'row', marginBottom: 20, borderRadius: 10, padding: 4, overflow: 'hidden', backgroundColor: 'transparent' },
  toggleBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8, marginHorizontal: 2 },

  // Grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  measureCard: { width: '48%', padding: 10, borderRadius: 12, marginBottom: 10, minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  measureLeft: { alignItems: 'center', flex: 1, marginRight: 4 },
  measureIcon: { width: 50, height: 50, marginRight: 6 },
  measureLabel: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  measureValBox: { flexDirection: 'row', alignItems: 'center' },
  measureBig: { fontSize: 18, fontWeight: '700', marginRight: 2 },
  fraction: { alignItems: 'center', justifyContent: 'center' },

  // Form Elements
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15, marginBottom: 12 },
  prioBtn: { flex: 1, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, marginHorizontal: 2 },
  costTag: { height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1 },
  primaryBtn: { marginTop: 20, borderRadius: 12, padding: 16, alignItems: 'center', elevation: 4 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Features
  featCard: { padding: 12, borderRadius: 12, marginBottom: 10 },
  featTitle: { fontWeight: '700', marginBottom: 8 },
  optCard: { width: 100, height: 100, borderRadius: 12, marginRight: 10, alignItems: 'center', justifyContent: 'center', padding: 8 },
  featIconCard: { width: 50, height: 50, marginBottom: 8 },
  selectedFabricPreview: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10, marginBottom: 15 }
});

//