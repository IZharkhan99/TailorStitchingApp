import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  LayoutAnimation,
  ActivityIndicator,
  Alert,
  Modal,
  Image,
  Platform,
  UIManager,
  SafeAreaView,
  StatusBar,
  ScrollView,
  RefreshControl,
  Dimensions
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  updateDoc,
  getDocsFromCache,
  getDocsFromServer,
  query,
  where,
  getDocs
} from '@react-native-firebase/firestore';
import { useTheme } from '../ContextAPI/ThemeProvider';

// Enable LayoutAnimation for Android
// Note: setLayoutAnimationEnabledExperimental is a no-op in the New Architecture

const { width, height } = Dimensions.get('window');

export default function CustomerDashboard() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  // --- THEME & STYLING (Polished & Matched to Reference) ---
  const colors = useMemo(() => ({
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
    success: '#34C759',
    warning: '#FF9500',
    shadow: isDark ? '#000000' : '#8898AA',
    progressBarTrack: isDark ? '#333333' : '#EBF0F5',
    backdrop: 'rgba(0,0,0,0.5)',
  }), [isDark]);

  // --- STATE MANAGEMENT ---
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [expandedOrderIdx, setExpandedOrderIdx] = useState(null);
  const [remainingBalance, setRemainingBalance] = useState(0);
  const [ordersThisMonthCount, setOrdersThisMonthCount] = useState(0);

  // Modals
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [selectedTailor, setSelectedTailor] = useState(null);
  const [selectedRatingOrder, setSelectedRatingOrder] = useState(null);
  const [selectedRating, setSelectedRating] = useState(0);
  const [showRateBtn, setShowRateBtn] = useState(false);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [unpaidDetails, setUnpaidDetails] = useState([]);

  // --- INITIALIZATION ---
  useFocusEffect(
    useCallback(() => {
      initializeDashboard(true);
    }, [])
  );

  const initializeDashboard = async (forceRefresh = false) => {
    if (pendingOrders.length === 0) setLoading(true);
    try {
      await fetchCustomerData(forceRefresh);
    } catch (error) {
      console.error('Dashboard initialization error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    initializeDashboard(true);
  };

  // --- HELPER: Cache Strategy ---
  const fetchWithCacheStrategy = async (queryRef, forceServer) => {
    try {
      if (forceServer) throw new Error("Force Refresh");
      const snapshot = await getDocsFromCache(queryRef);
      if (snapshot.empty) throw new Error("Cache empty");
      return snapshot;
    } catch (e) {
      return await getDocsFromServer(queryRef);
    }
  };

  const parseDate = (dateVal) => {
    if (!dateVal) return null;
    if (dateVal.seconds) return new Date(dateVal.seconds * 1000);
    if (typeof dateVal === 'string') {
      const parts = dateVal.split(/[\s/:]+/);
      if (parts.length >= 3) {
        // Assume DD/MM/YYYY
        return new Date(parts[2], parts[1] - 1, parts[0]);
      }
    }
    return new Date(dateVal);
  };

  // --- DATA LOGIC ---
  const extractAmountStatus = (amountStatus) => {
    if (!amountStatus || typeof amountStatus !== 'object') return { paid: 0, unpaid: 0, hasAmountStatus: false };
    const paid = Number(amountStatus.Paid ?? amountStatus.paid ?? amountStatus.paidAmount ?? 0) || 0;
    const unpaid = Number(amountStatus.Unpaid ?? amountStatus.unPaid ?? amountStatus.unpaid ?? 0) || 0;
    return { paid, unpaid, hasAmountStatus: paid > 0 || unpaid > 0 };
  };

  const fetchCustomerData = async (forceRefresh = false) => {
    try {
      const app = getApp();
      const db = getFirestore(app);
      const session = await getUserSession();
      const phone = session?.phone;
      if (!phone) return;

      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      const usersRef = collection(db, 'UsersData');
      const tailorsQuery = query(usersRef, where('Role', '==', 'Tailor'));

      let tailorsDocsSnapshot;
      if (forceRefresh) {
        tailorsDocsSnapshot = await getDocsFromServer(tailorsQuery);
      } else {
        try {
          tailorsDocsSnapshot = await getDocsFromCache(tailorsQuery);
        } catch (e) {
          tailorsDocsSnapshot = await getDocsFromServer(tailorsQuery);
        }
        if (!tailorsDocsSnapshot || tailorsDocsSnapshot.empty) {
          tailorsDocsSnapshot = await getDocsFromServer(tailorsQuery);
        }
      }

      const tailorsDocs = tailorsDocsSnapshot.docs;

      const customerOrders = [];
      const unpaidList = [];
      let totalUnpaid = 0;
      let totalThisMonth = 0;

      for (const tailorDoc of tailorsDocs) {
        const tailorPhone = tailorDoc.id;
        const tData = tailorDoc.data();

        const orderRef = doc(db, 'UsersData', tailorPhone, 'PlaceOrders', phone);

        let orderSnap;
        if (forceRefresh) {
          orderSnap = await getDocFromServer(orderRef);
        } else {
          try {
            orderSnap = await getDocFromCache(orderRef);
          } catch (e) {
            orderSnap = await getDocFromServer(orderRef);
          }
          if (!orderSnap.exists) {
            orderSnap = await getDocFromServer(orderRef);
          }
        }

        if (!orderSnap.exists) continue;

        const orderDocData = orderSnap.data();
        const allOrders = orderDocData.orders || [];
        const filteredOrders = [];
        let tailorUnpaid = 0;
        let latestUnratedFinished = null;

        for (const order of allOrders) {
          const unpaid = Number(order?.AmountStatus?.Unpaid || 0);
          if (unpaid > 0) { // Only add to tailorUnpaid if there's an actual unpaid amount
            tailorUnpaid += unpaid;
          }

          const status = (order?.Status || '').toLowerCase();
          const orderDate = parseDate(order?.orderAt);
          const completeDate = parseDate(order?.completeAt);

          // --- UPDATED FILTERING ---
          // Keep orders if:
          // 1. They are not finished (pending, inprocess, complete)
          // 2. They are finished but have unpaid balance
          // For finished + unrated + no unpaid: only keep the LATEST one

          if (['pending', 'inprocess', 'complete'].includes(status)) {
            filteredOrders.push(order);
          } else if (status === 'finished') {
            if (unpaid > 0) {
              // Always show finished orders with unpaid dues
              filteredOrders.push(order);
            } else if (!order?.isRated) {
              // Track latest unrated finished order (no unpaid)
              // Compare by completeAt or orderAt to find the most recent
              if (!latestUnratedFinished) {
                latestUnratedFinished = order;
              } else {
                const currentDate = parseDate(order?.completeAt || order?.orderAt);
                const latestDate = parseDate(latestUnratedFinished.completeAt || latestUnratedFinished.orderAt);
                if (currentDate && latestDate && currentDate > latestDate) {
                  latestUnratedFinished = order;
                }
              }
            }
          }

          if (orderDate && orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear) {
            totalThisMonth++;
          }
        }

        // Add only the most recent unrated finished order (if any)
        if (latestUnratedFinished) {
          filteredOrders.push(latestUnratedFinished);
        }

        if (filteredOrders.length > 0) {
          customerOrders.push({
            tailorPhone,
            tailorShopName: tData.Name || tData.name || 'Tailor Shop',
            tailorImage: tData.Image || tData.image,
            tailorShopAddress: tData.Address || tData.address,
            orders: filteredOrders,
          });
        }

        if (tailorUnpaid > 0) {
          unpaidList.push({
            tailorName: tData.Name || tData.name || 'Tailor Shop',
            amount: tailorUnpaid,
            phone: tailorPhone
          });
        }
        totalUnpaid += tailorUnpaid; // Accumulate total unpaid across all tailors
      }
      console.log("--------------->>>>", JSON.stringify(customerOrders));
      setPendingOrders(customerOrders);
      setUnpaidDetails(unpaidList);
      setRemainingBalance(totalUnpaid);
      setOrdersThisMonthCount(totalThisMonth);
      // Determine if any order in common list needs rating
      const hasUnrated = customerOrders.some(c => c.orders.some(o => o.Status?.toLowerCase() === 'finished' && !o.isRated));
      setShowRateBtn(hasUnrated);

      if (totalUnpaid > 0 && forceRefresh) {
        setPaymentModalVisible(true);
      }

    } catch (err) {
      console.error('Fetch error:', err);
    }
  };

  // --- UI HELPERS ---
  const getOrderProgress = (order) => {
    const status = (order?.Status || '').toLowerCase();
    if (status === 'pending') return 0;
    if (status === 'inprocess') return 35;
    if (status === 'complete') return 100;
    if (status === 'finished') {
      const { paid, unpaid, hasAmountStatus } = extractAmountStatus(order?.AmountStatus);
      if (hasAmountStatus && (paid + unpaid > 0)) return Math.round((paid / (paid + unpaid)) * 100);
      return 100;
    }
    return 0;
  };

  const renderStatusPill = (order) => {
    const status = (order?.Status || '').toLowerCase();
    const unpaid = Number(order.AmountStatus?.Unpaid || 0); // Directly access unpaid
    let label = 'Unknown';
    let color = colors.subText;

    if (status === 'pending') { label = '⏳ Awaiting Start'; color = colors.warning; }
    else if (status === 'inprocess') { label = '🔧 In Process'; color = colors.primary; }
    else if (status === 'complete') { label = '✅ Completed'; color = colors.success; }
    else if (status === 'finished') {
      label = unpaid > 0 ? '📦 Delivered (Dues)' : '🎉 Paid & Delivered';
      color = colors.subText;
    }

    return (
      <View style={[styles.pill, { backgroundColor: color + '15' }]}>
        <Text style={[styles.pillText, { color: color }]}>{label}</Text>
      </View>
    );
  };

  const submitRating = async () => {
    if (!selectedRatingOrder || selectedRating === 0) return;
    setRatingLoading(true);
    try {
      const app = getApp();
      const db = getFirestore(app);
      const session = await getUserSession();
      const phone = session?.phone;
      const tailorPhone = selectedRatingOrder.tailorPhone;
      const tailorRef = doc(db, 'UsersData', tailorPhone);
      const tailorSnap = await getDoc(tailorRef);

      if (!tailorSnap.exists()) return;

      const orderRef = doc(db, 'UsersData', tailorPhone, 'PlaceOrders', phone);
      const orderSnap = await getDoc(orderRef);

      if (!orderSnap.exists()) return;

      // 1. Update the order in PlaceOrders
      const orderDocData = orderSnap.data();
      const updatedOrdersArray = (orderDocData.orders || []).map(o => {
        if (o.id === selectedRatingOrder.id) {
          return { ...o, isRated: true, rating: selectedRating };
        }
        return o;
      });

      await updateDoc(orderRef, { orders: updatedOrdersArray });

      // 2. Update the Tailor's average rating AND totalStars/ratingCount
      const currentMonth = new Date().toISOString().slice(0, 7);
      const data = tailorSnap.data();
      const currentRatings = data.Ratings || [];

      const newRating = { CustomerId: phone, Rate: selectedRating, Month: currentMonth, OrderId: selectedRatingOrder.id };
      const updatedRatings = [...currentRatings, newRating];

      const totalStars = (data.totalStars || 0) + selectedRating;
      const ratingCount = (data.ratingCount || 0) + 1;
      const avgRate = totalStars / ratingCount;

      await updateDoc(tailorRef, {
        Ratings: updatedRatings,
        totalStars: totalStars,
        ratingCount: ratingCount,
        avgRate: Math.min(5, Math.round(avgRate * 10) / 10),
      });

      Alert.alert('Success', 'Order rated successfully!');
      setRatingModalVisible(false);
      setSelectedRating(0);
      setSelectedRatingOrder(null);
      initializeDashboard(true);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to submit rating');
    } finally {
      setRatingLoading(false);
    }
  };

  const renderStatRow = (label, value, color) => (
    <View style={styles.statRow}>
      <Text style={[styles.statLabel, { color: colors.subText }]}>{label}</Text>
      <Text style={[styles.statValue, { color: color || colors.text }]}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. FINANCIAL SUMMARY CARD */}
        <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>My Dashboard</Text>
              <Text style={[styles.cardSubtitle, { color: colors.subText }]}>Overview & Status</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.highlightCard }]}>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                {ordersThisMonthCount} New
              </Text>
            </View>
          </View>

          <View style={styles.cardBody}>
            {renderStatRow("Active Orders", pendingOrders.reduce((acc, c) => acc + c.orders.length, 0), colors.primary)}
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <TouchableOpacity
              style={styles.statRow}
              onPress={() => remainingBalance > 0 && setPaymentModalVisible(true)}
              activeOpacity={remainingBalance > 0 ? 0.7 : 1}
            >
              <Text style={[styles.statLabel, { color: colors.subText }]}>Total Unpaid Dues</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.statValue, { color: remainingBalance > 0 ? colors.danger : colors.success }]}>
                  Rs. {remainingBalance}
                </Text>
                {remainingBalance > 0 && (
                  <View style={[styles.smallIconBtn, { backgroundColor: colors.danger + '15' }]}>
                    <Text style={{ fontSize: 10, color: colors.danger, fontWeight: '700' }}>PAY</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. ORDER LIST */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>CURRENT ORDERS</Text>

        {loading && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 20 }} />}

        {!loading && pendingOrders.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.card, padding: 30 }]}>
            <Text style={{ fontSize: 60, marginBottom: 20 }}>👔</Text>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No Orders Yet</Text>
            <Text style={[styles.emptySub, { color: colors.subText }]}>Ready to get something stitched? Discover professional tailors around you.</Text>
            <TouchableOpacity
              style={[styles.discoverBtn, { backgroundColor: colors.primary }]}
              onPress={() => navigation.navigate('Tailor')}
            >
              <Text style={styles.discoverBtnText}>Explore Tailors</Text>
            </TouchableOpacity>
          </View>
        ) : (
          pendingOrders.map((item, index) => {
            const isExpanded = expandedOrderIdx === index;
            const avgProgress = Math.round(item.orders.reduce((a, b) => a + getOrderProgress(b), 0) / item.orders.length) || 0;

            return (
              <View key={index} style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setExpandedOrderIdx(isExpanded ? null : index); }}
                >
                  <View style={styles.tailorHeader}>
                    <Image
                      source={item.tailorImage ? { uri: item.tailorImage } : { uri: 'https://via.placeholder.com/50' }}
                      style={styles.tailorImg}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tailorName, { color: colors.text }]}>{item.tailorShopName}</Text>
                      <Text style={{ color: colors.subText, fontSize: 13 }} numberOfLines={1}>{item.tailorShopAddress}</Text>
                    </View>
                    <View style={[styles.expandIcon, { backgroundColor: colors.background }]}>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{isExpanded ? '▲' : '▼'}</Text>
                    </View>
                  </View>

                  <View style={styles.progressContainer}>
                    <View style={[styles.progressBarTrack, { backgroundColor: colors.progressBarTrack }]}>
                      <View style={[styles.progressBarFill, { width: `${avgProgress}%`, backgroundColor: colors.primary }]} />
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                      <Text style={{ color: colors.subText, fontSize: 11, fontWeight: '600' }}>Progress</Text>
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{avgProgress}%</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={{ marginTop: 16 }}>
                    <View style={[styles.divider, { backgroundColor: colors.divider, marginBottom: 12 }]} />
                    {item.orders.map((order, idx) => (
                      <View key={idx} style={[styles.orderItem, { backgroundColor: colors.highlightCard, borderColor: colors.border }]}>
                        <View style={styles.orderRow}>
                          <Text style={[styles.orderType, { color: colors.text }]}>
                            {order.orderType}
                            {order.orderType === 'Urgent' && <Text style={{ color: colors.danger }}> • URGENT</Text>}
                          </Text>
                          {renderStatusPill(order)}
                        </View>
                        <Text style={{ color: colors.subText, fontSize: 13, marginTop: 6 }}>
                          {order.color ? `Color: ${order.color} • ` : ''}{order.clothType}
                        </Text>
                        {order.additionalInstructions ? (
                          <Text style={{ color: colors.subText, fontStyle: 'italic', fontSize: 12, marginTop: 4 }}>"{order.additionalInstructions}"</Text>
                        ) : null}

                        {/* --- RATE NOW BUTTON --- */}
                        {order.Status?.toLowerCase() === 'finished' && (
                          <TouchableOpacity
                            style={[styles.miniRateBtn, { backgroundColor: order.isRated ? colors.success + '20' : colors.warning }]}
                            onPress={() => {
                              if (order.isRated) return;
                              setSelectedRatingOrder({ ...order, tailorPhone: item.tailorPhone, tailorShopName: item.tailorShopName });
                              setRatingModalVisible(true);
                            }}
                            activeOpacity={order.isRated ? 1 : 0.7}
                          >
                            <Text style={[styles.miniRateBtnText, { color: order.isRated ? colors.success : '#FFF' }]}>
                              {order.isRated ? `Rated ★ ${order.rating}` : '★ Rate Now'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })
        )}

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* --- PAYMENT MODAL (Bottom Sheet Style) --- */}
      <Modal visible={paymentModalVisible} transparent animationType="slide" onRequestClose={() => setPaymentModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.backdrop }]}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setPaymentModalVisible(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />

            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Outstanding Dues</Text>
              <TouchableOpacity onPress={() => setPaymentModalVisible(false)} style={styles.closeButton}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={{ color: colors.subText, marginBottom: 20, fontSize: 14, lineHeight: 20 }}>
              You have unpaid balances with the following tailors. Please settle them to ensure timely delivery.
            </Text>

            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {unpaidDetails.map((u, i) => (
                <View key={i} style={[styles.listItem, { borderBottomColor: colors.divider }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={[styles.dot, { backgroundColor: colors.danger }]} />
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{u.tailorName}</Text>
                  </View>
                  <Text style={[styles.itemValue, { color: colors.danger }]}>Rs. {u.amount}</Text>
                </View>
              ))}
            </ScrollView>

            <View style={[styles.totalRow, { backgroundColor: colors.highlightCard }]}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>TOTAL DUE</Text>
              <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 20 }}>Rs. {remainingBalance}</Text>
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary }]}
              onPress={() => setPaymentModalVisible(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryButtonText}>I Understand</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- RATING MODAL (Centered Alert Style) --- */}
      <Modal visible={ratingModalVisible} transparent animationType="fade" onRequestClose={() => setRatingModalVisible(false)}>
        <View style={[styles.centeredModalOverlay, { backgroundColor: colors.backdrop }]}>
          <View style={[styles.alertBox, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.warning + '20' }]}>
              <Text style={{ fontSize: 32 }}>⭐</Text>
            </View>

            <Text style={[styles.modalTitle, { color: colors.text }]}>Rate Order</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              How was your experience with {selectedRatingOrder?.tailorShopName} for your {selectedRatingOrder?.clothType} order?
            </Text>

            <View style={styles.starContainer}>
              {[1, 2, 3, 4, 5].map(star => (
                <TouchableOpacity key={star} onPress={() => setSelectedRating(star)} activeOpacity={0.7}>
                  <Text style={{ fontSize: 36, color: star <= selectedRating ? '#FFD700' : colors.border, marginHorizontal: 4 }}>★</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setRatingModalVisible(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: selectedRating > 0 && !ratingLoading ? colors.primary : colors.border, flex: 1, marginLeft: 8 }]}
                onPress={submitRating}
                disabled={selectedRating === 0 || ratingLoading}
              >
                {ratingLoading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Submit</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView >
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },

  // Cards
  card: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  cardTitle: { fontSize: 22, fontWeight: '800', letterSpacing: 0.5 },
  cardSubtitle: { fontSize: 13, fontWeight: '500', marginTop: 2 },
  cardBody: { marginTop: 5 },

  // Tailor List Item
  tailorHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  tailorImg: { width: 48, height: 48, borderRadius: 24, marginRight: 14, backgroundColor: '#eee' },
  tailorName: { fontSize: 17, fontWeight: '700', marginBottom: 2 },
  expandIcon: { padding: 6, borderRadius: 8, marginLeft: 10 },

  // Stats
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  statLabel: { fontSize: 15, fontWeight: '500' },
  statValue: { fontSize: 18, fontWeight: '700' },
  divider: { height: 1, width: '100%', marginVertical: 10 },
  smallIconBtn: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },

  // Progress
  progressContainer: { marginTop: 0 },
  progressBarTrack: { height: 8, borderRadius: 4, width: '100%', overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 4 },

  // Order Detail
  orderItem: { padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 10 },
  orderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderType: { fontWeight: '700', fontSize: 15 },

  // Section
  sectionHeader: { fontSize: 13, fontWeight: '700', marginBottom: 16, marginTop: 10, letterSpacing: 1.2, textTransform: 'uppercase' },
  emptyState: { padding: 40, alignItems: 'center', borderRadius: 24, justifyContent: 'center', marginTop: 10 },
  emptyTitle: { fontSize: 24, fontWeight: '800', marginBottom: 10 },
  emptySub: { fontSize: 16, textAlign: 'center', marginBottom: 30, lineHeight: 24, paddingHorizontal: 20 },
  discoverBtn: { paddingHorizontal: 32, paddingVertical: 16, borderRadius: 14, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  discoverBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },

  // Buttons & Badge
  actionBtn: { borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginBottom: 24, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  actionBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  pillText: { fontSize: 11, fontWeight: '700' },

  // Pending Ratings
  ratingCard: {
    width: 200,
    borderRadius: 16,
    padding: 12,
    marginRight: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  ratingCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  ratingTailorImg: { width: 36, height: 36, borderRadius: 18, marginRight: 10, backgroundColor: '#eee' },
  ratingTailorName: { fontSize: 14, fontWeight: '700' },
  rateTag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },

  miniRateBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    //shadowOffset: { width: 0, height: 2 },
    //shadowOpacity: 0.1,
    //shadowRadius: 4,
    //elevation: 2,
  },
  miniRateBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  // Modals - General
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  centeredModalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalBackdrop: { flex: 1 },

  // Bottom Sheet (Payment)
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '45%',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sheetTitle: { fontSize: 22, fontWeight: '700' },
  closeButton: { padding: 4 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  itemTitle: { fontSize: 16, fontWeight: '600' },
  itemValue: { fontSize: 16, fontWeight: '700' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderRadius: 12, marginVertical: 20, alignItems: 'center' },
  primaryButton: { borderRadius: 12, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Alert Box (Rating)
  alertBox: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 22, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  modalMessage: { fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22, opacity: 0.8 },
  starContainer: { flexDirection: 'row', marginBottom: 24 },
  modalActionRow: { flexDirection: 'row', width: '100%' },
  modalButton: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalButtonText: { fontSize: 16, fontWeight: '600' },
});