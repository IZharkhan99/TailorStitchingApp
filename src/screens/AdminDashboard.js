import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  SafeAreaView,
  ScrollView,
  Modal,
  TouchableOpacity,
  FlatList,
  Image,
  Linking,
  TextInput,
  ActivityIndicator,
  Dimensions,
  StatusBar,
  RefreshControl,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { getProfile, getExpenses, getOrders, updateOrder } from '../Services/dataService';
import { fullSync } from '../Services/syncService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import DateTimePicker from '@react-native-community/datetimepicker';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

export default function AdminDashboard() {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();
  const navigation = useNavigation();

  // --- STATE MANAGEMENT ---
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalData, setModalData] = useState([]);
  const [showAmount, setShowAmount] = useState(false);
  const [period, setPeriod] = useState('monthly');
  const [showDateFilter, setShowDateFilter] = useState(false);

  // Setup Alert State
  const [setupModalVisible, setSetupModalVisible] = useState(false);
  const [missingFeatures, setMissingFeatures] = useState([]);

  // Permission Alert State
  const [permissionModalVisible, setPermissionModalVisible] = useState(false);
  const [currentUserData, setCurrentUserData] = useState(null);

  const [ordersData, setOrdersData] = useState({
    total: 0, complete: 0, pending: 0, inprocess: 0, delivered: 0,
    normalComplete: 0, urgentComplete: 0, urgentPending: 0, totalUrgent: 0,
    paidAmount: 0, unpaidAmount: 0, expenses: 0, finalAmount: 0,
    fabricRevenue: 0, totalFabricSales: 0, metersSold: 0
  });

  const [expensesData, setExpensesData] = useState([]);
  const [unpaidDueUser, setUnpaidDueUser] = useState([]);
  const [unpaidDueUserModal, setUnpaidDueUserModal] = useState(false);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [selectedDueUser, setSelectedDueUser] = useState(null);
  const [paidInputs, setPaidInputs] = useState({});

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showPicker, setShowPicker] = useState({ type: null, visible: false });
  const [dateFilterActive, setDateFilterActive] = useState(false);

  const periodOptions = ['daily', 'weekly', 'monthly'];

  // --- INITIALIZATION ---
  useFocusEffect(
    useCallback(() => {
      initializeDashboard();
    }, [])
  );

  const initializeDashboard = async (forceRefresh = false) => {
    if (!forceRefresh) setLoading(true);
    try {
      await fetchUserData();
      await fetchAllData(dateFilterActive ? 'custom' : period, fromDate, toDate, forceRefresh);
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

  // --- UTILS: DATE PARSING ---
  const formatDate = (date) => {
    if (!date) return t('noData');
    const d = new Date(date);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  const parseSelectedDate = (dateStr) => {
    if (!dateStr) return null;
    const [day, month, year] = dateStr.split('/').map(Number);
    if (isNaN(day)) return null;
    return new Date(year, month - 1, day);
  };

  const parseDateString = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const parts = dateStr.trim().split(' ');
    if (parts.length < 2) return null;
    const [day, month, year] = parts[0].split('/').map(Number);
    return new Date(year, month - 1, day);
  };

  const normalizeDate = (dateValue) => {
    if (!dateValue) return null;
    if (dateValue instanceof Date) return dateValue;
    if (dateValue?.toDate) return dateValue.toDate();
    if (typeof dateValue === 'string') return parseDateString(dateValue);
    return null;
  };

  const isDateInPeriod = (date, periodOption, customFromDate = null, customToDate = null) => {
    const normalizedDate = normalizeDate(date);
    if (!normalizedDate || isNaN(normalizedDate.getTime())) return false;

    if (customFromDate && customToDate) {
      const from = parseSelectedDate(customFromDate);
      const to = parseSelectedDate(customToDate);
      if (!from || !to) return false;
      from.setHours(0, 0, 0, 0);
      to.setHours(23, 59, 59, 999);
      return normalizedDate >= from && normalizedDate <= to;
    }

    const now = new Date();
    const target = new Date(now);
    target.setHours(0, 0, 0, 0);

    switch (periodOption) {
      case 'daily':
        return normalizedDate >= target && normalizedDate < new Date(target.getTime() + 86400000);
      case 'weekly':
        target.setDate(now.getDate() - 7);
        return normalizedDate >= target && normalizedDate <= now;
      case 'monthly':
        target.setMonth(now.getMonth() - 1);
        return normalizedDate >= target && normalizedDate <= now;
      default:
        return false;
    }
  };

  // --- DATA FETCHING ---

  const fetchUserData = async () => {
    const session = await getUserSession();
    if (!session?.phone) return;

    try {
      const user = await getProfile(session.phone);

      if (user) {
        setCurrentUserData(user);
        if (user.role === 'Tailor') {
          const missing = [];

          if (user.subscription_status === 'expired') {
            console.log("🚨 Permission expired! Show alert");
            setPermissionModalVisible(true);
          } else {
            console.log("✅ Permission is still valid");
          }

          if (!user.garments_feature) missing.push("Garment Features");
          if (!user.measurement_feature) missing.push("Measurement Templates");
          if (!user.cost_list_setup) missing.push("Cost List");
          if (!user.profile_picture) missing.push("Profile Picture");

          if (missing.length > 0) {
            setMissingFeatures(missing);
            setSetupModalVisible(true);
          }
        }
      }
    } catch (error) {
      console.log('User fetch error', error);
    }
  };

  const fetchExpenses = async (periodOption, customFrom, customTo, forceRefresh) => {
    const session = await getUserSession();
    if (!session?.phone) return [];

    try {
      const { data } = await getExpenses(session.phone, {}, forceRefresh);
      const filtered = data.filter(e => isDateInPeriod(e.expense_date || e.created_at, periodOption, customFrom, customTo));
      setExpensesData(filtered);
      return filtered;
    } catch (e) {
      console.error("Expenses Fetch Error", e);
      return [];
    }
  };

  const fetchOrders = async (periodOption, customFrom, customTo, forceRefresh) => {
    const session = await getUserSession();
    if (!session?.phone) return {};

    try {
      const { data: rawOrders } = await getOrders(session.phone, {}, forceRefresh);

      let stats = {
        total: 0, complete: 0, pending: 0, inprocess: 0, delivered: 0,
        normalComplete: 0, urgentComplete: 0,
        urgentPending: 0, totalUrgent: 0, paidAmount: 0, unpaidAmount: 0,
        fabricRevenue: 0, totalFabricSales: 0, metersSold: 0
      };

      const filteredList = [];

      rawOrders.forEach(o => {
        // Unpaid logic
        const unpaid = Number(o.amount) - Number(o.paid_advance || 0);
        if (o.amount_status !== 'Paid' && unpaid > 0) {
           stats.unpaidAmount += unpaid;
        }

        const dateToUse = o.order_date || o.created_at;
        if (isDateInPeriod(dateToUse, periodOption, customFrom, customTo)) {
          const status = o.status?.toLowerCase();
          const isUrgent = !!o.is_urgent;
          const paid = Number(o.paid_advance || 0);

          const isPending = status === 'pending';
          const isInProcess = status === 'inprocess';
          const isComplete = status === 'complete';
          const isDelivered = status === 'finished';

          if (['pending', 'complete', 'inprocess', 'finished'].includes(status)) {
            stats.total++;
            stats.paidAmount += paid;

            const fabricCost = Number(o.fabric_cost || 0);
            const meters = parseFloat(o.fabric_calculation) || 0;

            if (fabricCost > 0) {
              stats.totalFabricSales += fabricCost;
              stats.metersSold += meters;
              const fabricPaid = Math.min(paid, fabricCost);
              stats.fabricRevenue += fabricPaid;
            }

            if (isPending) {
              stats.pending++;
              if (isUrgent) stats.urgentPending++;
            }

            if (isUrgent && isPending) {
              stats.totalUrgent++;
            }

            if (isComplete) {
              stats.complete++;
              isUrgent ? stats.urgentComplete++ : stats.normalComplete++;
            } else if (isInProcess) {
              stats.inprocess++;
            } else if (isDelivered) {
              stats.delivered++;
            }

            // For the modal list
            filteredList.push({
              id: o.id,
              customer: o.customer_name,
              address: o.customer_address,
              phone: o.customer_phone,
              status,
              urgent: isUrgent,
              date: dateToUse,
              image: o.customer_image || 'https://via.placeholder.com/100',
              amountStatus: o.amount_status,
              amount: o.amount,
              paid_advance: o.paid_advance
            });
          }
        }
      });

      setModalData(filteredList);
      return stats;
    } catch (e) {
      console.error("Orders Fetch Error", e);
      return {};
    }
  };

  const fetchAllData = async (periodOpt, cFrom, cTo, forceRefresh) => {
    const [ordersRes, expensesRes] = await Promise.all([
      fetchOrders(periodOpt, cFrom, cTo, forceRefresh),
      fetchExpenses(periodOpt, cFrom, cTo, forceRefresh)
    ]);

    const totalExp = expensesRes.reduce((sum, i) => sum + Number(i.amount || 0), 0);
    setOrdersData({
      ...ordersRes,
      expenses: totalExp,
      finalAmount: (ordersRes.paidAmount || 0) - totalExp
    });
  };

  // --- ACTIONS ---
  const handlePeriodChange = (opt) => {
    setPeriod(opt);
    setDateFilterActive(false);
    setFromDate(''); setToDate('');
    fetchAllData(opt, null, null, false);
  };

  const handleDateFilter = () => {
    if (!fromDate || !toDate) return Alert.alert(t('validation'), t('bothRequired'));
    const f = parseSelectedDate(fromDate);
    const t_date = parseSelectedDate(toDate);
    if (f > t_date) return Alert.alert(t('validation'), t('logic_error_date'));

    setDateFilterActive(true);
    fetchAllData('custom', fromDate, toDate, false);
  };

  const fetchUnpaidUsers = async () => {
    setLoading(true);
    try {
      const session = await getUserSession();
      const { data: rawOrders } = await getOrders(session.phone, {}, true);

      const unpaidMap = {};

      rawOrders.forEach(o => {
        const unpaid = Number(o.amount) - Number(o.paid_advance || 0);
        if (o.amount_status !== 'Paid' && unpaid > 0) {
          if (!unpaidMap[o.customer_phone]) {
            unpaidMap[o.customer_phone] = {
              id: o.customer_phone,
              name: o.customer_name,
              phone: o.customer_phone,
              totalDue: 0,
              orders: []
            };
          }
          unpaidMap[o.customer_phone].orders.push({
            ...o,
            amountToPay: unpaid
          });
          unpaidMap[o.customer_phone].totalDue += unpaid;
        }
      });

      setUnpaidDueUser(Object.values(unpaidMap));
      setModalTitle(t('unpaidCustomers'));
      setUnpaidDueUserModal(true);
    } catch (e) { Alert.alert("Error", "Could not fetch unpaid users"); }
    finally { setLoading(false); }
  };

  const handlePaymentUpdate = async () => {
    try {
      const session = await getUserSession();
      let updated = false;

      for (const order of selectedDueUser.orders) {
        const payAmount = Number(paidInputs[order.id]);
        if (!payAmount) continue;

        updated = true;
        const currentPaid = Number(order.paid_advance || 0);
        const newPaid = currentPaid + payAmount;
        
        const newAmountStatus = newPaid >= Number(order.amount) ? 'Paid' : 'Partial';

        await updateOrder(order.id, {
          paid_advance: newPaid,
          amount_status: newAmountStatus
        });
      }

      if (updated) {
        setPaymentModalVisible(false);
        setPaidInputs({});
        Alert.alert(t('success'), t('paymentsRecorded'));
        initializeDashboard(true);
      }
    } catch (e) {
      Alert.alert("Error", "Payment update failed");
      console.error(e);
    }
  };

  // --- MEMOIZED UI VALUES ---
  const periodDisplayText = useMemo(() => dateFilterActive ? `${fromDate} - ${toDate}` : period.toUpperCase(), [period, dateFilterActive, fromDate, toDate]);

  // --- RENDER HELPERS ---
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
          <TouchableOpacity
            style={styles.cardHeader}
            onPress={() => setShowAmount(!showAmount)}
            activeOpacity={0.7}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t('financialOverview')}</Text>
            <Text style={{ fontSize: 18, color: colors.primary }}>{showAmount ? '▼' : '▶'}</Text>
          </TouchableOpacity>

          {showAmount ? (
            <View style={styles.cardBody}>
              {renderStatRow(t('totalRevenue'), `${t('rs.')} ${ordersData.paidAmount}`, colors.primary)}

              <View style={{ marginLeft: 15, borderLeftWidth: 1, borderLeftColor: colors.divider, paddingLeft: 10 }}>
                {renderStatRow(`• ${t('stitching')}`, `${t('rs.')} ${ordersData.paidAmount - ordersData.fabricRevenue}`, colors.subText)}
                {renderStatRow(`• ${t('fabric')}`, `${t('rs.')} ${ordersData.fabricRevenue}`, colors.subText)}
              </View>
              <TouchableOpacity
                disabled={ordersData.unpaidAmount <= 0}
                onPress={() => fetchUnpaidUsers()}
              >
                {renderStatRow(
                  t('unpaidDueTap'),
                  `${t('rs.')} ${ordersData.unpaidAmount}`,
                  colors.danger
                )}
              </TouchableOpacity>

              <View style={[styles.divider, { backgroundColor: colors.divider }]} />
              {renderStatRow(t('totalExpenses'), `${t('rs.')} ${ordersData.expenses}`, colors.warning)}
              <View style={[styles.divider, { backgroundColor: colors.divider }]} />
              {renderStatRow(t('netProfit'), `${t('rs.')} ${ordersData.finalAmount}`, colors.success)}
            </View>
          ) : (
            <Text style={[styles.hiddenText, { color: colors.subText }]}>Tap to reveal financial data</Text>
          )}
        </View>

        {/* 2. FILTERS */}
        <View style={styles.filterSection}>
          {/* Period Tabs */}
          <View style={styles.periodTabs}>
            {periodOptions.map(opt => (
              <TouchableOpacity
                key={opt}
                style={[styles.tab, period === opt && !dateFilterActive && { backgroundColor: colors.primary }]}
                onPress={() => handlePeriodChange(opt)}
              >
                <Text style={[styles.tabText, { color: (period === opt && !dateFilterActive) ? '#FFF' : colors.text }]}>
                  {opt.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Date Filter Toggle */}
          <TouchableOpacity
            style={styles.dateToggle}
            onPress={() => setShowDateFilter(!showDateFilter)}
          >
            <Text style={{ color: colors.primary, fontWeight: '600' }}>
              {showDateFilter ? t('hideDateFilter') : t('customDateRange')}
            </Text>
          </TouchableOpacity>

          {showDateFilter && (
            <View style={[styles.dateFilterContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.dateRow}>
                <TouchableOpacity
                  style={[styles.dateInput, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  onPress={() => setShowPicker({ type: 'from', visible: true })}
                >
                  <Text style={{ color: fromDate ? colors.text : colors.placeholder }}>{fromDate || t('fromDate')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dateInput, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  onPress={() => setShowPicker({ type: 'to', visible: true })}
                >
                  <Text style={{ color: toDate ? colors.text : colors.placeholder }}>{toDate || t('toDate')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.searchBtn, { backgroundColor: colors.primary }]} onPress={handleDateFilter}>
                  <Text style={{ color: '#FFF' }}>🔍</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        <Text style={[styles.sectionHeader, { color: colors.subText }]}>{t('statsFor')}: {periodDisplayText}</Text>

        {/* 3. ORDER STATISTICS */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}
          onPress={() => { setModalTitle(t('detailedOrders')); setModalVisible(true); }}
          disabled={ordersData.total <= 0}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t('orderStatistics')}</Text>
            <Text style={[styles.badge, { backgroundColor: colors.highlightCard, color: colors.primary }]}>{ordersData.total} {t('totalOrders')}</Text>
          </View>

          <View style={{ paddingVertical: 5 }}>
            {/* Row 1 */}
            <View style={styles.statsGrid}>
              <View style={styles.gridItem}>
                <Text style={[styles.gridLabel, { color: colors.subText }]}>{t('complete')}</Text>
                <Text style={[styles.gridValue, { color: colors.success }]}>{ordersData.complete}</Text>
              </View>
              <View style={styles.gridItem}>
                <Text style={[styles.gridLabel, { color: colors.subText }]}>{t('pending')}</Text>
                <Text style={[styles.gridValue, { color: colors.warning }]}>{ordersData.pending}</Text>
              </View>
              <View style={styles.gridItem}>
                <Text style={[styles.gridLabel, { color: colors.subText }]}>{t('inprocess')}</Text>
                <Text style={[styles.gridValue, { color: colors.primary }]}>{ordersData.inprocess}</Text>
              </View>
            </View>

            {/* Row 2 */}
            <View style={[styles.statsGrid, { marginTop: 20 }]}>
              <View style={styles.gridItem}>
                <Text style={[styles.gridLabel, { color: colors.subText }]}>{t('delivered')}</Text>
                <Text style={[styles.gridValue, { color: colors.text }]}>{ordersData.delivered}</Text>
              </View>
              <View style={styles.gridItem}>
                <Text style={[styles.gridLabel, { color: colors.subText }]}>{t('urgent')}</Text>
                <Text style={[styles.gridValue, { color: colors.danger }]}>{ordersData.totalUrgent}</Text>
              </View>
              {/* Empty item to balance grid alignment */}
              <View style={styles.gridItem} />
            </View>
          </View>
        </TouchableOpacity>

        {/* 4. FABRIC SALES SUMMARY */}
        <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>👔 {t('fabricSummary')}</Text>
            <Text style={[styles.badge, { backgroundColor: colors.highlightCard, color: colors.primary }]}>{ordersData.metersSold.toFixed(1)}m {t('sold')}</Text>
          </View>

          <View style={styles.cardBody}>
            {renderStatRow(t('totalFabricValue'), `${t('rs.')} ${ordersData.totalFabricSales}`, colors.text)}
            <View style={[styles.divider, { backgroundColor: colors.divider, marginVertical: 8 }]} />
            {renderStatRow(t('collectedRevenue'), `${t('rs.')} ${ordersData.fabricRevenue}`, colors.success)}
            {renderStatRow(t('remainingDue'), `${t('rs.')} ${ordersData.totalFabricSales - ordersData.fabricRevenue}`, colors.danger)}
          </View>
        </View>

        {/* 5. EXPENSES LIST */}
        <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>🛍️ {t('expenses')}</Text>
            <Text style={{ color: colors.warning, fontWeight: '700' }}>{t('rs.')} {ordersData.expenses}</Text>
          </View>
          {expensesData.length === 0 ? (
            <Text style={{ textAlign: 'center', padding: 20, color: colors.subText }}>{t('noExpenses')}</Text>
          ) : (
            expensesData.map((item, index) => (
              <View key={index} style={[styles.listItem, { borderBottomColor: colors.divider }]}>
                <View>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{item.type}</Text>
                  <Text style={[styles.itemSub, { color: colors.subText }]}>{item.date}</Text>
                </View>
                <Text style={[styles.itemValue, { color: colors.warning }]}>{t('rs.')} {item.amount}</Text>
              </View>
            ))
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* --- DATE PICKER MODAL --- */}
      {showPicker.visible && (
        <DateTimePicker
          value={new Date()}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowPicker({ ...showPicker, visible: false });
            if (event.type === 'set' && selectedDate) {
              const f = formatDate(selectedDate);
              showPicker.type === 'from' ? setFromDate(f) : setToDate(f);
            }
          }}
        />
      )}

      {/* --- GENERIC LIST MODAL (ORDERS) - BOTTOM SHEET --- */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setModalVisible(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{modalTitle}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <FlatList
              data={modalData
                .filter(item =>
                  item.status === 'pending' || item.status === 'inprocess'
                )
                .sort((a, b) => (a.status === 'pending' ? -1 : 1))
              }
              keyExtractor={(item, idx) => idx.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => { navigation.navigate('Pending'); setModalVisible(false); }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.orderCard, { backgroundColor: colors.highlightCard, borderColor: colors.border }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Image
                        source={{ uri: item.image }}
                        style={{ width: 60, height: 60, borderRadius: 30, borderColor: colors.border, borderWidth: 1, marginRight: 12, backgroundColor: colors.divider }}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={styles.orderCardHeader}>
                          <Text style={[styles.orderCustomer, { color: colors.text }]}>{item.customer}</Text>
                          <Text style={{ fontSize: 12, color: item.urgent ? colors.danger : colors.primary, fontWeight: '700' }}>
                            {item.urgent ? t('urgentOrder') : t('normal')}
                          </Text>
                        </View>
                        <Text style={{ color: colors.subText, fontSize: 12 }}>{item.status.toUpperCase()}</Text>
                        <Text style={{ color: colors.subText, fontSize: 12 }}>{item.date}</Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
              ListEmptyComponent={<Text style={{ textAlign: 'center', color: colors.subText, marginTop: 20 }}>{t('noOrders')}</Text>}
            />
          </View>
        </View>
      </Modal>

      {/* --- UNPAID USERS MODAL - BOTTOM SHEET --- */}
      <Modal visible={unpaidDueUserModal} animationType="slide" transparent onRequestClose={() => setUnpaidDueUserModal(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setUnpaidDueUserModal(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{modalTitle}</Text>
              <TouchableOpacity onPress={() => setUnpaidDueUserModal(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <FlatList
              data={unpaidDueUser}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.listItem, { borderBottomColor: colors.divider }]}
                  onPress={() => { setSelectedDueUser(item); setPaidInputs({}); setPaymentModalVisible(true); }}
                >
                  <View>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.itemSub, { color: colors.subText }]}>{item.phone}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.itemValue, { color: colors.danger }]}>{t('rs.')} {item.totalDue}</Text>
                    <Text style={{ fontSize: 10, color: colors.primary }}>{t('tapToPay')}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* --- PAYMENT ENTRY MODAL - BOTTOM SHEET --- */}
      <Modal visible={paymentModalVisible} animationType="slide" transparent onRequestClose={() => setPaymentModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setPaymentModalVisible(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('receivingPayment')}</Text>
              <TouchableOpacity onPress={() => setPaymentModalVisible(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={{ color: colors.subText, marginBottom: 20 }}>{t('enterAmountFor', { name: selectedDueUser?.name })}</Text>

            <ScrollView style={{ maxHeight: 300 }}>
              {selectedDueUser?.orders.map((order, idx) => (
                <View key={order.id} style={{ marginBottom: 15 }}>
                  <Text style={{ color: colors.text, fontSize: 14, marginBottom: 5 }}>
                    Order #{idx + 1} ({order.order_type_top || t('normal')}) - Due: <Text style={{ fontWeight: 'bold' }}>{t('rs.')}{order.amountToPay}</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
                    placeholder={t('enter_amount')}
                    placeholderTextColor={colors.placeholder}
                    keyboardType="numeric"
                    value={paidInputs[order.id] || ''}
                    onChangeText={(t) => {
                      const max = Number(order.amountToPay || 0);
                      if (Number(t) > max) return;
                      setPaidInputs(p => ({ ...p, [order.id]: t }));
                    }}
                  />
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={handlePaymentUpdate}>
              <Text style={styles.primaryButtonText}>{t('confirmPayment')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- SETUP REQUIRED MODAL - ALERT STYLE --- */}
      <Modal visible={setupModalVisible} transparent animationType="fade" onRequestClose={() => { }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.warning + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('setupRequired')}</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {t('setupRequiredDesc')}
            </Text>

            <View style={{ width: '100%', backgroundColor: colors.highlightCard, borderRadius: 10, padding: 15, marginBottom: 20 }}>
              {missingFeatures.map((item, idx) => (
                <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Text style={{ color: colors.danger, marginRight: 8, fontSize: 16 }}>•</Text>
                  <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{item}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary, width: '100%' }]}
              onPress={() => {
                setSetupModalVisible(false);
                navigation.navigate('Profile');
              }}
            >
              <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('okIllAddThem')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- PERMISSION EXPIRED MODAL - ALERT STYLE --- */}
      <Modal visible={permissionModalVisible} transparent animationType="fade" onRequestClose={() => { }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>🔒</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.danger }]}>{t('accessExpired')}</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {t('trialEndedDesc')}
            </Text>

            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.danger, width: '100%' }]}
              onPress={() => {
                const msg = `Name: ${currentUserData?.Name || ''}\nPhone: ${currentUserData?.Phone || ''}\nAddress: ${currentUserData?.Address || ''}`;
                const url = `whatsapp://send?phone=+923447939994&text=${encodeURIComponent(msg)}`;
                Linking.openURL(url).catch(() => Alert.alert('Error', 'WhatsApp not installed'));
              }}
            >
              <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Contact Support</Text>
            </TouchableOpacity>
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
  card: { borderRadius: 16, padding: 20, marginBottom: 20, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 5 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  cardBody: { marginTop: 10 },
  hiddenText: { textAlign: 'center', fontStyle: 'italic', marginVertical: 10 },

  // Stats
  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  statLabel: { fontSize: 15 },
  statValue: { fontSize: 16, fontWeight: '700' },
  divider: { height: 1, width: '100%', marginVertical: 10 },

  // Grid
  statsGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  gridItem: { alignItems: 'center', flex: 1 },
  gridLabel: { fontSize: 12, marginBottom: 4 },
  gridValue: { fontSize: 20, fontWeight: '700' },

  // List Items
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  itemTitle: { fontSize: 16, fontWeight: '600' },
  itemSub: { fontSize: 13, marginTop: 2 },
  itemValue: { fontSize: 16, fontWeight: '700' },

  // Filters
  filterSection: { marginBottom: 20 },
  periodTabs: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 8, padding: 4, marginBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 6 },
  tabText: { fontSize: 13, fontWeight: '600' },
  dateToggle: { alignItems: 'center', padding: 8 },
  dateFilterContainer: { marginTop: 10, padding: 12, borderRadius: 10, borderWidth: 1 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateInput: { flex: 1, padding: 10, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  searchBtn: { paddingHorizontal: 15, justifyContent: 'center', borderRadius: 8 },
  sectionHeader: { fontSize: 12, fontWeight: '700', marginBottom: 10, letterSpacing: 1, textTransform: 'uppercase' },

  // --- MODAL STYLES (Modeled after Profile.js) ---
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

  // Order Cards in Modal
  orderCard: { padding: 10, borderRadius: 8, marginBottom: 10, borderWidth: 1, width: '100%' },
  orderCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  orderCustomer: { fontWeight: '700', fontSize: 15 },

  // Inputs & Buttons
  input: { borderRadius: 8, borderWidth: 1, padding: 12, fontSize: 16 },
  primaryButton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  badge: { fontSize: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', fontWeight: '600' }
});