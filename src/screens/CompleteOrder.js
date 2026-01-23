import React, { useState, useCallback, useEffect, useRef } from 'react';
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
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  getDocsFromCache,
  getDocsFromServer,
  doc,
  updateDoc,
  getDoc,
} from '@react-native-firebase/firestore';
import ViewShot, { captureRef } from 'react-native-view-shot';
import Share from 'react-native-share';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import normalizePhone from '../Components/normalizePhone';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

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
  
  // Dynamic Pricing State
  const [subTotal, setSubTotal] = useState('0');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [grandTotal, setGrandTotal] = useState('0');
  const [unPaidTotal, setUnPaidTotal] = useState('0');

  // Receipt State
  const [recipModel, setRecipModel] = useState(false);
  const [invoiceId, setInvoiceId] = useState('');
  const viewShotRef = useRef();

  // Custom Alert State
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState({
    title: '',
    message: '',
    type: 'success', // success, error
    onConfirm: null,
  });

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
        querySnapshot = await getDocsFromServer(ordersRef);
      } else {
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

  // --- DYNAMIC PRICING LOGIC ---

  // Recalculate Subtotal when selection changes
  useEffect(() => {
    if (!Array.isArray(orderAmounts) || orderAmounts.length === 0) {
      setSubTotal('0');
      setGrandTotal('0');
      setUnPaidTotal('0');
      return;
    }

    let totalCost = 0;
    let currentPaid = 0;

    orderAmounts.forEach((o, idx) => {
      if (o?.selected) {
        // Calculate original cost for this item
        const order = selectedOrder?.orders?.[idx] || {};
        const label = order.orderTypeBottom?.toLowerCase();
        const cost = Number(costList?.[label] ?? 0);
        totalCost += cost;
        currentPaid += Number(o.paid || 0);
      }
    });

    setSubTotal(totalCost.toString());
    setGrandTotal(currentPaid.toString());
    setUnPaidTotal((totalCost - currentPaid).toString());
    
    // Reset discount visual if amounts are manually messed with, 
    // or calculate implied discount. For simplicity, we reset % if manual edits happen.
    // But here we just set the initial state.
  }, [orderAmounts, costList, selectedOrder]);

  const handleOpenModal = (item) => {
    setSelectedOrder(item);
    setModalVisible(true);
    setDiscountPercent('0');
    setInvoiceId(`INV-${Math.floor(100000 + Math.random() * 900000)}`);

    const initialAmounts = (item.orders || []).map(order => {
      const label = order.orderTypeBottom?.toLowerCase();
      const cost = costList?.[label] ?? 0;
      return {
        selected: true, // Default to selected
        paid: cost.toString(),
        unpaid: '0',
        originalCost: cost,
      };
    });
    setOrderAmounts(initialAmounts);
  };

  const handleSelectToggle = (idx) => {
    const newAmounts = [...orderAmounts];
    if (newAmounts[idx]) {
      newAmounts[idx] = {
        ...newAmounts[idx],
        selected: !newAmounts[idx].selected,
      };
    }
    setOrderAmounts(newAmounts);
  };

  // Handle Global Discount % Change
  const handleDiscountChange = (val) => {
    const percent = parseFloat(val);
    setDiscountPercent(val);

    if (isNaN(percent)) return;

    const sub = parseFloat(subTotal);
    const discountAmount = (sub * percent) / 100;
    const newTotal = Math.max(0, sub - discountAmount);
    
    setGrandTotal(newTotal.toFixed(0));
    distributeTotal(newTotal);
  };

  // Handle Global Total Amount Change
  const handleTotalChange = (val) => {
    setGrandTotal(val);
    const newTotal = parseFloat(val);
    const sub = parseFloat(subTotal);

    if (!isNaN(newTotal) && sub > 0) {
      const impliedDiscount = ((sub - newTotal) / sub) * 100;
      setDiscountPercent(Math.max(0, impliedDiscount).toFixed(1));
      distributeTotal(newTotal);
    } else if (sub === 0) {
        setDiscountPercent('0');
    }
  };

  // Distribute the Grand Total proportionally to selected items
  const distributeTotal = (totalToDistribute) => {
    const sub = parseFloat(subTotal);
    if (sub <= 0) return;

    const ratio = totalToDistribute / sub;
    
    const newAmounts = orderAmounts.map(o => {
      if (o.selected) {
        const newPaid = Math.floor(o.originalCost * ratio);
        const newUnpaid = o.originalCost - newPaid;
        return {
          ...o,
          paid: newPaid.toString(),
          unpaid: newUnpaid.toString()
        };
      }
      return o;
    });
    
    setOrderAmounts(newAmounts);
    // Recalculate unpaid total for display
    const totalUnpaid = newAmounts.reduce((acc, curr) => acc + (curr.selected ? parseFloat(curr.unpaid) : 0), 0);
    setUnPaidTotal(totalUnpaid.toString());
  };

  const showCustomAlert = (title, message, type = 'success', onConfirm = null) => {
    setAlertConfig({ title, message, type, onConfirm });
    setAlertVisible(true);
  };

  const handleDone = async () => {
   try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone || !selectedOrder) return;

      const db = getFirestore();
      const orderDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', selectedOrder.id);
      const docSnap = await getDoc(orderDocRef);

      if (!docSnap.exists()) {
        showCustomAlert('Error', 'Order not found', 'error');
        return;
      }

      const existingData = docSnap.data();
      const allOrders = existingData.orders || [];

      const updatedOrders = allOrders.map(order => {
        const matchIndex = selectedOrder.orders.findIndex(o => o.id === order.id);
        if (matchIndex !== -1 && orderAmounts[matchIndex]?.selected) {
          const enteredPaid = Number(orderAmounts[matchIndex]?.paid || 0);
          const enteredUnpaid = Number(orderAmounts[matchIndex]?.unpaid || 0);

          return {
            ...order,
            Status: 'Finished',
            AmountStatus: { Paid: enteredPaid, Unpaid: enteredUnpaid },
            completeAt: formatDateTime(),
          };
        }
        return order;
      });

      await updateDoc(orderDocRef, { orders: updatedOrders });

      setModalVisible(false);
      showCustomAlert("Success", "Payment processed successfully!", 'success', () => fetchCompleteOrders(true));

      SendPushNotification(
        selectedOrder.phone,
        "Tailor Stitching App 👔",
        "Your order has been completed successfully!",
        { type: "message", senderName: "Tailor", senderPhone: uniquePhone }
      );

    } catch (error) {
      console.error('Update Error:', error);
      showCustomAlert('Error', 'Failed to update order status.', 'error');
    }
  };

  // --- SHARE INVOICE LOGIC ---
  const shareInvoice = async () => {
    try {
      const uri = await captureRef(viewShotRef, {
        format: 'jpg',
        quality: 0.9,
      });

      const shareOptions = {
        title: 'Invoice',
        message: `Hello ${selectedOrder?.name}, here is your invoice for the recent order.`,
        url: uri,
        social: Share.Social.WHATSAPP,
        whatsAppNumber: selectedOrder?.phone, // Try to target directly if supported
        failOnCancel: false,
      };

      await Share.open(shareOptions);
    } catch (error) {
      console.log('Error sharing invoice:', error);
      Alert.alert('Error', 'Could not share invoice. Please try again.');
    }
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
    const isSelected = orderAmounts[idx]?.selected ?? false;
    const cost = orderAmounts[idx]?.originalCost ?? 0;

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
        <View style={styles.modalOrderHeader}>
          <Text style={[styles.modalOrderTitle, { color: colors.text }]}>Order {idx + 1} - {label}</Text>
          <View style={{flexDirection:'row', alignItems:'center'}}>
             {isUrgent && <Text style={[styles.modalOrderBadge, { color: colors.urgent, marginRight: 8 }]}>URGENT</Text>}
             <View style={[styles.checkbox, { 
                 borderColor: isSelected ? colors.primary : colors.subText,
                 backgroundColor: isSelected ? colors.primary : 'transparent',
                 width: 20, height: 20
             }]}>
                {isSelected && <Text style={{ color: '#FFF', fontSize: 12 }}>✓</Text>}
             </View>
          </View>
        </View>
        <Text style={{color: colors.subText, fontSize: 13}}>Base Cost: Rs. {cost}</Text>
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
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setModalVisible(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            
            {/* Header */}
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                {selectedOrder?.name}'s Payment
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Body */}
            <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
              {selectedOrder?.orders?.map((order, idx) => renderOrderInModal(order, idx))}

              {/* Dynamic Pricing Section */}
              <View style={[styles.pricingContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Text style={[styles.sectionHeader, { color: colors.text }]}>Payment Details</Text>
                
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: colors.subText }]}>Subtotal</Text>
                  <Text style={[styles.priceValue, { color: colors.text }]}>Rs. {subTotal}</Text>
                </View>

                <View style={styles.inputRowContainer}>
                   <View style={{flex: 1, marginRight: 10}}>
                      <Text style={[styles.inputLabelSmall, { color: colors.subText }]}>Discount %</Text>
                      <TextInput
                        style={[styles.smallInput, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
                        keyboardType="numeric"
                        value={discountPercent}
                        onChangeText={handleDiscountChange}
                        placeholder="0"
                        placeholderTextColor={colors.placeholder}
                      />
                   </View>
                   <View style={{flex: 1}}>
                      <Text style={[styles.inputLabelSmall, { color: colors.subText }]}>Total Amount</Text>
                      <TextInput
                        style={[styles.smallInput, { color: colors.success, fontWeight: 'bold', backgroundColor: colors.card, borderColor: colors.success }]}
                        keyboardType="numeric"
                        value={grandTotal}
                        onChangeText={handleTotalChange}
                        placeholder="0"
                        placeholderTextColor={colors.placeholder}
                      />
                   </View>
                </View>

                <View style={[styles.priceRow, { marginTop: 10 }]}>
                  <Text style={[styles.priceLabel, { color: colors.subText }]}>Remaining Unpaid</Text>
                  <Text style={[styles.priceValue, { color: colors.danger }]}>Rs. {unPaidTotal}</Text>
                </View>
              </View>

              {/* Action Buttons */}
              <View style={styles.actionButtonsContainer}>
                <TouchableOpacity 
                    style={[styles.secondaryBtn, { borderColor: colors.primary }]} 
                    onPress={() => setRecipModel(true)}
                >
                    <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>Preview Receipt</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                    style={[styles.doneBtn, { backgroundColor: colors.success, flex: 1, marginLeft: 10 }]} 
                    onPress={handleDone}
                >
                    <Text style={styles.doneBtnText}>Complete Order</Text>
                </TouchableOpacity>
              </View>

            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- RECEIPT MODAL --- */}
      <Modal
        visible={recipModel}
        transparent
        animationType="slide"
        onRequestClose={() => setRecipModel(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setRecipModel(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '85%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Digital Receipt</Text>
              <TouchableOpacity onPress={() => setRecipModel(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>
            
            <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
                {/* INVOICE VIEW TO CAPTURE */}
                <ViewShot ref={viewShotRef} options={{ format: 'jpg', quality: 0.9 }} style={{ backgroundColor: '#fff' }}>
                    <View style={styles.invoiceContainer}>
                        {/* Header */}
                        <View style={styles.invoiceHeader}>
                            <View>
                                <Text style={styles.invoiceTitle}>INVOICE</Text>
                                <Text style={styles.invoiceId}>#{invoiceId}</Text>
                            </View>
                            <View style={{alignItems: 'flex-end'}}>
                                <Text style={styles.invoiceDate}>{formatDateTime().split(' ')[0]}</Text>
                                <Text style={styles.invoiceTime}>{formatDateTime().split(' ')[1]}</Text>
                            </View>
                        </View>

                        {/* Customer Info */}
                        <View style={styles.customerSection}>
                            <Text style={styles.customerLabel}>Bill To:</Text>
                            <Text style={styles.customerName}>{selectedOrder?.name}</Text>
                            <Text style={styles.customerDetail}>{normalizePhone(selectedOrder?.phone)}</Text>
                            <Text style={styles.customerDetail}>{selectedOrder?.address || "Address not provided"}</Text>
                        </View>

                        {/* Items Table */}
                        <View style={styles.tableHeader}>
                            <Text style={[styles.tableHeadText, { flex: 2 }]}>Item Description</Text>
                            <Text style={[styles.tableHeadText, { flex: 1, textAlign: 'right' }]}>Cost</Text>
                        </View>
                        {selectedOrder?.orders?.map((order, idx) => {
                            if (!orderAmounts[idx]?.selected) return null;
                            return (
                                <View key={idx} style={styles.tableRow}>
                                    <Text style={[styles.tableCell, { flex: 2 }]}>
                                        {order.orderTypeBottom || 'Custom Order'} 
                                        {order.orderType === 'urgent' ? ' (Urgent)' : ''}
                                    </Text>
                                    <Text style={[styles.tableCell, { flex: 1, textAlign: 'right' }]}>
                                        {orderAmounts[idx]?.originalCost}
                                    </Text>
                                </View>
                            );
                        })}

                        {/* Totals */}
                        <View style={styles.invoiceFooter}>
                            <View style={styles.invoiceRow}>
                                <Text style={styles.invoiceLabel}>Subtotal:</Text>
                                <Text style={styles.invoiceValue}>Rs. {subTotal}</Text>
                            </View>
                            <View style={styles.invoiceRow}>
                                <Text style={styles.invoiceLabel}>Discount ({discountPercent}%):</Text>
                                <Text style={styles.invoiceValue}>- Rs. {(parseFloat(subTotal) - parseFloat(grandTotal)).toFixed(0)}</Text>
                            </View>
                            <View style={[styles.invoiceRow, styles.grandTotalRow]}>
                                <Text style={styles.grandTotalLabel}>Total Paid:</Text>
                                <Text style={styles.grandTotalValue}>Rs. {grandTotal}</Text>
                            </View>
                            {parseFloat(unPaidTotal) > 0 && (
                                <View style={styles.invoiceRow}>
                                    <Text style={[styles.invoiceLabel, {color: '#FF3B30'}]}>Balance Due:</Text>
                                    <Text style={[styles.invoiceValue, {color: '#FF3B30'}]}>Rs. {unPaidTotal}</Text>
                                </View>
                            )}
                        </View>

                        <View style={styles.thankYou}>
                            <Text style={styles.thankYouText}>Thank you for your business!</Text>
                        </View>
                    </View>
                </ViewShot>

                <TouchableOpacity 
                    onPress={shareInvoice} 
                    style={[styles.shareBtn, { backgroundColor: '#25D366', marginTop: 20 }]}
                >
                    <Text style={styles.shareBtnText}>Share Invoice Snippet (WhatsApp)</Text>
                </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- CUSTOM ALERT MODAL --- */}
      <Modal visible={alertVisible} transparent animationType="fade" onRequestClose={() => setAlertVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: alertConfig.type === 'success' ? colors.success + '20' : colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>{alertConfig.type === 'success' ? '✓' : '⚠️'}</Text>
            </View>
            <Text style={[styles.alertTitle, { color: colors.text }]}>{alertConfig.title}</Text>
            <Text style={[styles.alertMessage, { color: colors.subText }]}>
              {alertConfig.message}
            </Text>

            <View style={styles.alertActionRow}>
              <TouchableOpacity
                style={[styles.alertButton, { backgroundColor: alertConfig.type === 'success' ? colors.success : colors.danger, flex: 1 }]}
                onPress={() => {
                  setAlertVisible(false);
                  if (alertConfig.onConfirm) alertConfig.onConfirm();
                }}
              >
                <Text style={[styles.alertButtonText, { color: '#FFF' }]}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({ /* ...Existing Styles... */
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
  modalOverlay: { 
    flex: 1, 
    justifyContent: 'flex-end', 
    backgroundColor: 'rgba(0,0,0,0.5)' 
  },
  modalBackdrop: { 
    flex: 1 
  },
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '40%',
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

  // Modal Order Item
  modalOrderCard: { borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1 },
  modalOrderHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, alignItems: 'center' },
  modalOrderTitle: { fontWeight: '700', fontSize: 14 },
  modalOrderBadge: { fontSize: 10, fontWeight: 'bold' },
  checkbox: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },

  // Dynamic Pricing Styles
  pricingContainer: { padding: 16, borderRadius: 12, borderWidth: 1, marginTop: 10, marginBottom: 20 },
  sectionHeader: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  priceLabel: { fontSize: 14 },
  priceValue: { fontSize: 14, fontWeight: '600' },
  inputRowContainer: { flexDirection: 'row', marginVertical: 10 },
  inputLabelSmall: { fontSize: 12, marginBottom: 4 },
  smallInput: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, fontWeight: '600' },

  // Action Buttons
  actionButtonsContainer: { flexDirection: 'row', alignItems: 'center' },
  secondaryBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  secondaryBtnText: { fontWeight: '600', fontSize: 14 },
  doneBtn: { paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  doneBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },

  // Invoice Styles
  invoiceContainer: { padding: 20, backgroundColor: '#fff', borderRadius: 0 },
  invoiceHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 15 },
  invoiceTitle: { fontSize: 24, fontWeight: 'bold', color: '#000' },
  invoiceId: { fontSize: 14, color: '#666', marginTop: 4 },
  invoiceDate: { fontSize: 12, color: '#666' },
  invoiceTime: { fontSize: 12, color: '#666' },
  customerSection: { marginBottom: 20 },
  customerLabel: { fontSize: 12, color: '#999', marginBottom: 4 },
  customerName: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  customerDetail: { fontSize: 14, color: '#333' },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#000', paddingBottom: 8, marginBottom: 8 },
  tableHeadText: { fontSize: 12, fontWeight: 'bold', color: '#000', textTransform: 'uppercase' },
  tableRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  tableCell: { fontSize: 14, color: '#333' },
  invoiceFooter: { marginTop: 20, alignItems: 'flex-end' },
  invoiceRow: { flexDirection: 'row', marginBottom: 6, width: '60%', justifyContent: 'space-between' },
  invoiceLabel: { fontSize: 14, color: '#666' },
  invoiceValue: { fontSize: 14, color: '#000', fontWeight: '500' },
  grandTotalRow: { borderTopWidth: 1, borderTopColor: '#000', paddingTop: 8, marginTop: 4 },
  grandTotalLabel: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  grandTotalValue: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  thankYou: { marginTop: 30, alignItems: 'center' },
  thankYouText: { fontSize: 12, color: '#999', fontStyle: 'italic' },
  shareBtn: { paddingVertical: 14, borderRadius: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  shareBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },

  // Alert Styles
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    marginBottom: 'auto',
    marginTop: 'auto',
  },
  iconCircle: { 
    width: 60, 
    height: 60, 
    borderRadius: 30, 
    alignItems: 'center', 
    justifyContent: 'center', 
    marginBottom: 16 
  },
  alertTitle: { 
    fontSize: 20, 
    fontWeight: '700', 
    marginBottom: 8, 
    textAlign: 'center' 
  },
  alertMessage: { 
    fontSize: 15, 
    textAlign: 'center', 
    marginBottom: 24, 
    lineHeight: 22, 
    opacity: 0.8 
  },
  alertActionRow: { 
    flexDirection: 'row', 
    width: '100%' 
  },
  alertButton: { 
    paddingVertical: 12, 
    borderRadius: 10, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  alertButtonText: { 
    fontSize: 16, 
    fontWeight: '600' 
  },
});

export default CompleteOrder;