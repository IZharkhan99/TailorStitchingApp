import React, { useState, useCallback, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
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
import { db } from '../Firebase/FirebaseConfig';
import {
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  query,
  where,
  getDocsFromCache,
  getDocsFromServer
} from 'firebase/firestore';
import { useTheme } from '../ContextAPI/ThemeProvider';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width } = Dimensions.get('window');

export default function CustomerDashboard() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  // --- THEME & STYLING (Matched with Reference) ---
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
    success: '#34C759',
    warning: '#FF9500',
    shadow: isDark ? '#000000' : '#8898AA',
    progressBarTrack: isDark ? '#333333' : '#EBF0F5',
  };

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
  const [selectedRating, setSelectedRating] = useState(0);
  const [showRateBtn, setShowRateBtn] = useState(false);
  const [unpaidDetails, setUnpaidDetails] = useState([]);

  // --- INITIALIZATION ---
  useFocusEffect(
    useCallback(() => {
      initializeDashboard();
    }, [])
  );

  const initializeDashboard = async (forceRefresh = false) => {
    if (!forceRefresh) setLoading(true);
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

  // --- DATA LOGIC ---
  const extractAmountStatus = (amountStatus) => {
    if (!amountStatus || typeof amountStatus !== 'object') return { paid: 0, unpaid: 0, hasAmountStatus: false };
    const paid = Number(amountStatus.Paid ?? amountStatus.paid ?? amountStatus.paidAmount ?? 0) || 0;
    const unpaid = Number(amountStatus.Unpaid ?? amountStatus.unPaid ?? amountStatus.unpaid ?? 0) || 0;
    return { paid, unpaid, hasAmountStatus: paid > 0 || unpaid > 0 };
  };

  const fetchCustomerData = async (forceRefresh) => {
    try {
      const session = await getUserSession();
      const phone = session?.phone;
      if (!phone) return;

      // Fetch all users to find Tailors (Optimized with Query if possible, fallback to client filter)
      // Note: In a real prod env, a compound index on 'Role' is recommended.
      const usersRef = collection(db, 'UsersData');
      const usersSnap = await fetchWithCacheStrategy(usersRef, forceRefresh);
      
      const tailorsDocs = usersSnap.docs.filter(d => d.data()?.Role === 'Tailor');

      const customerOrders = [];
      const unpaidList = [];
      let totalUnpaid = 0;
      let totalThisMonth = 0;
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      const currentMonthStr = now.toISOString().slice(0, 7);
      let canRate = false;

      for (const tailorDoc of tailorsDocs) {
        const tailorPhone = tailorDoc.id;
        const tData = tailorDoc.data();
        
        const orderDocRef = doc(db, 'UsersData', tailorPhone, 'PlaceOrders', phone);
        // Fetch specific order doc (try cache first for speed)
        const orderDocSnap = await getDoc(orderDocRef).catch(() => null);
        
        if (!orderDocSnap || !orderDocSnap.exists()) continue;

        const docData = orderDocSnap.data();
        const allOrders = Array.isArray(docData.orders) ? docData.orders : [];
        const filteredOrders = [];
        let tailorUnpaid = 0;

        for (const order of allOrders) {
          const { unpaid } = extractAmountStatus(order?.AmountStatus);
          if (!order?.Status) continue;
          
          const status = order.Status.toLowerCase();
          // Display logic: Active orders OR finished orders with debt
          if (['pending', 'inprocess', 'complete'].includes(status) || (status === 'finished' && unpaid > 0)) {
            filteredOrders.push(order);
          }

          if (unpaid > 0) {
             totalUnpaid += unpaid;
             tailorUnpaid += unpaid;
          }

          // Date parsing for stats
          let orderDate = null;
          if (order.orderAt?.seconds) {
            orderDate = new Date(order.orderAt.seconds * 1000);
          } else if (typeof order.orderAt === 'string') {
             // Basic string parsing fallback
             const parts = order.orderAt.split(/[\s/:]+/);
             if (parts.length >= 3) {
                // Assuming DD/MM/YYYY format based on context
                orderDate = new Date(parts[2], parts[1]-1, parts[0]);
             }
          }

          if (orderDate && orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear) {
            totalThisMonth++;
          }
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

        // Rating Check
        const ratings = tData.Ratings || [];
        const alreadyRated = ratings.some(r => r.CustomerId === phone && r.Month === currentMonthStr);
        if (!alreadyRated && filteredOrders.length > 0) canRate = true;
      }

      setPendingOrders(customerOrders);
      setUnpaidDetails(unpaidList);
      setRemainingBalance(totalUnpaid);
      setOrdersThisMonthCount(totalThisMonth);
      setShowRateBtn(canRate);

      // Trigger Payment Modal if debt exists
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

  const getProgressColor = (status) => {
    switch(status?.toLowerCase()) {
      case 'pending': return colors.warning;
      case 'inprocess': return colors.primary;
      case 'complete': return colors.success;
      default: return colors.subText;
    }
  };

  const renderStatusPill = (order) => {
    const status = (order?.Status || '').toLowerCase();
    const { unpaid } = extractAmountStatus(order?.AmountStatus);
    let label = 'Unknown';
    let color = colors.subText;

    if (status === 'pending') { label = '⏳ Awaiting Start'; color = colors.warning; }
    else if (status === 'inprocess') { label = '🔧 In Process'; color = colors.primary; }
    else if (status === 'complete') { label = '✅ Completed'; color = colors.success; }
    else if (status === 'finished') {
       label = unpaid > 0 ? '📦 Delivered (Due)' : '🎉 Paid & Delivered';
       color = colors.subText;
    }

    return (
      <View style={[styles.pill, { backgroundColor: color + '20' }]}>
        <Text style={[styles.pillText, { color: color }]}>{label}</Text>
      </View>
    );
  };

  const submitRating = async () => {
    if (!selectedTailor || selectedRating === 0) return;
    try {
      const session = await getUserSession();
      const tailorRef = doc(db, 'UsersData', selectedTailor.tailorPhone);
      const tailorSnap = await getDoc(tailorRef);
      
      if (!tailorSnap.exists()) return;
      
      const currentMonth = new Date().toISOString().slice(0, 7);
      const data = tailorSnap.data();
      const currentRatings = data.Ratings || [];

      const newRating = { CustomerId: session.phone, Rate: selectedRating, Month: currentMonth };
      const updatedRatings = [...currentRatings, newRating];
      const avgRate = updatedRatings.reduce((sum, r) => sum + r.Rate, 0) / updatedRatings.length;

      await updateDoc(tailorRef, {
        Ratings: updatedRatings,
        avgRate: Math.min(5, Math.round(avgRate * 10) / 10),
      });

      Alert.alert('Success', 'Tailor rated successfully!');
      setRatingModalVisible(false);
      setShowRateBtn(false);
    } catch (e) {
      Alert.alert('Error', 'Failed to submit rating');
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
      >
        {/* 1. FINANCIAL SUMMARY CARD */}
        <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>My Dashboard</Text>
            <Text style={[styles.badge, { backgroundColor: colors.highlightCard, color: colors.primary }]}>
               {ordersThisMonthCount} New this month
            </Text>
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
               <View style={{flexDirection:'row', alignItems:'center'}}>
                  <Text style={[styles.statValue, { color: remainingBalance > 0 ? colors.danger : colors.success }]}>
                    Rs. {remainingBalance}
                  </Text>
                  {remainingBalance > 0 && <Text style={{fontSize: 12, color: colors.primary, marginLeft: 5}}> (Pay) ›</Text>}
               </View>
             </TouchableOpacity>
          </View>
        </View>

        {/* 2. RATE ACTION */}
        {showRateBtn && pendingOrders.length > 0 && (
          <TouchableOpacity 
            style={[styles.actionBtn, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
            onPress={() => { setSelectedTailor(pendingOrders[0]); setRatingModalVisible(true); }}
          >
             <Text style={styles.actionBtnText}>★ Rate Your Recent Experience</Text>
          </TouchableOpacity>
        )}

        {/* 3. ORDER LIST */}
        <Text style={[styles.sectionHeader, { color: colors.subText }]}>CURRENT ORDERS</Text>

        {loading && <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />}

        {!loading && pendingOrders.length === 0 ? (
           <View style={[styles.emptyState, { backgroundColor: colors.card }]}>
             <Text style={{color: colors.subText}}>No active orders found.</Text>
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
                       <View style={{flex: 1}}>
                          <Text style={[styles.tailorName, { color: colors.text }]}>{item.tailorShopName}</Text>
                          <Text style={{color: colors.subText, fontSize: 12}}>{item.tailorShopAddress}</Text>
                       </View>
                       <Text style={{color: colors.primary, fontWeight:'600'}}>{isExpanded ? 'Hide' : 'View'}</Text>
                    </View>

                    <View style={styles.progressContainer}>
                       <View style={[styles.progressBarTrack, { backgroundColor: colors.progressBarTrack }]}>
                          <View style={[styles.progressBarFill, { width: `${avgProgress}%`, backgroundColor: colors.primary }]} />
                       </View>
                       <Text style={{color: colors.subText, fontSize: 11, marginTop: 4}}>{avgProgress}% Overall Progress</Text>
                    </View>
                 </TouchableOpacity>

                 {isExpanded && (
                    <View style={{marginTop: 15}}>
                       {item.orders.map((order, idx) => (
                          <View key={idx} style={[styles.orderItem, { backgroundColor: colors.highlightCard, borderColor: colors.border }]}>
                             <View style={styles.orderRow}>
                                <Text style={[styles.orderType, { color: colors.text }]}>
                                  {order.orderType} 
                                  {order.orderType === 'Urgent' && <Text style={{color: colors.danger}}> • URGENT</Text>}
                                </Text>
                                {renderStatusPill(order)}
                             </View>
                             <Text style={{color: colors.subText, fontSize: 12, marginVertical: 4}}>
                                {order.color ? `Color: ${order.color} • ` : ''}{order.clothType}
                             </Text>
                             {order.additionalInstructions ? (
                               <Text style={{color: colors.subText, fontStyle:'italic', fontSize: 11}}>Note: {order.additionalInstructions}</Text>
                             ) : null}
                          </View>
                       ))}
                    </View>
                 )}
               </View>
             );
           })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* --- PAYMENT MODAL --- */}
      <Modal visible={paymentModalVisible} transparent animationType="slide" onRequestClose={() => setPaymentModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
             <View style={styles.modalHeaderRow}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Outstanding Dues</Text>
                <TouchableOpacity onPress={() => setPaymentModalVisible(false)}>
                   <Text style={[styles.closeX, { color: colors.subText }]}>✕</Text>
                </TouchableOpacity>
             </View>
             <Text style={{color: colors.subText, marginBottom: 15, textAlign:'center'}}>You have unpaid balances with the following tailors:</Text>
             
             <ScrollView style={{maxHeight: 300}}>
                {unpaidDetails.map((u, i) => (
                   <View key={i} style={[styles.listItem, { borderBottomColor: colors.divider }]}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{u.tailorName}</Text>
                      <Text style={[styles.itemValue, { color: colors.danger }]}>Rs. {u.amount}</Text>
                   </View>
                ))}
             </ScrollView>

             <View style={[styles.totalRow, { backgroundColor: colors.highlightCard }]}>
                <Text style={{color: colors.text, fontWeight:'bold'}}>TOTAL DUE</Text>
                <Text style={{color: colors.danger, fontWeight:'bold', fontSize: 18}}>Rs. {remainingBalance}</Text>
             </View>

             <TouchableOpacity 
               style={[styles.primaryButton, { backgroundColor: colors.success }]} 
               onPress={() => setPaymentModalVisible(false)}
             >
                <Text style={styles.primaryButtonText}>I Understand</Text>
             </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- RATING MODAL --- */}
      <Modal visible={ratingModalVisible} transparent animationType="fade" onRequestClose={() => setRatingModalVisible(false)}>
         <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: colors.modalBg, alignItems:'center' }]}>
               <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 5 }]}>Rate Service</Text>
               <Text style={{color: colors.subText, marginBottom: 20}}>{selectedTailor?.tailorShopName}</Text>
               
               <View style={{flexDirection: 'row', marginBottom: 25}}>
                 {[1,2,3,4,5].map(star => (
                    <TouchableOpacity key={star} onPress={() => setSelectedRating(star)} style={{padding: 5}}>
                       <Text style={{fontSize: 32, color: star <= selectedRating ? '#FFD700' : colors.border}}>★</Text>
                    </TouchableOpacity>
                 ))}
               </View>

               <View style={{flexDirection: 'row', width: '100%', gap: 10}}>
                  <TouchableOpacity style={[styles.primaryButton, { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border }]} onPress={() => setRatingModalVisible(false)}>
                     <Text style={{color: colors.subText}}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.primaryButton, { flex: 1, backgroundColor: selectedRating > 0 ? colors.primary : colors.border }]} 
                    onPress={submitRating}
                    disabled={selectedRating === 0}
                  >
                     <Text style={styles.primaryButtonText}>Submit</Text>
                  </TouchableOpacity>
               </View>
            </View>
         </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16 },
  
  // Cards
  card: { borderRadius: 16, padding: 16, marginBottom: 16, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  cardBody: { marginTop: 5 },
  
  // Tailor List Item
  tailorHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  tailorImg: { width: 44, height: 44, borderRadius: 22, marginRight: 12, backgroundColor: '#eee' },
  tailorName: { fontSize: 16, fontWeight: '700' },

  // Stats
  statRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  statLabel: { fontSize: 15 },
  statValue: { fontSize: 16, fontWeight: '700' },
  divider: { height: 1, width: '100%', marginVertical: 8 },

  // Progress
  progressContainer: { marginTop: 5 },
  progressBarTrack: { height: 6, borderRadius: 3, width: '100%', overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },

  // Order Detail
  orderItem: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 8 },
  orderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderType: { fontWeight: '700', fontSize: 14 },
  
  // Section
  sectionHeader: { fontSize: 12, fontWeight: '700', marginBottom: 12, marginTop: 10, letterSpacing: 1, textTransform: 'uppercase' },
  emptyState: { padding: 30, alignItems: 'center', borderRadius: 12 },

  // Buttons & Badge
  actionBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 20 },
  actionBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  badge: { fontSize: 11, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', fontWeight: '600' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  pillText: { fontSize: 11, fontWeight: '700' },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: width * 0.85, borderRadius: 20, padding: 24, maxHeight: '80%' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  closeX: { fontSize: 24, padding: 4 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1 },
  itemTitle: { fontSize: 15, fontWeight: '600' },
  itemValue: { fontSize: 15, fontWeight: '700' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderRadius: 10, marginVertical: 15 },
  primaryButton: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' }
});