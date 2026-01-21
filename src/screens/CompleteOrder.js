import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Modal,
  ScrollView,
  Alert,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  doc,
  updateDoc,
  getDoc,
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import normalizePhone from '../Components/normalizePhone';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';

// --- ICONS (Placeholder or from Reference) ---
const icons = {
  search: require('./../Resource/search.png'),
  close: require('./../Resource/Close.png'),
  profile: require('./../Resource/profile.png'),
};

const CompleteOrder = ({ navigation }) => {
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
  };

  // --- STATE ---
  const [orders, setOrders] = useState([]);
  const [allCustomers, setAllCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [costList, setCostList] = useState({});

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderAmounts, setOrderAmounts] = useState([]);
  const [unPaidamounts, setunPaidamounts] = useState('0');
  const [finalResult, setFinalResult] = useState('0');
  const [paymentType, setPaymentType] = useState('payNow');
  const [printInvoice, setPrintInvoice] = useState(false);
  const [recipModel, setRecipModel] = useState(false);
  // --- DATA LOADING ---

  const fetchCostList = async () => {
    try {
      const db = getFirestore();
      const session = await getUserSession();
      const shopPhone = session?.phone;
      if (!shopPhone) return;

      const costListRef = collection(db, 'UsersData', shopPhone, 'CostList');

      // Offline-first strategy: Try cache, fallback to server
      let snapshot;
      try {
        snapshot = await getDocsFromCache(costListRef);
      } catch (e) {
        snapshot = await getDocsFromServer(costListRef);
      }

      if (snapshot.empty) {
        snapshot = await getDocsFromServer(costListRef);
      }

      const costData = {};
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const type = data.type?.toLowerCase();
        if (type && data.amount != null) {
          costData[type] = data.amount;
        }
      });
      setCostList(costData);
    } catch (error) {
      console.error('Failed to fetch cost list', error);
    }
  };

  const fetchCompleteOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;

      const db = getFirestore();
      const ordersRef = collection(db, 'UsersData', uniquePhone, 'PlaceOrders');

      let querySnapshot;
      if (isRefresh) {
        // Force server fetch on swipe refresh
        querySnapshot = await getDocsFromServer(ordersRef);
      } else {
        // Try cache first
        try {
          querySnapshot = await getDocsFromCache(ordersRef);
        } catch (e) {
          querySnapshot = await getDocsFromServer(ordersRef);
        }
        if (querySnapshot.empty) {
          querySnapshot = await getDocsFromServer(ordersRef);
        }
      }

      const grouped = {};
      querySnapshot.forEach(docSnap => {
        const data = docSnap.data();
        const customer = { id: docSnap.id, ...data };

        if (customer.orders && Array.isArray(customer.orders)) {
          const completeOrders = customer.orders.filter(
            o => o.Status === 'complete'
          );

          if (completeOrders.length > 0) {
            // Grouping key
            const key = `${customer.name}_${customer.phone}`;
            if (!grouped[key]) {
              grouped[key] = { ...customer, orders: completeOrders };
            } else {
              grouped[key].orders = grouped[key].orders.concat(completeOrders);
            }
          }
        }
      });

      const groupedArray = Object.values(grouped);
      setAllCustomers(groupedArray);
      applyFilter(search, groupedArray);
    } catch (e) {
      console.error('Error fetching orders:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useEffect(() => {
    fetchCostList();
    fetchCompleteOrders();
  }, []);

  // --- SEARCH ---
  const applyFilter = (text, list) => {
    if (!text.trim()) {
      setOrders(list);
      return;
    }
    const lower = text.toLowerCase();
    const filtered = list.filter(
      item =>
        item.name?.toLowerCase().includes(lower) ||
        normalizePhone(item.phone)?.toString().includes(lower)
    );
    setOrders(filtered);
  };

  useEffect(() => {
    applyFilter(search, allCustomers);
  }, [search, allCustomers]);

  // --- PAYMENT LOGIC (PRESERVED) ---

  useEffect(() => {
    if (!Array.isArray(orderAmounts) || orderAmounts.length === 0) {
      setFinalResult('0');
      setunPaidamounts('0');
      return;
    }
    let totalPaid = 0;
    let totalUnpaid = 0;
    orderAmounts.forEach(o => {
      if (o?.selected) {
        totalPaid += Number(o.paid || 0);
        totalUnpaid += Number(o.unpaid || 0);
      }
    });
    setFinalResult(totalPaid.toString());
    setunPaidamounts(totalUnpaid.toString());
  }, [orderAmounts]);

  const handleOpenModal = (item) => {
    setSelectedOrder(item);
    setModalVisible(true);
    setPaymentType('payNow');

    const initialAmounts = (item.orders || []).map(order => {
      const label = order.orderTypeBottom?.toLowerCase();
      const cost = costList?.[label] ?? 0;
      return {
        selected: false,
        paid: cost.toString(),
        unpaid: '0',
      };
    });
    setOrderAmounts(initialAmounts);
  };

  const handleSelectToggle = (idx) => {
    const newAmounts = [...orderAmounts];
    const order = selectedOrder?.orders?.[idx] || {};
    const label = order.orderTypeBottom?.toLowerCase();
    const cost = costList?.[label] ?? 0;

    if (!newAmounts[idx]) {
      newAmounts[idx] = { selected: true, paid: cost.toString(), unpaid: '0' };
    } else {
      newAmounts[idx] = {
        ...newAmounts[idx],
        selected: !newAmounts[idx].selected,
        paid: newAmounts[idx].paid ?? cost.toString(),
        unpaid: newAmounts[idx].unpaid ?? '0',
      };
    }
    setOrderAmounts(newAmounts);
  };

  const handlePaidChange = (idx, textValue) => {
    const newAmounts = [...orderAmounts];
    const order = selectedOrder?.orders?.[idx] || {};
    const label = order.orderTypeBottom?.toLowerCase();
    const cost = Number(costList?.[label] ?? 0);

    let paidNum = Number(textValue);
    if (isNaN(paidNum) || paidNum < 0) paidNum = 0;
    if (paidNum > cost) paidNum = cost;

    const unpaidNum = Math.max(cost - paidNum, 0);
    newAmounts[idx] = {
      ...newAmounts[idx],
      paid: paidNum.toString(),
      unpaid: unpaidNum.toString(),
      selected: true,
    };
    setOrderAmounts(newAmounts);
  };

  const handleUnpaidChange = (idx, textValue) => {
    const newAmounts = [...orderAmounts];
    const order = selectedOrder?.orders?.[idx] || {};
    const label = order.orderTypeBottom?.toLowerCase();
    const cost = Number(costList?.[label] ?? 0);

    let unpaidNum = Number(textValue);
    if (isNaN(unpaidNum) || unpaidNum < 0) unpaidNum = 0;
    if (unpaidNum > cost) unpaidNum = cost;

    const paidNum = Math.max(cost - unpaidNum, 0);
    newAmounts[idx] = {
      ...newAmounts[idx],
      unpaid: unpaidNum.toString(),
      paid: paidNum.toString(),
      selected: true,
    };
    setOrderAmounts(newAmounts);
  };

  const handleDone = async () => {
    setRecipModel(true);
    // try {
    //   const session = await getUserSession();
    //   const uniquePhone = session?.phone;
    //   if (!uniquePhone || !selectedOrder) return;

    //   const db = getFirestore();
    //   const orderDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', selectedOrder.id);
    //   const docSnap = await getDoc(orderDocRef);

    //   if (!docSnap.exists()) {
    //     Alert.alert('Error', 'Order not found');
    //     return;
    //   }

    //   const existingData = docSnap.data();
    //   const allOrders = existingData.orders || [];

    //   const updatedOrders = allOrders.map(order => {
    //     const matchIndex = selectedOrder.orders.findIndex(o => o.id === order.id);
    //     if (matchIndex !== -1 && orderAmounts[matchIndex]?.selected) {
    //       const enteredPaid = Number(orderAmounts[matchIndex]?.paid || 0);
    //       const enteredUnpaid = Number(orderAmounts[matchIndex]?.unpaid || 0);

    //       return {
    //         ...order,
    //         Status: 'Finished',
    //         AmountStatus: { Paid: enteredPaid, Unpaid: enteredUnpaid },
    //         completeAt: formatDateTime(),
    //       };
    //     }
    //     return order;
    //   });

    //   await updateDoc(orderDocRef, { orders: updatedOrders });

    //   setModalVisible(false);
    //   Alert.alert("Success", "Payment processed successfully!", [
    //     { text: "OK", onPress: () => fetchCompleteOrders(true) }
    //   ]);

    //   SendPushNotification(
    //     selectedOrder.phone,
    //     "Tailor Stitching App 👔",
    //     "Your order has been completed successfully!",
    //     { type: "message", senderName: "Tailor", senderPhone: uniquePhone }
    //   );

    // } catch (error) {
    //   console.error('Update Error:', error);
    //   Alert.alert('Error', 'Failed to update order status.');
    // }
  };

  // --- RENDER HELPERS ---

  const renderItem = useCallback(({ item }) => {
    const isUrgent = item.orders.some(o => o.orderType?.toLowerCase() === 'urgent');

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => handleOpenModal(item)}
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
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
            <Text style={[styles.subText, { color: colors.subText }]}>{normalizePhone(item.phone)}</Text>
            <Text style={[styles.subText, { color: colors.primary }]}>
              {item.orders.length} Completed Order{item.orders.length > 1 ? 's' : ''}
            </Text>
          </View>
          <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
        </View>
      </TouchableOpacity>
    );
  }, [colors]);

  const renderOrderInModal = (order, idx) => {
    const label = order.orderTypeBottom || 'N/A';
    const isUrgent = order.orderType?.toLowerCase() === 'urgent';
    const labelKey = label.toLowerCase();
    const defaultCost = (costList?.[labelKey] ?? 0).toString();

    const isSelected = orderAmounts[idx]?.selected ?? false;
    const paid = orderAmounts[idx]?.paid ?? defaultCost;
    const unpaid = orderAmounts[idx]?.unpaid ?? '0';

    return (
      <TouchableOpacity
        key={idx}
        onPress={() => handleSelectToggle(idx)}
        activeOpacity={0.9}
        style={[
          styles.modalOrderCard,
          {
            backgroundColor: isSelected ? colors.highlight : colors.inputBg,
            borderColor: isSelected ? colors.primary : colors.border,
          }
        ]}
      >
        {/* Header Row */}
        <View style={styles.modalOrderHeader}>
          <Text style={[styles.modalOrderTitle, { color: colors.text }]}>Order {idx + 1}</Text>
          <Text style={[styles.modalOrderBadge, { color: isUrgent ? colors.urgent : colors.success }]}>
            {isUrgent ? 'URGENT' : 'NORMAL'}
          </Text>
        </View>

        {/* Inputs */}
        <View style={styles.inputRow}>
          <Text style={[styles.inputLabel, { color: colors.text }]}>Paid:</Text>
          <TextInput
            style={[styles.inputField, { backgroundColor: isDark ? '#404040' : '#FFF', color: colors.text }]}
            keyboardType="numeric"
            placeholder={defaultCost}
            placeholderTextColor={colors.placeholder}
            value={paid}
            onChangeText={val => handlePaidChange(idx, val)}
            editable={isSelected}
            selectTextOnFocus
          />
          <Text style={[styles.inputSuffix, { color: colors.subText }]}>{label}</Text>
        </View>

        <View style={styles.inputRow}>
          <Text style={[styles.inputLabel, { color: colors.text }]}>Unpaid:</Text>
          <TextInput
            style={[styles.inputField, { backgroundColor: isDark ? '#404040' : '#FFF', color: colors.text }]}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.placeholder}
            value={unpaid}
            onChangeText={val => handleUnpaidChange(idx, val)}
            editable={isSelected}
            selectTextOnFocus
          />
          <View style={{ width: 40 }} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Search Header */}
      <View style={styles.headerContainer}>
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






      {/* List */}
      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          renderItem={renderItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchCompleteOrders(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={{ color: colors.subText }}>No completed orders found</Text>
            </View>
          }
        />
      )}

      {/* --- PAYMENT MODAL --- */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalContainer, { backgroundColor: colors.modalBg }]}>
            {/* Modal Header */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {selectedOrder?.name}'s Payment
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                <Image source={icons.close} style={[styles.closeBtnIcon, { tintColor: colors.subText }]} />
              </TouchableOpacity>
            </View>

            {/* Modal Body */}
            <ScrollView contentContainerStyle={styles.modalBody}>
              {selectedOrder?.orders?.map((order, idx) => renderOrderInModal(order, idx))}

              {/* Totals */}
              <View style={[styles.totalsContainer, { borderTopColor: colors.divider }]}>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Total Paid:</Text>
                  <Text style={[styles.totalValue, { color: colors.success }]}>Rs. {finalResult}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Total Unpaid:</Text>
                  <Text style={[styles.totalValue, { color: colors.danger }]}>Rs. {unPaidamounts}</Text>
                </View>
              </View>

              {/* Payment Type Toggles */}
              <View style={styles.toggleRow}>
                <TouchableOpacity
                  style={[styles.typeBtn, paymentType === 'payNow' ? { backgroundColor: colors.primary } : { backgroundColor: colors.inputBg }]}
                  onPress={() => setPaymentType('payNow')}
                >
                  <Text style={[styles.typeBtnText, { color: paymentType === 'payNow' ? '#FFF' : colors.text }]}>Pay Now</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, paymentType === 'payLater' ? { backgroundColor: colors.primary } : { backgroundColor: colors.inputBg }]}
                  onPress={() => setPaymentType('payLater')}
                >
                  <Text style={[styles.typeBtnText, { color: paymentType === 'payLater' ? '#FFF' : colors.text }]}>Pay Later</Text>
                </TouchableOpacity>
              </View>

              {/* Print Invoice Checkbox */}
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={paymentType === 'payLater'}
                onPress={() => setPrintInvoice(!printInvoice)}
                style={[styles.checkboxRow, { opacity: paymentType === 'payLater' ? 0.5 : 1 }]}
              >
                <View style={[styles.checkbox, {
                  borderColor: printInvoice ? colors.primary : colors.subText,
                  backgroundColor: printInvoice ? colors.primary : 'transparent'
                }]}>
                  {printInvoice && <Text style={{ color: '#FFF', fontSize: 12 }}>✓</Text>}
                </View>
                <Text style={{ color: colors.text, marginLeft: 8 }}>Print Invoice</Text>
              </TouchableOpacity>

              {/* Action Button */}
              <TouchableOpacity style={[styles.doneBtn, { backgroundColor: colors.success }]} onPress={handleDone}>
                <Text style={styles.doneBtnText}>Complete & Finish</Text>
              </TouchableOpacity>

            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* --- Recip MODAL --- */}
      <Modal
        visible={recipModel}
        transparent
        animationType="slide"
        onRequestClose={() => setRecipModel(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalContainer, { backgroundColor: colors.modalBg }]}>


            {/* Payment Type Toggles */}
            <View>
              <Text>Image</Text>
              <Text>Hi Izhar</Text>
              <Text>Your order summary</Text>
              <Text>Orders</Text>
              <Text>Date</Text>
              <Text>Receive Pay</Text>
            </View>
            <TouchableOpacity onPress={() => setRecipModel(false)}>
              <Text>Share Invoice Snippet.</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  card: { borderRadius: 12, marginBottom: 12, elevation: 2, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, borderWidth: 1 },
  cardInner: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  avatar: { width: 55, height: 55, borderRadius: 27.5, borderWidth: 2, backgroundColor: '#eee' },
  cardInfo: { flex: 1, marginLeft: 14, justifyContent: 'center' },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
  nameText: { fontSize: 16, fontWeight: '600', marginBottom: 2, maxWidth: '70%' },
  urgentBadge: { backgroundColor: '#FF3B30', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  urgentText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  subText: { fontSize: 13, marginTop: 1 },
  chevron: { fontSize: 22, opacity: 0.5, marginRight: 4 },

  // Modal Structure
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContainer: { width: '100%', maxHeight: '90%', borderRadius: 16, overflow: 'hidden', elevation: 10 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '600' },
  closeBtn: { padding: 4 },
  closeBtnIcon: { width: 14, height: 14 },
  modalBody: { padding: 16 },

  // Modal Order Item
  modalOrderCard: { borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1 },
  modalOrderHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  modalOrderTitle: { fontWeight: '700', fontSize: 14 },
  modalOrderBadge: { fontSize: 10, fontWeight: 'bold' },

  // Inputs inside Modal
  inputRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  inputLabel: { width: 50, fontSize: 14, fontWeight: '600' },
  inputField: { flex: 1, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10, fontSize: 14 },
  inputSuffix: { width: 40, textAlign: 'right', fontSize: 12 },

  // Totals
  totalsContainer: { marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  totalLabel: { fontSize: 14, fontWeight: '600' },
  totalValue: { fontSize: 16, fontWeight: 'bold' },

  // Toggles
  toggleRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  typeBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  typeBtnText: { fontWeight: '600', fontSize: 14 },

  // Checkbox
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 20 },
  checkbox: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },

  // Action Button
  doneBtn: { paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  doneBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 }
});

export default CompleteOrder;