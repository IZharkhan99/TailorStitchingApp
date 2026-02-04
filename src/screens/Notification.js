import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, Modal, TextInput, Image, Dimensions } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import { useIsFocused } from '@react-navigation/native';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';
import normalizePhone from '../Components/normalizePhone';

const Notification = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#F4F6F8',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#2D3748',
    subText: isDark ? '#A0AEC0' : '#718096',
    highlightCard: isDark ? '#2D3748' : '#EBF8FF', // Light tint for unread
    modalBg: isDark ? '#2D2D2D' : '#ffffff',
    inputBg: isDark ? '#404040' : '#F7FAFC',
    placeholder: isDark ? '#888888' : '#A0AEC0',
    border: isDark ? '#4A5568' : '#E2E8F0',
    divider: isDark ? '#4A5568' : '#EDF2F7',
    primary: '#3182CE',
    success: '#38A169',
    danger: '#E53E3E',
    shadow: isDark ? '#000' : '#CBD5E0',
  };

  const [notifications, setNotifications] = useState([]);
  const [fabricModalVisible, setFabricModalVisible] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [fabricCalculation, setFabricCalculation] = useState('');

  const isFocused = useIsFocused();

  // 🔄 Fetch notifications from Firestore (latest first) and enrich with Customer data
  const fetchNotifications = async () => {
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) return;

      const snapshot = await firestore()
        .collection('UsersData')
        .doc(tailorPhone)
        .collection('Notifications')
        .orderBy('createdAt', 'desc')
        .get();

      // Filter out message types, keep only orders
      const rawData = snapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter(item => item.type !== 'message');

      // Enrich notifications with up-to-date customer image and name
      const enrichedData = await Promise.all(rawData.map(async (item) => {
        const order = item.data?.orderDetails || item.orderDetails || {};
        const phone = order.phone;

        if (phone) {
          try {
            const formattedPhone = normalizePhone(phone);
            const customerDoc = await firestore()
              .collection('UsersData')
              .doc(tailorPhone)
              .collection('Customers')
              .doc(formattedPhone)
              .get();

            if (customerDoc.exists) {
              const cData = customerDoc.data();
              return {
                ...item,
                customerName: cData.name,
                customerImage: cData.image,
              };
            }
          } catch (e) {
            console.log('Error fetching customer details for notification:', e);
          }
        }
        return item;
      }));

      setNotifications(enrichedData);
      console.log('📬 Notifications loaded (Orders only):', enrichedData.length);
    } catch (error) {
      console.error('❌ Error fetching notifications:', error);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [isFocused]);

  // Logic to process the acceptance after checks
  const processAcceptOrder = async (item, fabricData = null) => {
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) return;

      // Handle both structure possibilities safely
      const order = item.data?.orderDetails || item.orderDetails;

      const orderItem = {
        id: order.uniqueId,
        orderType: order.orderTypeTop,
        orderTypeBottom: order.orderTypeBottom,
        color: order.clothColor,
        clothType: order.clothType,
        additionalInstructions: order.additionalInstructions,
        design: {
          designType: order.designType,
          measurements: order.measurements || [],
          garmentFeatures: order.garmentFeatures || [],
        },
        Status: 'pending',
        orderAt: formatDateTime(),
        completeAt: 0,
        AmountStatus: {
          Paid: 0,
          unPaid: 0,
        },
        // Store calculated fabric if provided
        ...(fabricData ? { fabricCalculation: fabricData } : {}),
      };

      const db = firestore();
      const orderRef = db
        .collection('UsersData')
        .doc(tailorPhone)
        .collection('PlaceOrders')
        .doc(order.phone);

      const orderSnap = await orderRef.get();
      const prev = orderSnap.exists && orderSnap.data() ? orderSnap.data() : {};
      const existingOrders = Array.isArray(prev.orders) ? prev.orders : [];

      await orderRef.set(
        {
          ...prev,
          name: order.name,
          phone: order.phone,
          address: order.address,
          image: order.image || '',
          orders: [...existingOrders, orderItem],
          orderDate: formatDateTime(),
        },
        { merge: true }
      );

      // Delete notification after accepting
      //await deleteNotification(item.id, false);

      // Send confirmation push
      SendPushNotification(
        order.phone,
        "Tailor Stitching App 👔",
        "Your order has been accepted!",
        {
          type: "message",
          senderName: order?.name,
          senderPhone: order?.phone,
        }
      );

      Alert.alert('✅ Order Accepted', 'This order has been added to your Pending Orders.');
    } catch (error) {
      console.error('❌ Error accepting order:', error);
      Alert.alert('Error', 'Something went wrong while accepting the order.');
    }
  };

  // ✅ Handle Accept Press
  const handleAccept = async (item) => {
    const order = item.data?.orderDetails || item.orderDetails;
    console.log("item fabricId:", order?.fabricId);

   
    if (!order?.fabricId) {
      // If fabricId exists, proceed to accept
      await processAcceptOrder(item);
    } else {
      //setPendingOrder(item);
      //setFabricCalculation(''); // Reset input
      //setFabricModalVisible(true);
    }
  };

  // ✅ Confirm Fabric Calculation from Modal
  const handleConfirmFabric = async () => {
    if (pendingOrder) {
      setFabricModalVisible(false);
      await processAcceptOrder(pendingOrder, fabricCalculation);
      setPendingOrder(null);
    }
  };

  // 🔴 Deny Order
  const handleDeny = async (item) => {
    try {
      const order = item.data?.orderDetails || item.orderDetails;
      await deleteNotification(item.id, false);

      SendPushNotification(
        order.phone,
        "Tailor Stitching App 👔",
        "Unfortunately, your order has been denied.",
        {
          type: "message",
          senderName: order?.name,
          senderPhone: order?.phone,
        }
      );

      Alert.alert('🚫 Order Denied', 'You have denied this order.');
    } catch (error) {
      console.error("❌ Error denying order:", error);
    }
  };

  // 🗑️ Delete Notification
  const deleteNotification = async (id, showAlert = true) => {
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) return;

      await firestore()
        .collection('UsersData')
        .doc(tailorPhone)
        .collection('Notifications')
        .doc(id)
        .delete();

      setNotifications(prev => prev.filter(n => n.id !== id));
      if (showAlert) Alert.alert('Deleted', 'Notification removed successfully.');
    } catch (error) {
      console.error('❌ Error deleting notification:', error);
    }
  };

  // 🧱 Render each notification card (Order Only)
  const renderItem = ({ item }) => {
    const order = item.data?.orderDetails || item.orderDetails || {};
    const isUrgent = order.orderTypeTop === 'urgent';
    const cardBackgroundColor = item.read ? colors.card : colors.highlightCard;
    
    // Use fetched customer data if available, otherwise fallback to notification data
    const displayName = item.customerName || 'Customer';
    const displayImage = item.customerImage;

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
               {`New Order ${isUrgent ? '• URGENT ⚡' : ''}`}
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
              <Text style={[styles.actionText, { color: colors.danger }]}>Deny</Text>
            </TouchableOpacity>
            
            <View style={{width: 10}} />

            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: colors.success + '15' }]}
              onPress={() => handleAccept(item)}
            >
              <Text style={[styles.actionText, { color: colors.success }]}>Accept</Text>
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
          <Text style={[styles.emptyText, { color: colors.subText }]}>No new notifications</Text>
          <Text style={[styles.emptySubText, { color: colors.placeholder }]}>You're all caught up!</Text>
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
                <Text style={[styles.modalTitle, { color: colors.text }]}>Fabric Calculation</Text>
            </View>
            
            <Text style={[styles.modalSubtitle, { color: colors.subText }]}>
              Enter the amount of fabric required for this order (e.g., in meters).
            </Text>

            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }
              ]}
              placeholder="e.g. 4.5 meters"
              placeholderTextColor={colors.placeholder}
              value={fabricCalculation}
              onChangeText={setFabricCalculation}
              autoFocus
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel, { borderColor: colors.border }]}
                onPress={() => setFabricModalVisible(false)}
              >
                <Text style={[styles.modalBtnText, { color: colors.subText }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm, { backgroundColor: colors.success }]}
                onPress={handleConfirmFabric}
              >
                <Text style={[styles.modalBtnText, { color: '#FFF' }]}>Confirm & Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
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
    marginBottom: 24,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
});