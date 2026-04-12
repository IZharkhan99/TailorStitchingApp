import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, Modal, TextInput, Image, Dimensions, ActivityIndicator, ScrollView } from 'react-native';
import { 
  getNotifications, 
  acceptOrder, 
  denyOrder, 
  deleteNotification, 
  getFabrics 
} from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';

const Notification = ({ navigation }) => {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  // Dynamic colors based on theme
  // Unified Color Palette removed as it is now in useTheme() hook

  const [notifications, setNotifications] = useState([]);
  const [fabricModalVisible, setFabricModalVisible] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [fabricCalculation, setFabricCalculation] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // New State for Image Viewing and Price Calculation
  const [viewImage, setViewImage] = useState(null);
  const [fabricUnitCost, setFabricUnitCost] = useState(0);
  const [calculatedCost, setCalculatedCost] = useState(0);

  const isFocused = useIsFocused();

  // 🔄 Fetch notifications (latest first) and enrich with Customer data
  const fetchNotifications = async () => {
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) return;

      const { data } = await getNotifications(tailorPhone, true);
      // Filter out message types, keep only orders
      const ordersOnly = (data || []).filter(item => item.type === 'order');
      
      setNotifications(ordersOnly);
    } catch (error) {
      console.error('❌ Error fetching notifications:', error);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [isFocused]);

  // Helper to fetch fabric price details
  const fetchFabricDetails = async (fabricId) => {
    try {
      const { data } = await getFabrics(); // This is getting all fabrics, normally we'd find the specific one
      const fabric = data.find(f => f.id === fabricId);
      if (fabric) {
        setFabricUnitCost(parseFloat(fabric.price_per_meter || fabric.pricePerMeter) || 0);
      }
    } catch (e) {
      console.error("Error fetching fabric price", e);
    }
  };

  // Logic to process the acceptance after checks
  const processAcceptOrder = async (item, fabricQty = 0, fabricCost = 0) => {
    setIsLoading(true);
    try {
      await acceptOrder(item, fabricQty, fabricCost);
      
      setIsLoading(false);
      setTimeout(() => {
        Alert.alert(t('Order Accepted'), t('This order has been added to your Pending Orders.'));
      }, 100);
      fetchNotifications();
      return true;
    } catch (error) {
      console.error('❌ Error accepting order:', error);
      setIsLoading(false);
      setTimeout(() => {
        Alert.alert(t('Error'), t('Something went wrong while accepting the order.'));
      }, 100);
      return false;
    }
  };

  // ✅ Handle Accept Press
  const handleAccept = async (item) => {
    const orderData = JSON.parse(item.data || '{}');
    const fabricId = orderData.fabricId;

    if (!fabricId) {
      await processAcceptOrder(item);
    } else {
      setPendingOrder(item);
      setFabricCalculation('');
      setFabricUnitCost(0);
      setCalculatedCost(0);
      setFabricModalVisible(true);
      fetchFabricDetails(fabricId);
    }
  };

  // Handle Quantity Input Change
  const handleQuantityChange = (text) => {
    setFabricCalculation(text);
    const qty = parseFloat(text);
    if (!isNaN(qty) && fabricUnitCost > 0) {
      setCalculatedCost(qty * fabricUnitCost);
    } else {
      setCalculatedCost(0);
    }
  };

  // ✅ Confirm Fabric Calculation from Modal
  const handleConfirmFabric = async () => {
    if (pendingOrder) {
      const amount = parseFloat(fabricCalculation);
      if (isNaN(amount) || amount <= 0) {
        Alert.alert(t('Invalid Input'), t('Please enter a valid numeric amount (e.g. 4.5).'));
        return;
      }

      setFabricModalVisible(false);
      await processAcceptOrder(pendingOrder, amount, calculatedCost);
    }
  };

  // 🔴 Deny Order
  const handleDeny = async (item) => {
    try {
      await denyOrder(item);
      Alert.alert(t('🚫 Order Denied'), t('You have denied this order.'));
      fetchNotifications();
    } catch (error) {
      console.error("❌ Error denying order:", error);
    }
  };

  // 🗑️ Delete Notification
  const removeNotification = async (id, showAlert = true) => {
    try {
      await deleteNotification(id);
      setNotifications(prev => prev.filter(n => n.id !== id));
      if (showAlert) Alert.alert(t('Deleted'), t('Notification removed successfully.'));
    } catch (error) {
      console.error('❌ Error deleting notification:', error);
    }
  };

  // 🧱 Render each notification card (Order Only)
  const renderItem = ({ item }) => {
    console.log("----------------------->>>>>item", JSON.stringify(item));
    const order = item.data?.orderDetails || item.orderDetails || {};
    const isUrgent = order.orderTypeTop === 'Urgent';
    const cardBackgroundColor = item.read ? colors.card : colors.highlightCard;

    // Use fetched customer data if available, otherwise fallback to notification data
    const displayName = item.title || t('Customer');
    const displayImage = null; // We can enrich this later if needed

    return (
      <View
        style={[
          styles.cardContainer,
          {
            backgroundColor: cardBackgroundColor,
            borderColor: colors.border,
            borderLeftColor: isUrgent ? colors.danger : (item.read ? colors.border : colors.primary),
            borderLeftWidth: isUrgent ? 4 : (item.read ? 1 : 4),
          },
        ]}
      >
        <View style={styles.cardHeader}>
          {/* Avatar */}
          <View style={styles.avatarContainer}>
            <Image
              source={displayImage ? { uri: displayImage } : require('../Resource/profile.png')}
              style={styles.avatar}
            />
          </View>

          {/* Content */}
          <View style={styles.cardContent}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: colors.text }]}>
                {displayName}
              </Text>
              <Text style={[styles.time, { color: colors.subText }]}>{formatDateTime(item.createdAt)}</Text>
            </View>

            <Text style={[styles.subTitle, { color: colors.primary }]}>
              {t('New Order')} {isUrgent ? `• ${t('URGENT')} ⚡` : ''}
            </Text>

            <Text style={[styles.detailText, { color: colors.subText }]}>
              📞 {order.phone}
            </Text>

            <View style={styles.orderDetailContainer}>
              <Text style={[styles.detailText, { color: colors.text }]}>
                🧵 {order.clothType || 'N/A'} • 🎨 {order.clothColor || 'N/A'}
              </Text>
              <Text style={[styles.detailText, { color: colors.subText, marginTop: 2 }]} numberOfLines={1}>
                📍 {order.address || 'No address provided'}
              </Text>
            </View>
          </View>
        </View>

        {/* Action Buttons for Orders */}
        <View style={[styles.actionRow, { borderTopColor: colors.divider }]}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.danger + '15' }]} // 15 is hex alpha (~8%)
            onPress={() => handleDeny(item)}
          >
            <Text style={[styles.actionText, { color: colors.danger }]}>{t('Deny')}</Text>
          </TouchableOpacity>

          <View style={{ width: 10 }} />

          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.success + '15' }]} // 15 is hex alpha
            onPress={() => handleAccept(item)}
          >
            <Text style={[styles.actionText, { color: colors.success }]}>{t('Accept')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Image source={require('../Resource/profile.png')} style={[styles.emptyImage, { tintColor: colors.subText }]} />
          <Text style={[styles.emptyText, { color: colors.subText }]}>{t('No new notifications')}</Text>
          <Text style={[styles.emptySubText, { color: colors.placeholder }]}>{t("You're all caught up!")}</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Fabric Calculation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={fabricModalVisible}
        onRequestClose={() => setFabricModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.modalBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('Fabric Calculation')}</Text>
            </View>

            {/* Fabric Details Section */}
            {pendingOrder && (
              <View style={styles.fabricDetailsContainer}>
                <Text style={[styles.detailLabel, { color: colors.text }]}>{t('Fabric Details')}:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fabricScroll}>
                  {((pendingOrder.data?.orderDetails?.fabricImage || pendingOrder.orderDetails?.fabricImage) || []).map((img, index) => (
                    <TouchableOpacity key={index} onPress={() => setViewImage(img)} activeOpacity={0.8}>
                      <Image source={{ uri: img }} style={styles.fabricImagePreview} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <View style={styles.fabricInfoRow}>
                  <Text style={[styles.fabricInfoText, { color: colors.subText }]}>
                    Type: <Text style={{ color: colors.text, fontWeight: '600' }}>{pendingOrder.data?.orderDetails?.clothType || pendingOrder.orderDetails?.clothType || 'N/A'}</Text>
                  </Text>
                  <Text style={[styles.fabricInfoText, { color: colors.subText }]}>
                    Color: <Text style={{ color: colors.text, fontWeight: '600' }}>{pendingOrder.data?.orderDetails?.clothColor || pendingOrder.orderDetails?.clothColor || 'N/A'}</Text>
                  </Text>
                </View>
              </View>
            )}

            <Text style={[styles.modalSubtitle, { color: colors.subText }]}>
              {t('Enter the amount of fabric required for this order (e.g., in meters).')}
            </Text>

            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }
              ]}
              placeholder="e.g. 4.5 meters"
              placeholderTextColor={colors.placeholder}
              value={fabricCalculation}
              onChangeText={handleQuantityChange}
              autoFocus
              keyboardType="numeric"
            />

            {/* Price Calculation Display */}
            {fabricUnitCost > 0 && (
              <View style={[styles.priceCalculationBox, { backgroundColor: colors.highlightCard }]}>
                <Text style={[styles.priceText, { color: colors.subText }]}>
                  {t('Price per meter')}: <Text style={{ color: colors.text, fontWeight: '600' }}>Rs. {fabricUnitCost}</Text>
                </Text>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <Text style={[styles.totalPriceText, { color: colors.primary }]}>
                  {t('Total Cost')}: Rs. {calculatedCost.toFixed(2)}
                </Text>
              </View>
            )}

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel, { borderColor: colors.border }]}
                onPress={() => setFabricModalVisible(false)}
              >
                <Text style={[styles.modalBtnText, { color: colors.subText }]}>{t('Cancel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm, { backgroundColor: colors.success }]}
                onPress={handleConfirmFabric}
              >
                <Text style={[styles.modalBtnText, { color: '#FFF' }]}>{t('Confirm & Accept')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Loading Modal */}
      <Modal
        transparent={true}
        animationType="fade"
        visible={isLoading}
        onRequestClose={() => { }}
      >
        <View style={styles.loaderOverlay}>
          <View style={[styles.loaderCard, { backgroundColor: colors.card }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loaderText, { color: colors.text }]}>{t('Accepting Order')}...</Text>
          </View>
        </View>
      </Modal>

      {/* Full Screen Image Viewer Modal */}
      <Modal
        visible={!!viewImage}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setViewImage(null)}
      >
        <View style={styles.fullImageOverlay}>
          <TouchableOpacity
            style={styles.closeImageBtn}
            onPress={() => setViewImage(null)}
            hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          >
            <Text style={styles.closeImageText}>✕</Text>
          </TouchableOpacity>
          <Image
            source={{ uri: viewImage }}
            style={styles.fullImage}
            resizeMode="contain"
          />
        </View>
      </Modal>
    </View>
  );
};

