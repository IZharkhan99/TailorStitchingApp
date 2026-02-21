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
  Alert,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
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

// --- ICONS ---
const icons = {
  search: require('./../Resource/search.png'),
  close: require('./../Resource/Close.png'),
  profile: require('./../Resource/profile.png'),
  whatsapp: require('./../Resource/whatsapp.png'),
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
    dragIndicator: isDark ? '#404040' : '#E5E7EB',
    avatarBg: isDark ? '#333333' : '#EEEEEE',
  };

  // --- STATE ---
  const [orders, setOrders] = useState([]);
  const [allCustomers, setAllCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [costList, setCostList] = useState({});
  const [shopName, setShopName] = useState('');

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderAmounts, setOrderAmounts] = useState([]);
  const [expandedOrders, setExpandedOrders] = useState({}); // Track expanded items

  // Receiver State
  const [isReceiverDifferent, setIsReceiverDifferent] = useState(false);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [receiverAddress, setReceiverAddress] = useState('');

  // Financials
  const [discount, setDiscount] = useState('');
  const [totals, setTotals] = useState({
    subtotal: 0,
    paid: 0,
    unpaid: 0,
    netTotal: 0,
    balance: 0,
    stitchingTotal: 0,
    fabricTotal: 0
  });
  const [hasUnpaidItems, setHasUnpaidItems] = useState(false);

  // Invoice / Receipt Modal
  const [recipModel, setRecipModel] = useState(false);
  const viewShotRef = useRef();
  const [sharing, setSharing] = useState(false);

  // Safety check for totals to prevent crash if state is undefined
  const safeTotals = totals || {
    subtotal: 0,
    paid: 0,
    unpaid: 0,
    netTotal: 0,
    balance: 0,
    stitchingTotal: 0,
    fabricTotal: 0
  };

  // --- DATA LOADING ---
  const fetchData = async () => {
    try {
      const db = getFirestore();
      const session = await getUserSession();
      const shopPhone = session?.phone;
      if (!shopPhone) return;

      // 1. Fetch Shop Name
      const userDocRef = doc(db, 'UsersData', shopPhone);
      getDoc(userDocRef).then(docSnap => {
        if (docSnap.exists()) {
          setShopName(docSnap.data().Name || 'Prime Tailor App');
        }
      }).catch(err => console.log('Error fetching shop name:', err));

      // 2. Fetch Cost List
      const costListRef = collection(db, 'UsersData', shopPhone, 'CostList');
      let snapshot;
      try {
        snapshot = await getDocsFromCache(costListRef);
      } catch (e) {
        snapshot = await getDocsFromServer(costListRef);
      }
      if (snapshot.empty) snapshot = await getDocsFromServer(costListRef);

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
      console.error('Failed to fetch data', error);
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
        if (querySnapshot.empty) querySnapshot = await getDocsFromServer(ordersRef);
      }

      const grouped = {};
      querySnapshot.forEach(docSnap => {
        const data = docSnap.data();
        const customer = { id: docSnap.id, ...data };

        if (customer.orders && Array.isArray(customer.orders)) {
          const completeOrders = customer.orders.filter(o => o.Status === 'complete');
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
    fetchData();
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
        normalizePhone(item.phone)?.toString().includes(lower)
    );
    setOrders(filtered);
  };

  useEffect(() => {
    applyFilter(search, allCustomers);
  }, [search, allCustomers]);

  // --- CALCULATIONS ---
  useEffect(() => {
    if (!Array.isArray(orderAmounts) || orderAmounts.length === 0) {
      setTotals({ subtotal: 0, paid: 0, unpaid: 0, netTotal: 0, balance: 0, stitchingTotal: 0, fabricTotal: 0 });
      setHasUnpaidItems(false);
      return;
    }

    let subtotal = 0;
    let totalPaidInput = 0;
    let anyUnpaid = false;
    let stitchingTotal = 0;
    let fabricTotal = 0;

    // Calculate totals for SELECTED orders only
    orderAmounts.forEach(o => {
      if (o.isSelected) {
        const p = Number(o.paid || 0);
        const u = Number(o.unpaid || 0);
        subtotal += (p + u);
        totalPaidInput += p;

        stitchingTotal += (o.stitchingCost || 0);
        fabricTotal += (o.fabricCost || 0);

        if (u > 0) anyUnpaid = true;
      }
    });

    setHasUnpaidItems(anyUnpaid);

    // If there are unpaid items, discount is disabled (effectively 0)
    const discountVal = anyUnpaid ? 0 : (parseFloat(discount) || 0);

    // Logic:
    // Total Payable = Subtotal - Discount
    // Paid = TotalPaidInput - Discount (Effective paid amount)
    // Balance = Total Payable - Paid

    const totalPayable = subtotal - discountVal;
    const effectivePaid = Math.max(totalPaidInput - discountVal, 0);
    const balance = Math.max(totalPayable - effectivePaid, 0);

    setTotals({
      subtotal,
      paid: effectivePaid,
      unpaid: subtotal - totalPaidInput, // Raw unpaid amount from inputs
      netTotal: totalPayable,
      balance,
      stitchingTotal,
      fabricTotal
    });
  }, [orderAmounts, discount]);

  // --- HANDLERS ---
  const handleOpenModal = (item) => {
    setSelectedOrder(item);
    setModalVisible(true);
    setDiscount('');
    setExpandedOrders({});

    // Reset Receiver State
    setIsReceiverDifferent(false);
    setReceiverName('');
    setReceiverPhone('');
    setReceiverAddress('');

    const initialAmounts = (item.orders || []).map(order => {
      const label = order.orderTypeBottom?.toLowerCase();

      // CHANGED: Prioritize order.price/amount over costList
      // This ensures that if a specific price was set for the order, it is used.
      let stitchingCost = Number(order.price || order.amount || 0);

      if (stitchingCost === 0) {
        stitchingCost = Number(costList?.[label] ?? 0);
      }

      // Corrected: Use fabricCost instead of fabricPrice to ensure it's added to total
      const fabricCost = Number(order.fabricCost ?? 0);
      const totalCost = stitchingCost + fabricCost;

      return {
        paid: totalCost.toString(),
        unpaid: '0',
        originalCost: totalCost,
        stitchingCost,
        fabricCost,
        isSelected: true // Default to selected
      };
    });
    setOrderAmounts(initialAmounts);
  };

  const toggleExpand = (idx) => {
    setExpandedOrders(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  const toggleSelection = (idx) => {
    setOrderAmounts(prev => {
      const newAmounts = [...prev];
      newAmounts[idx] = {
        ...newAmounts[idx],
        isSelected: !newAmounts[idx].isSelected
      };
      return newAmounts;
    });
  };

  const handlePaidChange = (idx, textValue) => {
    const newAmounts = [...orderAmounts];
    const current = newAmounts[idx];

    const cost = current.originalCost;
    let paidNum = Number(textValue);
    if (isNaN(paidNum) || paidNum < 0) paidNum = 0;

    const unpaidNum = Math.max(cost - paidNum, 0);

    newAmounts[idx] = {
      ...current,
      paid: paidNum.toString(),
      unpaid: unpaidNum.toString(),
    };
    setOrderAmounts(newAmounts);
  };

  const handleUnpaidChange = (idx, textValue) => {
    const newAmounts = [...orderAmounts];
    const current = newAmounts[idx];
    const cost = current.originalCost;

    let unpaidNum = Number(textValue);
    if (isNaN(unpaidNum) || unpaidNum < 0) unpaidNum = 0;

    const paidNum = Math.max(cost - unpaidNum, 0);
    newAmounts[idx] = {
      ...current,
      unpaid: unpaidNum.toString(),
      paid: paidNum.toString(),
    };
    setOrderAmounts(newAmounts);
  };

  const handlePreviewInvoice = () => {
    if (orderAmounts.length === 0) {
      Alert.alert('Error', 'No orders to complete.');
      return;
    }
    // Check if at least one order is selected
    const hasSelection = orderAmounts.some(o => o.isSelected);
    if (!hasSelection) {
      Alert.alert('Error', 'Please select at least one order to complete.');
      return;
    }

    // Validate Receiver Info if enabled
    if (isReceiverDifferent && !receiverName.trim()) {
      Alert.alert('Error', 'Please enter the receiver\'s name.');
      return;
    }

    setModalVisible(false);
    setTimeout(() => setRecipModel(true), 300);
  };

  const handleShareWhatsApp = async () => {
    try {
      setSharing(true);
      const uri = await captureRef(viewShotRef, {
        format: 'jpg',
        quality: 0.9,
        result: 'tmpfile'
      });

      let msg = `Hello ${selectedOrder?.name}, here is your invoice from ${shopName || 'PrimeTailor App'}.`;
      if (isReceiverDifferent && receiverName) {
        msg += `\n\nOrder received by: ${receiverName} (${receiverPhone})`;
      }

      const shareOptions = {
        title: 'Invoice',
        message: msg,
        url: uri,
        social: Share.Social.WHATSAPP,
        whatsAppNumber: selectedOrder?.phone // Auto-fill number if possible
      };

      // Fallback to generic share if WhatsApp specific fails or isn't desired
      try {
        await Share.shareSingle(shareOptions);
      } catch (err) {
        // If specific share fails, try generic
        await Share.open({ url: uri, message: shareOptions.message });
      }

    } catch (error) {
      console.error('Sharing Error:', error);
      Alert.alert('Error', 'Could not generate or share image.');
    } finally {
      setSharing(false);
    }
  };

  const handleFinishOrder = async () => {
    try {
      setSharing(true);
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone || !selectedOrder) return;

      const selectedCount = orderAmounts.filter(o => o.isSelected).length;
      if (selectedCount === 0) {
        Alert.alert('Error', 'No orders selected.');
        setSharing(false);
        return;
      }

      const db = getFirestore();
      const orderDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', selectedOrder.id);
      const docSnap = await getDoc(orderDocRef);

      if (!docSnap.exists()) {
        Alert.alert('Error', 'Order not found');
        return;
      }

      const existingData = docSnap.data();
      const allOrders = existingData.orders || [];

      // Calculate discount per item
      const discountVal = hasUnpaidItems ? 0 : (parseFloat(discount) || 0);
      const discountPerItem = selectedCount > 0 ? discountVal / selectedCount : 0;

      const updatedOrders = allOrders.map(order => {
        const matchIndex = selectedOrder.orders.findIndex(o => o.id === order.id);
        // Process only if matched AND selected
        if (matchIndex !== -1 && orderAmounts[matchIndex].isSelected) {
          const enteredPaid = Number(orderAmounts[matchIndex]?.paid || 0);
          const enteredUnpaid = Number(orderAmounts[matchIndex]?.unpaid || 0);

          // Apply discount to the paid amount if applicable
          const finalPaid = Math.max(enteredPaid - discountPerItem, 0);

          const receiverInfo = isReceiverDifferent ? {
            name: receiverName,
            phone: receiverPhone,
            address: receiverAddress
          } : null;

          return {
            ...order,
            Status: 'Finished',
            AmountStatus: { Paid: finalPaid, Unpaid: enteredUnpaid },
            completeAt: formatDateTime(),
            discountApplied: discountPerItem.toFixed(2),
            receivedBy: receiverInfo,
            isRated: false,
            rating: 0
          };
        }
        return order;
      });

      await updateDoc(orderDocRef, { orders: updatedOrders });

      SendPushNotification(
        selectedOrder.phone,
        "Tailor Stitching App 👔",
        "Your order has been completed successfully!",
        { type: "message", senderName: "Tailor", senderPhone: uniquePhone }
      );

      setRecipModel(false);
      Alert.alert("Success", "Order completed successfully!", [
        { text: "OK", onPress: () => fetchCompleteOrders(true) }
      ]);

    } catch (error) {
      console.error('Update Error:', error);
      Alert.alert('Error', 'Failed to update order status.');
    } finally {
      setSharing(false);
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
            style={[styles.avatar, { borderColor: isUrgent ? colors.urgent : colors.border, backgroundColor: colors.avatarBg }]}
          />
          <View style={styles.cardInfo}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.nameText, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
              {isUrgent && <View style={styles.urgentBadge}><Text style={styles.urgentText}>URGENT</Text></View>}
            </View>
            <Text style={[styles.subText, { color: colors.subText }]}>{item.phone}</Text>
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

    const isExpanded = expandedOrders[idx] ?? false;
    const paid = orderAmounts[idx]?.paid ?? '0';
    const unpaid = orderAmounts[idx]?.unpaid ?? '0';
    const isSelected = orderAmounts[idx]?.isSelected ?? false;

    const fabricMeters = order.fabricCalculation;
    const fabricPrice = order.fabricCost ?? 0;

    return (
      <View
        key={idx}
        style={[styles.modalOrderCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
      >
        {/* Header Row - Always Visible */}
        <View style={styles.modalOrderHeader}>
          {/* Checkbox for Selection */}
          <TouchableOpacity
            style={{ paddingRight: 12 }}
            onPress={() => toggleSelection(idx)}
            activeOpacity={0.7}
          >
            <View style={[styles.checkbox, { borderColor: isSelected ? colors.primary : colors.subText, backgroundColor: isSelected ? colors.primary : 'transparent' }]}>
              {isSelected && <Text style={{ color: '#FFF', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
            </View>
          </TouchableOpacity>

          {/* Expandable Content Trigger */}
          <TouchableOpacity
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
            onPress={() => toggleExpand(idx)}
            activeOpacity={0.8}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[styles.modalOrderTitle, { color: colors.text }]}>Order {idx + 1} - {label}</Text>
                <Text style={[styles.modalOrderBadge, { color: isUrgent ? colors.urgent : colors.success }]}>
                  {isUrgent ? 'URGENT' : 'NORMAL'}
                </Text>
              </View>

              <Text style={{ fontSize: 12, color: colors.subText }}>
                Paid: {paid} | Unpaid: {unpaid}
              </Text>

              {/* Fabric Details Display - Moved Above */}
              {(fabricMeters || fabricPrice > 0) && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 4 }}>
                  {fabricMeters && (
                    <View style={{ backgroundColor: colors.highlight, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginRight: 8 }}>
                      <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600' }}>Fabric: {fabricMeters}/m</Text>
                    </View>
                  )}
                  {fabricPrice > 0 && (
                    <View style={{ backgroundColor: colors.highlight, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginRight: 8 }}>
                      <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600' }}>Rs: {fabricPrice}/-</Text>
                    </View>
                  )}
                </View>
              )}


            </View>

            <Text style={{ fontSize: 18, color: colors.subText, transform: [{ rotate: isExpanded ? '90deg' : '0deg' }], marginLeft: 8 }}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Expandable Inputs */}
        {isExpanded && (
          <View style={styles.expandedContent}>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.inputRow}>
              <Text style={[styles.inputLabel, { color: colors.text }]}>Paid:</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: isDark ? '#404040' : '#FFF', color: colors.text }]}
                keyboardType="numeric"
                value={paid}
                onChangeText={val => handlePaidChange(idx, val)}
                selectTextOnFocus
              />
            </View>

            <View style={styles.inputRow}>
              <Text style={[styles.inputLabel, { color: colors.text }]}>Unpaid:</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: isDark ? '#404040' : '#FFF', color: colors.text }]}
                keyboardType="numeric"
                value={unpaid}
                onChangeText={val => handleUnpaidChange(idx, val)}
                selectTextOnFocus
              />
            </View>
          </View>
        )}
      </View>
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
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.bottomSheetOverlay}
        >
          <TouchableOpacity
            style={styles.bottomSheetBackdrop}
            onPress={() => setModalVisible(false)}
            activeOpacity={1}
          >
            <View />
          </TouchableOpacity>
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.dragIndicator, { backgroundColor: colors.dragIndicator }]} />

            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitleText, { color: colors.text }]}>
                {selectedOrder?.name}'s Payment
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              {selectedOrder?.orders?.map((order, idx) => renderOrderInModal(order, idx))}

              {/* Totals & Discount */}
              <View style={[styles.totalsContainer, { borderTopColor: colors.divider }]}>

                {/* Cost Breakdown */}
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.subText, fontWeight: 'normal' }]}>Stitching Cost:</Text>
                  <Text style={[styles.totalValue, { color: colors.text, fontSize: 15 }]}>Rs. {safeTotals.stitchingTotal}</Text>
                </View>

                {safeTotals.fabricTotal > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={[styles.totalLabel, { color: colors.subText, fontWeight: 'normal' }]}>Fabric Cost:</Text>
                    <Text style={[styles.totalValue, { color: colors.text, fontSize: 15 }]}>Rs. {safeTotals.fabricTotal}</Text>
                  </View>
                )}

                <View style={[styles.divider, { marginVertical: 8, backgroundColor: colors.divider }]} />

                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Subtotal:</Text>
                  <Text style={[styles.totalValue, { color: colors.text }]}>Rs. {safeTotals.subtotal}</Text>
                </View>

                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text, alignSelf: 'center' }]}>Discount:</Text>
                  <TextInput
                    style={[styles.discountInput, {
                      color: hasUnpaidItems ? colors.subText : colors.text,
                      borderColor: colors.border,
                      backgroundColor: hasUnpaidItems ? colors.background : colors.inputBg
                    }]}
                    placeholder="0"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="numeric"
                    value={discount}
                    onChangeText={setDiscount}
                    editable={!hasUnpaidItems}
                  />
                </View>

                <View style={[styles.divider, { marginVertical: 8, backgroundColor: colors.divider }]} />

                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Total Payable:</Text>
                  <Text style={[styles.totalValue, { color: colors.primary }]}>Rs. {safeTotals.netTotal}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Paid Amount:</Text>
                  <Text style={[styles.totalValue, { color: colors.success }]}>Rs. {safeTotals.paid}</Text>
                </View>

                {safeTotals.balance <= 0 ? (
                  <View style={styles.totalRow}>
                    <Text style={[styles.totalLabel, { color: colors.text }]}>Status:</Text>
                    <Text style={[styles.totalValue, { color: colors.success }]}>Fully Paid</Text>
                  </View>
                ) : (
                  <View style={styles.totalRow}>
                    <Text style={[styles.totalLabel, { color: colors.text }]}>Amount Due:</Text>
                    <Text style={[styles.totalValue, { color: colors.danger }]}>Rs. {safeTotals.balance}</Text>
                  </View>
                )}
              </View>

              {/* Receiver Details Section */}
              <View style={[styles.receiverContainer, { borderTopColor: colors.divider }]}>
                <View style={styles.switchRow}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>Received by another person?</Text>
                  <Switch
                    value={isReceiverDifferent}
                    onValueChange={setIsReceiverDifferent}
                    trackColor={{ false: "#767577", true: colors.primary }}
                    thumbColor={isReceiverDifferent ? "#fff" : "#f4f3f4"}
                  />
                </View>
                {isReceiverDifferent && (
                  <View style={styles.receiverInputs}>
                    <Text style={[styles.totalLabel, { color: colors.text }]}>Name</Text>
                    <TextInput
                      placeholder="Receiver Name"
                      value={receiverName}
                      onChangeText={setReceiverName}
                      style={[styles.inputField, { borderColor: colors.border, backgroundColor: colors.inputBg, color: colors.text, marginBottom: 8 }]}
                      placeholderTextColor={colors.placeholder}
                    />
                    <Text style={[styles.totalLabel, { color: colors.text }]}>Phone</Text>
                    <TextInput
                      placeholder="Receiver Phone"
                      value={receiverPhone}
                      onChangeText={setReceiverPhone}
                      keyboardType="phone-pad"
                      style={[styles.inputField, { borderColor: colors.border, backgroundColor: colors.inputBg, color: colors.text, marginBottom: 8 }]}
                      placeholderTextColor={colors.placeholder}
                    />
                    <Text style={[styles.totalLabel, { color: colors.text }]}>Address (Optional)</Text>
                    <TextInput
                      placeholder="Receiver Address (Optional)"
                      value={receiverAddress}
                      onChangeText={setReceiverAddress}
                      style={[styles.inputField, { borderColor: colors.border, backgroundColor: colors.inputBg, color: colors.text }]}
                      placeholderTextColor={colors.placeholder}
                    />
                  </View>
                )}
              </View>

            </ScrollView>

            {/* Fixed Action Button */}
            <View style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.divider }}>
              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                onPress={handlePreviewInvoice}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryButtonText}>Preview Invoice</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- INVOICE PREVIEW MODAL --- */}
      <Modal
        visible={recipModel}
        transparent
        animationType="slide"
        onRequestClose={() => setRecipModel(false)}
      >
        <View style={styles.bottomSheetOverlay}>
          <TouchableOpacity
            style={styles.bottomSheetBackdrop}
            onPress={() => setRecipModel(false)}
            activeOpacity={1}
          >
            <View />
          </TouchableOpacity>
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.dragIndicator, { backgroundColor: colors.dragIndicator }]} />

            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitleText, { color: colors.text }]}>
                Invoice Preview
              </Text>
              <TouchableOpacity onPress={() => setRecipModel(false)} style={styles.closeBtn}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              <ViewShot ref={viewShotRef} options={{ format: 'jpg', quality: 0.9 }} style={{ backgroundColor: '#FFF', padding: 20, borderRadius: 8 }}>
                {/* Invoice Header */}
                <View style={{ alignItems: 'center', marginBottom: 20 }}>
                  <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#000' }}>{shopName || 'PRIME TAILOR APP'}</Text>
                  <Text style={{ fontSize: 12, color: '#666' }}>Professional Stitching Services</Text>
                  <Text style={{ fontSize: 12, color: '#666', marginTop: 4 }}>{formatDateTime()}</Text>
                </View>

                {/* Customer Info */}
                <View style={{ marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#EEE', paddingBottom: 10 }}>
                  <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#000' }}>Customer: {selectedOrder?.name}</Text>
                  <Text style={{ fontSize: 14, color: '#444' }}>Phone: {selectedOrder?.phone}</Text>
                </View>

                {/* Receiver Info (If Applicable) */}
                {isReceiverDifferent && receiverName ? (
                  <View style={{ marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#EEE', paddingBottom: 10 }}>
                    <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#000' }}>Received By: {receiverName}</Text>
                    <Text style={{ fontSize: 12, color: '#444' }}>Phone: {receiverPhone}</Text>
                    {receiverAddress ? <Text style={{ fontSize: 12, color: '#444' }}>Address/ID: {receiverAddress}</Text> : null}
                  </View>
                ) : null}

                {/* Items Table */}
                <View style={{ marginBottom: 20 }}>
                  <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#000', paddingBottom: 5, marginBottom: 5 }}>
                    <Text style={{ flex: 1, fontWeight: 'bold', color: '#000' }}>Description</Text>
                    <Text style={{ width: 80, textAlign: 'right', fontWeight: 'bold', color: '#000' }}>Amount</Text>
                  </View>
                  {orderAmounts.map((item, idx) => {
                    if (!item.isSelected) return null; // Only show selected items
                    const label = selectedOrder?.orders[idx]?.orderTypeBottom || 'Order';
                    const totalItem = Number(item.paid) + Number(item.unpaid);
                    const stitching = item.stitchingCost;
                    const fabric = item.fabricCost;

                    return (
                      <View key={idx} style={{ flexDirection: 'row', marginBottom: 6 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: '#333' }}>{label}</Text>
                          {fabric > 0 && (
                            <Text style={{ fontSize: 10, color: '#666' }}>
                              (Stitching: {stitching}, Fabric: {fabric})
                            </Text>
                          )}
                        </View>
                        <Text style={{ width: 80, textAlign: 'right', color: '#333' }}>{totalItem}</Text>
                      </View>
                    );
                  })}
                </View>

                {/* Totals */}
                <View style={{ alignItems: 'flex-end', marginTop: 10, borderTopWidth: 1, borderTopColor: '#EEE', paddingTop: 10 }}>
                  <Text style={{ color: '#666', fontSize: 12 }}>Stitching: {safeTotals.stitchingTotal}</Text>
                  {safeTotals.fabricTotal > 0 && <Text style={{ color: '#666', fontSize: 12 }}>Fabric: {safeTotals.fabricTotal}</Text>}

                  <Text style={{ color: '#000', marginTop: 4 }}>Subtotal:  {safeTotals.subtotal}</Text>
                  {Number(discount) > 0 && !hasUnpaidItems && <Text style={{ color: '#FF3B30' }}>Discount: -{discount}</Text>}
                  <Text style={{ fontWeight: 'bold', fontSize: 16, marginTop: 5, color: '#000' }}>Total Payable:  {safeTotals.netTotal}</Text>
                  <Text style={{ color: '#34C759', marginTop: 5 }}>Paid Amount:  {safeTotals.paid}</Text>

                  {safeTotals.balance <= 0 ? (
                    <Text style={{ color: '#34C759', marginTop: 5, fontWeight: 'bold' }}>Status: Fully Paid</Text>
                  ) : (
                    <Text style={{ color: '#FF3B30', marginTop: 5, fontWeight: 'bold' }}>Amount Due:  {safeTotals.balance}</Text>
                  )}
                </View>

                {/* Footer */}
                <View style={{ marginTop: 30, alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, color: '#888', fontStyle: 'italic' }}>Thank you for choosing Prime Tailor App!</Text>
                  <Text style={{ fontSize: 12, color: '#888', fontStyle: 'italic' }}>We appreciate your support 🙌</Text>
                </View>
              </ViewShot>
            </ScrollView>

            {/* Fixed Invoice Actions */}
            <View style={[styles.invoiceActions, { backgroundColor: colors.modalBg, borderTopColor: colors.divider }]}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#25D366' }]}
                onPress={handleShareWhatsApp}
                disabled={sharing}
              >
                {sharing ? <ActivityIndicator color="#FFF" /> : <Text style={styles.actionBtnText}>Share WhatsApp</Text>}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                onPress={handleFinishOrder}
                disabled={sharing}
              >
                <Text style={styles.actionBtnText}>Complete Order</Text>
              </TouchableOpacity>
            </View>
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
  avatar: { width: 55, height: 55, borderRadius: 27.5, borderWidth: 2 },
  cardInfo: { flex: 1, marginLeft: 14, justifyContent: 'center' },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
  nameText: { fontSize: 16, fontWeight: '600', marginBottom: 2, maxWidth: '70%' },
  urgentBadge: { backgroundColor: '#FF3B30', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  urgentText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  subText: { fontSize: 13, marginTop: 1 },
  chevron: { fontSize: 22, opacity: 0.5, marginRight: 4 },

  // Bottom Sheet Modal
  bottomSheetOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  bottomSheetBackdrop: { flex: 1 },
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    maxHeight: '85%',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitleText: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 4 },

  // Modal Order Item
  modalOrderCard: { borderRadius: 8, marginBottom: 12, borderWidth: 1, overflow: 'hidden' },
  modalOrderHeader: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  modalOrderTitle: { fontWeight: '700', fontSize: 14 },
  modalOrderBadge: { fontSize: 10, fontWeight: 'bold' },
  expandedContent: { padding: 12, paddingTop: 0 },
  divider: { height: 1, marginVertical: 8 },

  // Inputs inside Modal
  inputRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  inputLabel: { width: 50, fontSize: 14, fontWeight: '600' },
  inputField: { flex: 1, borderRadius: 6, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 10, fontSize: 14 },

  // Totals
  totalsContainer: { marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, alignItems: 'center' },
  totalLabel: { fontSize: 14, fontWeight: '600' },
  totalValue: { fontSize: 16, fontWeight: 'bold' },
  discountInput: { width: 100, borderWidth: 1, borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, textAlign: 'right', fontSize: 14 },

  // Receiver Section
  receiverContainer: { marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  receiverInputs: { marginTop: 5 },

  // Action Button
  primaryButton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4, marginTop: 10 },
  primaryButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },

  // Invoice Modal
  invoiceActions: { flexDirection: 'row', paddingVertical: 16, borderTopWidth: 1, marginTop: 10 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginHorizontal: 5 },
  actionBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
});

export default CompleteOrder;