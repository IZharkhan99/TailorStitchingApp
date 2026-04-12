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
import { getOrders, updateOrder, deleteOrder } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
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
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  // --- STATE ---
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [previewOrder, setPreviewOrder] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState(null);

  // Toggle states within modal
  const [showGarment, setShowGarment] = useState({});
  const [expandedOrders, setExpandedOrders] = useState({});

  const [showImage, setShowImage] = useState(false);
  const [processingOrderId, setProcessingOrderId] = useState(null);

  // Monitoring
  const [alertedOrders, setAlertedOrders] = useState(new Set());

  const fetchOrders = async (forceRefresh = false) => {
    if (!forceRefresh) setLoading(true);
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;

      const { data } = await getOrders(uniquePhone, { status: ['pending', 'inprocess'] }, forceRefresh);
      
      const grouped = {};
      data.forEach(o => {
        const key = o.customer_phone;
        if (!grouped[key]) {
          grouped[key] = {
            id: key,
            name: o.customer_name,
            phone: o.customer_phone,
            address: o.customer_address,
            image: o.customer_image,
            orders: [],
            allOrdersRef: []
          };
        }
        
        grouped[key].orders.push({
          ...o,
          Status: o.status,
          orderType: o.order_type_top || (o.is_urgent ? 'Urgent' : 'Normal'),
          design: {
            designType: o.design_type,
            measurements: o.measurements,
            garmentFeatures: o.garment_features
          },
          clothType: o.cloth_type,
          orderAt: o.order_date || o.created_at,
          completeAt: o.complete_date,
          additionalInstructions: o.additional_instructions
        });
      });

      const orderList = Object.values(grouped);
      setOrders(orderList);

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

  // --- DEADLINE MONITORING ---
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      orders.forEach(customer => {
        customer.orders.forEach(order => {
          if (order.orderType === 'Urgent' && order.completeAt && !alertedOrders.has(order.id)) {
            const deadline = order.completeAt.toDate ? order.completeAt.toDate() : new Date(order.completeAt);
            if (deadline instanceof Date && !isNaN(deadline) && now > deadline) {
              Alert.alert(
                t('urgentOrderDetected'),
                t('orderDueAlert', { name: customer.name, design: order.design?.designType || 'Custom' })
              );
              setAlertedOrders(prev => {
                const next = new Set(prev);
                next.add(order.id);
                return next;
              });
            }
          }
        });
      });
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, [orders, alertedOrders]);

  const formatDeadline = (completeAt) => {
    if (!completeAt) return t('noDeadline');
    const date = completeAt.toDate ? completeAt.toDate() : new Date(completeAt);
    if (!(date instanceof Date) || isNaN(date)) return t('invalidDate');

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';

    hours = hours % 12;
    hours = hours ? hours : 12;

    return `${day}/${month}/${year} ${hours}:${minutes} ${ampm}`;
  };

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
    // Changed dependency: Only reset when the customer ID changes, not when internal data (like status) updates
  }, [selectedCustomer?.id]);

  // --- ACTIONS ---

  const handleCompleteOrder = async (orderId, newStatus) => {
    setProcessingOrderId(orderId);
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;

      // Update via dataService
      await updateOrder(orderId, {
        status: newStatus.toLowerCase(),
        complete_date: formatDateTime()
      });

      Alert.alert("Success", `Order marked as ${newStatus}`);

      // Send Notification
      SendPushNotification(
        selectedCustomer.phone,
        "Tailor Stitching App 👔",
        `Your order has been ${newStatus} successfully!`,
        { type: "message", senderName: "Tailor", senderPhone: uniquePhone }
      );

      // 2. Update local state BUT DO NOT REMOVE ITEM YET
      const updatedViewOrders = selectedCustomer.orders.map(o => {
        if (String(o.id) === String(orderId)) {
          return { ...o, Status: newStatus.toLowerCase() };
        }
        return o;
      });

      // 3. Check if we should close the modal
      const hasPendingWork = updatedViewOrders.some(o =>
        o.Status === 'pending' || o.Status === 'inprocess'
      );

      if (!hasPendingWork) {
        setSelectedCustomer(null);
      } else {
        setSelectedCustomer(prev => ({
          ...prev,
          orders: updatedViewOrders
        }));
      }

      fetchOrders(true);

    } catch (error) {
      console.error('Update Status Error:', error);
      Alert.alert("Error", "Failed to update status.");
    } finally {
      setProcessingOrderId(null);
    }
  };

  const promptDeleteOrder = (order) => {
    setOrderToDelete(order);
    setShowDeleteModal(true);
  };

  const performDeleteOrder = async () => {
    if (!orderToDelete || !selectedCustomer) return;

    try {
      await deleteOrder(orderToDelete.id);

      const newOrders = selectedCustomer.orders.filter(o => o.id !== orderToDelete.id);

      if (newOrders.length === 0) {
        setSelectedCustomer(null);
      } else {
        setSelectedCustomer(prev => ({
          ...prev,
          orders: newOrders
        }));
      }

      setShowDeleteModal(false);
      setOrderToDelete(null);

      fetchOrders(true);

    } catch (e) {
      console.error('Delete Error', e);
      Alert.alert('Error', 'Failed to delete order.');
      setShowDeleteModal(false);
    }
  };

  const handleUpdateNavigation = (order) => {
    const orderDetails = {
      name: selectedCustomer.name,
      phone: selectedCustomer.phone,
      address: selectedCustomer.address,
      image: selectedCustomer.image,
      order: order,
    };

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
              {isUrgent && (
                <View style={styles.urgentBadge}>
                  <Text style={styles.urgentText}>{t('urgentOrder')}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.subText, { color: colors.subText }]}>{item.phone}</Text>
            <Text style={[styles.subText, { color: colors.primary }]}>
              {item.orders.length} {item.orders.length > 1 ? t('pendingOrderCountPlural') : t('pendingOrderCount')}
            </Text>
            {isUrgent && item.orders.find(o => o.orderType === 'Urgent')?.completeAt && (
              <Text style={[styles.subText, { color: colors.urgent, fontWeight: '600', fontSize: 11, marginTop: 2 }]}>
                {t('deadline')}: {formatDeadline(item.orders.find(o => o.orderType === 'Urgent').completeAt)}
              </Text>
            )}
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
            placeholder={t('searchCustomersPlaceholder')}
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
              <Text style={{ color: colors.subText }}>{t('noPendingOrders')}</Text>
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
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('orderDetails')}</Text>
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
                  const isExpanded = !!expandedOrders[order.id];
                  const status = order.Status ? order.Status.toLowerCase() : 'pending';
                  const isPending = status === 'pending';
                  const isCompleted = status === 'complete';

                  return (
                    <View
                      key={idx}
                      style={[styles.orderCard, {
                        backgroundColor: order.orderType === 'Urgent' ? (isDark ? '#3E1818' : '#FFF0F0') : colors.inputBg,
                        borderColor: order.orderType === 'Urgent' ? colors.urgent : colors.border
                      }]}
                    >
                      {/* Order Header - Clickable for Accordion Toggle */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          // Accordion logic: Close others, toggle current
                          setExpandedOrders(prev => prev[order.id] ? {} : { [order.id]: true });
                        }}
                        style={[styles.orderHeader, { marginBottom: isExpanded ? 8 : 0 }]}
                      >
                        <Text style={[styles.designType, { color: colors.text }]}>{order.design?.designType || t('Custom Design')}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>

                          <View style={{ backgroundColor: isCompleted ? colors.success : "#007AFF", padding: 5, borderRadius: 5 }}>
                            <Text style={styles.statusText}>{order.Status ? t(order.Status.toLowerCase()) : ''}</Text>
                          </View>
                          <Text> </Text>
                          <View style={[styles.statusBadge, { backgroundColor: order.orderType === 'Urgent' ? colors.urgent : colors.success, marginRight: 8 }]}>
                            <Text style={styles.statusText}>{order.orderType === 'Urgent' ? t('urgent') : t('Normal')}</Text>
                          </View>
                          <Text style={{ fontSize: 14, color: colors.subText }}>{isExpanded ? '▲' : '▼'}</Text>
                        </View>
                      </TouchableOpacity>

                      {/* Collapsible Content */}
                      {isExpanded && (
                        <View>
                          <Text style={[styles.orderDetailText, { color: colors.subText }]}>{t('cloth')}: <Text style={{ color: colors.text }}>{order.clothType}</Text></Text>
                          <Text style={[styles.orderDetailText, { color: colors.subText }]}>{t('date')}: <Text style={{ color: colors.text }}>{order.orderAt}</Text></Text>
                          {order.orderType === 'Urgent' && order.completeAt && (
                            <Text style={[styles.orderDetailText, { color: colors.urgent, fontWeight: 'bold' }]}>
                              {t('deadline')}: <Text style={{ color: colors.urgent }}>{formatDeadline(order.completeAt)}</Text>
                            </Text>
                          )}
                          {order.additionalInstructions ? (
                            <Text style={[styles.orderDetailText, { color: colors.text, fontStyle: 'italic', marginTop: 4 }]}>{t('note')}: {order.additionalInstructions}</Text>
                          ) : null}

                          {/* Measurements - SHOWN BY DEFAULT */}
                          <View style={styles.measurementsContainer}>
                            <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('measurements')}</Text>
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
                              {showGarment[order.id] ? t('hideDetails') : t('showGarmentFeatures')}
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

                          {/* NEW ACTION ROW - Grid Layout */}
                          <View style={[styles.actionContainer, { borderTopColor: colors.border }]}>
                            <View style={styles.actionGrid}>
                              <TouchableOpacity
                                style={[styles.gridActionBtn, { backgroundColor: colors.highlight }]}
                                onPress={() => setPreviewOrder(order)}
                              >
                                <AppIcons name="eye" size={18} color={colors.primary} />
                                <Text style={[styles.gridActionText, { color: colors.primary }]}>{t('preview')}</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[styles.gridActionBtn, { backgroundColor: colors.highlight }]}
                                onPress={() => handleUpdateNavigation(order)}
                              >
                                <AppIcons name="create" size={18} color={colors.primary} />
                                <Text style={[styles.gridActionText, { color: colors.primary }]}>{t('edit')}</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[styles.gridActionBtn, { backgroundColor: isDark ? '#3E1818' : '#FFF0F0' }]}
                                onPress={() => promptDeleteOrder(order)}
                              >
                                <Image source={icons.trash} style={{ width: 18, height: 18, tintColor: colors.danger }} />
                                <Text style={[styles.gridActionText, { color: colors.danger }]}>{t('delete')}</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[styles.gridActionBtn, {
                                  backgroundColor: isCompleted ? '#ccc' : (isPending ? colors.primary : colors.success)
                                }]}
                                onPress={() => !isCompleted && handleCompleteOrder(order.id, isPending ? 'inprocess' : 'complete')}
                                disabled={processingOrderId === order.id || isCompleted}
                              >
                                {processingOrderId === order.id ? (
                                  <ActivityIndicator size="small" color="#FFF" />
                                ) : (
                                  <Text style={[styles.gridActionText, { color: isCompleted ? '#666' : '#FFF' }]}>
                                    {isCompleted ? t('done') : (isPending ? t('inProcess') : t('complete'))}
                                  </Text>
                                )}
                              </TouchableOpacity>
                            </View>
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

      {/* --- PREVIEW MODAL --- */}
      <Modal
        visible={!!previewOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setPreviewOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setPreviewOrder(null)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '90%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('orderPreview')}</Text>
              <TouchableOpacity onPress={() => setPreviewOrder(null)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            {previewOrder && (
              <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                <View style={[styles.orderCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                  <Text style={[styles.designType, { color: colors.text, marginBottom: 8 }]}>{previewOrder.design?.designType || 'Custom Design'}</Text>
                  <Text style={[styles.orderDetailText, { color: colors.subText }]}>{t('cloth')}: <Text style={{ color: colors.text }}>{previewOrder.clothType}</Text></Text>
                  <Text style={[styles.orderDetailText, { color: colors.subText }]}>{t('date')}: <Text style={{ color: colors.text }}>{previewOrder.orderAt}</Text></Text>
                  {previewOrder.additionalInstructions ? (
                    <Text style={[styles.orderDetailText, { color: colors.text, fontStyle: 'italic', marginTop: 4 }]}>{t('note')}: {previewOrder.additionalInstructions}</Text>
                  ) : null}
                </View>

                {/* Measurements */}
                <View style={styles.measurementsContainer}>
                  <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('measurements')}</Text>
                  <View style={styles.measurementGrid}>
                    {previewOrder.design?.measurements?.map((m, i) => (
                      <View key={i} style={[styles.measurementBox, { backgroundColor: colors.card }]}>
                        <View style={styles.mIconContainer}>
                          <AppIcons name={m.iconName || 'no'} size={50} style={styles.mIcon} />
                          <Text style={[styles.mLabel, { color: colors.subText }]} numberOfLines={1}>{m.fieldName}</Text>
                        </View>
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

                {/* Garments */}
                <View style={[styles.garmentContainer, { marginTop: 20 }]}>
                  <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('garmentFeatures')}</Text>
                  {previewOrder.design?.garmentFeatures?.map((f, i) => (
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
              </ScrollView>
            )}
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
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('deleteOrder')}</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {t('deleteOrderConfirm')}
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={performDeleteOrder}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('delete')}</Text>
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
  urgentBadge: { backgroundColor: '#FF3B30', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4, alignItems: 'center' },
  urgentText: { color: '#FFF', fontSize: 9, fontWeight: 'bold' },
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
  mValueStack: {
    flexDirection: 'column', marginLeft: 6,
    justifyContent: 'center', alignItems: 'center'
  },
  mValueSmall: { fontSize: 11, lineHeight: 12, fontWeight: '600' },
  mValueDivider: { width: 14, height: 1, marginVertical: 2 },

  // Garment & Toggle
  toggleBtn: { marginTop: 12, paddingVertical: 8, borderTopWidth: 1, },
  garmentContainer: { marginTop: 4, paddingHorizontal: 4 },
  featureRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5 },

  // Actions
  actionContainer: { marginTop: 16, paddingTop: 16, borderTopWidth: 1 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  gridActionBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6
  },
  gridActionText: { fontSize: 14, fontWeight: '600' },
});

export default PendingOrder;