export default Notification;

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 40 },

  // Empty State
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: -50 },
  emptyImage: { width: 80, height: 80, marginBottom: 16, opacity: 0.5 },
  emptyText: { fontSize: 18, fontWeight: 'bold' },
  emptySubText: { fontSize: 14, marginTop: 5 },

  // Card Styles
  cardContainer: {
    borderRadius: 12,
    marginBottom: 16,
    padding: 16,
    borderWidth: 1,
    // Shadow for iOS
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    // Elevation for Android
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
  },
  avatarContainer: {
    marginRight: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#eee',
  },
  cardContent: {
    flex: 1,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  time: {
    fontSize: 11,
    fontWeight: '500',
  },
  subTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  detailText: {
    fontSize: 13,
    lineHeight: 18,
  },
  orderDetailContainer: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },

  // Action Buttons
  actionRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontWeight: '700',
    fontSize: 14,
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  modalHeader: {
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  modalSubtitle: {
    fontSize: 14,
    marginBottom: 20,
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 16,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  modalBtn: {
    flex: 0.48,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnCancel: {
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  modalBtnConfirm: {
    // bg handled inline
  },
  modalBtnText: {
    fontWeight: '600',
    fontSize: 15,
  },

  // Fabric Details in Modal
  fabricDetailsContainer: {
    marginBottom: 16,
    width: '100%',
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  fabricScroll: {
    marginBottom: 10,
  },
  fabricImagePreview: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: 8,
    backgroundColor: '#eee',
  },
  fabricInfoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  fabricInfoText: {
    fontSize: 13,
    marginRight: 12,
  },

  // Price Calculation Styles
  priceCalculationBox: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  priceText: {
    fontSize: 14,
    marginBottom: 4,
  },
  divider: {
    height: 1,
    marginVertical: 6,
    opacity: 0.5,
  },
  totalPriceText: {
    fontSize: 16,
    fontWeight: 'bold',
  },

  // Loader Styles
  loaderOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loaderCard: {
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    minWidth: 180,
  },
  loaderText: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },

  // Full Screen Image Viewer Styles
  fullImageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height * 0.8,
  },
  closeImageBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeImageText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
});