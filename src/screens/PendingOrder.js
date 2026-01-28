import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Modal,
  Image,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TextInput,
  ScrollView,
  Alert,
  Linking,
  ActivityIndicator,
  Dimensions,
  RefreshControl
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  getDocsFromCache,
  getDocsFromServer
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';
import AppIcons from '../Components/AppIcons';
import SendPushNotification from '../Components/SendPushNotification';
import formatDateTime from '../Components/formateDateTime';
import ImageViewerModal from '../Components/ImageViewerModal';

const { width } = Dimensions.get('window');

const icons = {
  search: require('./../Resource/search.png'),
  close: require('./../Resource/Close.png'),
  profile: require('./../Resource/profile.png'),
  trash: require('./../Resource/trash.png'),
};

const PendingOrder = ({ navigation, route }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // --- THEME & COLORS ---
  const colors = {
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    divider: isDark ? '#333333' : '#F0F0F0',
    primary: '#007AFF',
    danger: '#FF3B30',
    success: '#34C759',
    urgent: '#FF3B30',
    highlight: isDark ? '#1A2A3A' : '#E0F7FF',
    overlay: 'rgba(0,0,0,0.6)',
    featureBg: isDark ? '#2C2C2C' : '#f8f9fa',
    shadow: isDark ? '#000000' : '#8898AA',
  };

  // --- STATE ---
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [actionOrder, setActionOrder] = useState(null); // For the options modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState(null);

  // Toggle states within modal
  const [showGarment, setShowGarment] = useState({});
  const [expandedOrders, setExpandedOrders] = useState({});

  const [showImage, setShowImage] = useState(false);

  // --- DATA FETCHING STRATEGY ---
  const fetchWithCacheStrategy = async (queryRef, forceServer = false) => {
    try {
      if (forceServer) throw new Error("Force Refresh");
      const snapshot = await getDocsFromCache(queryRef);
      if (snapshot.empty) throw new Error("Cache empty");
      return snapshot;
    } catch (e) {
      return await getDocsFromServer(queryRef);
    }
  };

  const fetchOrders = async (forceRefresh = false) => {
    if (!forceRefresh) setLoading(true);
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) {
        setLoading(false);
        return;
      }

      const app = getApp();
      const db = getFirestore(app);
      const ordersRef = collection(db, 'UsersData', uniquePhone, 'PlaceOrders');
      const q = query(ordersRef);

      const snapshot = await fetchWithCacheStrategy(q, forceRefresh);
      const grouped = {};

      snapshot.docs.forEach(docSnapshot => {
        const customerData = docSnapshot.data();
        const customerId = docSnapshot.id;

        if (customerData.orders && Array.isArray(customerData.orders)) {
          const pendingOrders = customerData.orders.filter(
            o => o.Status === 'pending' || o.Status === 'inprocess'
          );

          if (pendingOrders.length > 0) {
            // Create a unique key to group by customer details
            const key = `${customerData.phone}_${customerId}`;
            grouped[key] = {
              id: customerId,
              ...customerData,
              orders: pendingOrders,
              // Store full orders array for updates/deletions logic
              allOrdersRef: customerData.orders
            };
          }
        }
      });

      const orderList = Object.values(grouped);
      setOrders(orderList);

      // Apply filter immediately to ensure UI consistency
      if (search.trim()) {
        applyFilter(search, orderList);
      } else {
        setFilteredOrders(orderList);
      }

    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders(true);
  };

  // --- SEARCH FILTER ---
  const applyFilter = (text, dataList) => {
    if (text.trim()) {
      const lower = text.toLowerCase();
      const filtered = dataList.filter(item =>
        item.name?.toLowerCase().includes(lower) ||
        item.phone?.toString().includes(lower)
      );
      setFilteredOrders(filtered);
    } else {
      setFilteredOrders(dataList);
    }
  };

  useEffect(() => {
    applyFilter(search, orders);
  }, [search, orders]);

  // --- RESET EXPANSION STATE ON CUSTOMER SELECT ---
  useEffect(() => {
    if (selectedCustomer) {
      setShowGarment({});
      // If only one order, expand it by default. Otherwise, collapse all.
      if (selectedCustomer.orders && selectedCustomer.orders.length === 1) {
        setExpandedOrders({ [selectedCustomer.orders[0].id]: true });
      } else {
        setExpandedOrders({});
      }
    }
  }, [selectedCustomer]);

  // --- ACTIONS ---

  const handleCompleteOrder = async (orderId, newStatus) => {
    try {
      const session = await getUserSession();
      const db = getFirestore();
      const uniquePhone = session?.phone;
      const customerDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', selectedCustomer.id);

      const updatedOrders = selectedCustomer.allOrdersRef.map(o => {
        if (String(o.id) === String(orderId)) {
          return { ...o, Status: newStatus.toLowerCase(), CompletedAt: formatDateTime() };
        }
        return o;
      });

      await updateDoc(customerDocRef, { orders: updatedOrders });

      // Close options modal if open
      if (actionOrder) setActionOrder(null);

      Alert.alert("Success", `Order marked as ${newStatus}`);

      // Send Notification
      SendPushNotification(
        selectedCustomer.phone,
        "Tailor Stitching App 👔",
        `Your order has been ${newStatus} successfully!`,
        { type: "message", senderName: "Tailor", senderPhone: uniquePhone }
      );

      // If it was the last order, close modal
      const remaining = updatedOrders.filter(o => o.Status === 'pending' || o.Status === 'inprocess');
      if (remaining.length === 0) setSelectedCustomer(null);

      // Refresh data to reflect changes
      fetchOrders(true);

    } catch (error) {
      console.error('Update Status Error:', error);
      Alert.alert("Error", "Failed to update status.");
    }
  };

  const promptDeleteOrder = () => {
    if (actionOrder) {
      setOrderToDelete(actionOrder);
      setActionOrder(null);
      setShowDeleteModal(true);
    }
  };

  const performDeleteOrder = async () => {
    if (!orderToDelete || !selectedCustomer) return;

    try {
      const session = await getUserSession();
      const db = getFirestore();
      const uniquePhone = session?.phone;
      const customerDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', selectedCustomer.id);

      const newOrders = selectedCustomer.allOrdersRef.filter(o => o.id !== orderToDelete.id);

      if (newOrders.length === 0) {
        await deleteDoc(customerDocRef);
        setSelectedCustomer(null);
      } else {
        await updateDoc(customerDocRef, { orders: newOrders });
      }

      setShowDeleteModal(false);
      setOrderToDelete(null);

      // Refresh data to reflect changes
      fetchOrders(true);

    } catch (e) {
      console.error('Delete Error', e);
      Alert.alert('Error', 'Failed to delete order.');
      setShowDeleteModal(false);
    }
  };

  const handleUpdateNavigation = () => {
    if (!actionOrder) return;
    const orderDetails = {
      name: selectedCustomer.name,
      phone: selectedCustomer.phone,
      address: selectedCustomer.address,
      image: selectedCustomer.image,
      order: actionOrder,
    };

    setActionOrder(null);
    setSelectedCustomer(null);

    navigation.navigate('Main', {
      screen: 'Add',
      params: { orderDetails },
    });
  };

  const handleMessage = () => {
    navigation.navigate("ChatScreen", {
      receiverPhone: selectedCustomer.phone,
      receiverName: selectedCustomer.name,
      receiverImage: selectedCustomer.image,
    });

  };

  // --- RENDER HELPERS ---

  const renderItem = useCallback(({ item }) => {
    const isUrgent = item.orders.some(o => o.orderType === 'Urgent');

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setSelectedCustomer(item)}
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: isDark ? 1 : 0 }]}
      >
        <View style={styles.cardInner}>
          <Image
            source={item.image ? { uri: item.image } : icons.profile}
            style={[styles.avatar, { borderColor: isUrgent ? colors.urgent : colors.border }]}
          />
          <View style={styles.cardInfo}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.nameText, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
              {isUrgent && <View style={styles.urgentBadge}><Text style={styles.urgentText}>URGENT</Text></View>}
            </View>
            <Text style={[styles.subText, { color: colors.subText }]}>{item.phone}</Text>
            <Text style={[styles.subText, { color: colors.primary }]}>
              {item.orders.length} Pending Order{item.orders.length > 1 ? 's' : ''}
            </Text>
          </View>
          <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
        </View>
      </TouchableOpacity>
    );
  }, [colors, isDark]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Search Bar */}
      <View style={[styles.headerContainer]}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search customers..."
            placeholderTextColor={colors.placeholder}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Image source={icons.close} style={[styles.clearIcon, { tintColor: colors.subText }]} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Main List */}
      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredOrders}
          renderItem={renderItem}
          keyExtractor={item => `${item.id}_${item.orders.length}`}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={{ color: colors.subText }}>No pending orders found</Text>
            </View>
          }
        />
      )}

      {/* --- CUSTOMER DETAILS MODAL (Bottom Sheet) --- */}
      <Modal
        visible={!!selectedCustomer}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedCustomer(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setSelectedCustomer(null)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '90%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Order Details</Text>
              <TouchableOpacity onPress={() => setSelectedCustomer(null)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedCustomer && (
              <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                {/* Customer Info */}
                <View style={[styles.customerSummary, { borderColor: colors.border }]}>
                  <TouchableOpacity onPress={() => setShowImage(true)}>
                    <Image source={selectedCustomer.image ? { uri: selectedCustomer.image } : icons.profile} style={styles.summaryAvatar} />
                  </TouchableOpacity>
                  <View style={styles.customerInfo}>
                    <Text style={[styles.summaryName, { color: colors.text }]}>{selectedCustomer.name}</Text>
                    <Text style={[styles.summarySub, { color: colors.subText }]}>{selectedCustomer.phone}</Text>
                    <Text style={[styles.summarySub, { color: colors.subText }]} numberOfLines={1}>{selectedCustomer.address}</Text>
                  </View>
                  <TouchableOpacity onPress={handleMessage} style={styles.waBtn}>
                    <AppIcons name={"chat2"} size={25} />
                  </TouchableOpacity>
                </View>

                {/* Orders List */}
                {selectedCustomer.orders.map((order, idx) => {
                  const isExpanded = expandedOrders[order.id];
                  return (
                    <View
                      key={idx}
                      style={[styles.orderCard, {
                        backgroundColor: order.orderType === 'Urgent' ? (isDark ? '#3E1818' : '#FFF0F0') : colors.inputBg,
                        borderColor: order.orderType === 'Urgent' ? colors.urgent : colors.border
                      }]}
                    >
                      {/* Order Header - Clickable for Collapse/Expand */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => setExpandedOrders(prev => ({ ...prev, [order.id]: !prev[order.id] }))}
                        style={[styles.orderHeader, { marginBottom: isExpanded ? 8 : 0 }]}
                      >
                        <Text style={[styles.designType, { color: colors.text }]}>{order.design?.designType || 'Custom Design'}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>

                          <View style={{ backgroundColor: "#007AFF", padding: 5, borderRadius: 5 }}>
                            <Text style={styles.statusText}>{order.Status}</Text>
                          </View>
                          <Text> </Text>
                          <View style={[styles.statusBadge, { backgroundColor: order.orderType === 'Urgent' ? colors.urgent : colors.success, marginRight: 8 }]}>
                            <Text style={styles.statusText}>{order.orderType}</Text>
                          </View>
                          <Text style={{ fontSize: 14, color: colors.subText }}>{isExpanded ? '▲' : '▼'}</Text>
                        </View>
                      </TouchableOpacity>

                      {/* Collapsible Content */}
                      {isExpanded && (
                        <View>
                          <Text style={[styles.orderDetailText, { color: colors.subText }]}>Cloth: <Text style={{ color: colors.text }}>{order.clothType}</Text></Text>
                          <Text style={[styles.orderDetailText, { color: colors.subText }]}>Date: <Text style={{ color: colors.text }}>{order.orderAt}</Text></Text>
                          {order.additionalInstructions ? (
                            <Text style={[styles.orderDetailText, { color: colors.text, fontStyle: 'italic', marginTop: 4 }]}>Note: {order.additionalInstructions}</Text>
                          ) : null}

                          {/* Measurements - SHOWN BY DEFAULT */}
                          <View style={styles.measurementsContainer}>
                            <Text style={[styles.sectionTitle, { color: colors.primary }]}>Measurements</Text>
                            <View style={styles.measurementGrid}>
                              {order.design?.measurements?.map((m, i) => (
                                <View key={i} style={[styles.measurementBox, { backgroundColor: colors.card }]}>
                                  {/* Left Side: Icon & Name */}
                                  <View style={styles.mIconContainer}>
                                    <AppIcons name={m.iconName || 'no'} size={50} style={styles.mIcon} />
                                    <Text style={[styles.mLabel, { color: colors.subText }]} numberOfLines={1}>{m.fieldName}</Text>
                                  </View>

                                  {/* Right Side: Values */}
                                  <View style={[styles.mValueRow, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)' }]}>
                                    <Text style={[styles.mValueMain, { color: colors.text }]}>{m.x || '00'}</Text>
                                    {(m.y || m.z) && (
                                      <View style={styles.mValueStack}>
                                        <Text style={[styles.mValueSmall, { color: colors.text }]}>{m.y || '-'}</Text>
                                        <View style={[styles.mValueDivider, { backgroundColor: colors.subText }]} />
                                        <Text style={[styles.mValueSmall, { color: colors.text }]}>{m.z || '-'}</Text>
                                      </View>
                                    )}
                                  </View>
                                </View>
                              ))}
                            </View>
                          </View>

                          {/* Garment Features Toggle */}
                          <TouchableOpacity
                            onPress={() => setShowGarment(p => ({ ...p, [order.id]: !p[order.id] }))}
                            style={[styles.toggleBtn, { borderColor: colors.border }]}
                          >
                            <Text style={{ color: colors.primary, fontWeight: '600' }}>
                              {showGarment[order.id] ? 'Hide Details' : 'Show Garment Features'}
                            </Text>
                          </TouchableOpacity>

                          {showGarment[order.id] && (
                            <View style={styles.garmentContainer}>
                              {order.design?.garmentFeatures?.map((f, i) => (
                                <View key={i} style={[styles.featureRow, { borderBottomColor: colors.divider }]}>
                                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{f.section}</Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    {f.option?.iconName ? (
                                      <AppIcons name={f.option.iconName} size={50} style={{ marginRight: 8 }} />
                                    ) : null}
                                    <Text style={{ color: colors.subText, fontSize: 13 }}>{f.option?.name || 'N/A'}</Text>
                                  </View>
                                </View>
                              ))}
                            </View>
                          )}

                          {/* Actions Row */}
                          <View style={styles.actionRow}>
                            <TouchableOpacity
                              style={[styles.primaryAction, { backgroundColor: colors.primary }]}
                              onPress={() => handleCompleteOrder(order.id, 'InProcess')}
                            >
                              <Text style={styles.btnTextWhite}>Print / Process</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[styles.iconAction, { backgroundColor: colors.primary }]}
                              onPress={() => setActionOrder(order)}
                            >
                              <Text style={{ color: '#FFF', fontWeight: 'bold' }}>•••</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* --- OPTIONS MODAL (Bottom Sheet) --- */}
      <Modal
        visible={!!actionOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setActionOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setActionOrder(null)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Order Options</Text>
              <TouchableOpacity onPress={() => setActionOrder(null)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingBottom: 20 }}>
              <TouchableOpacity style={[styles.actionSheetRow, { borderBottomColor: colors.divider }]} onPress={() => handleCompleteOrder(actionOrder.id, 'Complete')}>
                <Text style={[styles.actionSheetText, { color: colors.success }]}>Mark as Completed</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.actionSheetRow, { borderBottomColor: colors.divider }]} onPress={handleUpdateNavigation}>
                <Text style={[styles.actionSheetText, { color: colors.primary }]}>Edit Order</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.actionSheetRow, { borderBottomWidth: 0 }]} onPress={promptDeleteOrder}>
                <Text style={[styles.actionSheetText, { color: colors.danger }]}>Delete Order</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- DELETE CONFIRMATION MODAL (Alert Style) --- */}
      <Modal visible={showDeleteModal} transparent animationType="fade" onRequestClose={() => setShowDeleteModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Delete Order</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              Are you sure? This cannot be undone.
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={performDeleteOrder}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ImageViewerModal
        visible={showImage}
        imageUri={selectedCustomer?.image}
        onClose={() => setShowImage(false)}
      />

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Header
  headerContainer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 10, paddingHorizontal: 12, borderWidth: 1 },
  searchIcon: { width: 18, height: 18, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 16, height: '100%', padding: 0 },
  clearIcon: { width: 16, height: 16, opacity: 0.6 },

  // List
  listContent: { paddingHorizontal: 16, paddingBottom: 100 },
  emptyContainer: { alignItems: 'center', marginTop: 50 },
  card: { borderRadius: 12, marginBottom: 12, elevation: 2, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardInner: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  avatar: { width: 55, height: 55, borderRadius: 27.5, borderWidth: 2, backgroundColor: '#eee' },
  cardInfo: { flex: 1, marginLeft: 14, justifyContent: 'center' },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
  nameText: { fontSize: 16, fontWeight: '600', marginBottom: 2, maxWidth: '70%' },
  urgentBadge: { backgroundColor: '#FF3B30', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  urgentText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  subText: { fontSize: 13, marginTop: 1 },
  chevron: { fontSize: 22, opacity: 0.5, marginRight: 4 },

  // --- NEW MODAL STYLES (Matched to Profile.js) ---
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  modalBackdrop: {
    flex: 1
  },
  // Bottom Sheet Style
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '20%',
    maxHeight: '95%',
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
  // Alert Style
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
  // Action Sheet Rows
  actionSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  actionSheetText: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 12,
  },

  // Customer Summary in Modal
  customerSummary: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 16 },
  summaryAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12, backgroundColor: '#eee' },
  customerInfo: { flex: 1 },
  summaryName: { fontSize: 16, fontWeight: 'bold' },
  summarySub: { fontSize: 12 },
  waBtn: { marginLeft: 'auto', padding: 8 },

  // Order Card in Modal
  orderCard: { borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1 },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  designType: { fontSize: 16, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusText: { color: '#FFF', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  orderDetailText: { fontSize: 14, marginBottom: 2 },

  // Measurements
  measurementsContainer: { marginTop: 12 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  measurementGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  // UPDATED MEASUREMENT STYLES
  measurementBox: {
    width: '48%',
    borderRadius: 8,
    padding: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  mIconContainer: {
    alignItems: 'center',
    width: 50,
    justifyContent: 'center'
  },
  mIcon: {
    marginBottom: 2,
    opacity: 0.9
  },
  mLabel: {
    fontSize: 10,
    textAlign: 'center',
    width: '100%'
  },

  // Measurement Values Styling
  mValueRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    paddingVertical: 4,
    height: '100%'
  },
  mValueMain: { fontSize: 20, fontWeight: 'bold' },
  mValueStack: { flexDirection: 'column', marginLeft: 6, justifyContent: 'center', alignItems: 'center' },
  mValueSmall: { fontSize: 11, lineHeight: 12, fontWeight: '600' },
  mValueDivider: { width: 14, height: 1, marginVertical: 2 },

  // Garment & Toggle
  toggleBtn: { marginTop: 12, paddingVertical: 8, borderTopWidth: 1, alignItems: 'center' },
  garmentContainer: { marginTop: 4, paddingHorizontal: 4 },
  featureRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5 },

  // Actions
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  primaryAction: { flex: 1, padding: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconAction: { width: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  btnTextWhite: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
});

export default PendingOrder;