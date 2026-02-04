import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, Modal, TextInput, Image } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import { useIsFocused } from '@react-navigation/native';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';

const Notification = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#bbbbbb' : '#777777',
    highlightCard: isDark ? '#1A2A3A' : '#E0F7FF',
    modalBg: isDark ? '#1E1E1E' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#F5F5F5',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#eee',
    iconTint: '#1e90ff',
  };

  const [notifications, setNotifications] = useState([]);
  const [fabricModalVisible, setFabricModalVisible] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [fabricCalculation, setFabricCalculation] = useState('');

  const isFocused = useIsFocused();

  // 🔄 Fetch notifications from Firestore (latest first)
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

      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setNotifications(data);
      console.log('📬 Notifications loaded:', data.length);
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
      await deleteNotification(item.id, false);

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

    // If fabricId is null, show modal to calculate fabric
    if (!order?.fabricId) {
      // If fabricId exists, proceed to accept
      await processAcceptOrder(item);
    } else {
      setPendingOrder(item);
      setFabricCalculation(''); // Reset input
      setFabricModalVisible(true);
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

  // ✅ Mark message notification as read
  const handleMessagePress = async (item) => {
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) return;

      // Mark as read in Firestore
      await firestore()
        .collection('UsersData')
        .doc(tailorPhone)
        .collection('Notifications')
        .doc(item.id)
        .update({ read: true });

      // Update local UI
      setNotifications(prev =>
        prev.map(n => n.id === item.id ? { ...n, read: true } : n)
      );

      // Navigate to chat
      navigation.navigate('ChatListScreen', {
        receiverPhone: item.senderPhone,
        receiverName: item.senderName,
      });
    } catch (error) {
      console.error('❌ Error marking message as read:', error);
    }
  };

  // 🧱 Render each notification card
  const renderItem = ({ item }) => {
    const order = item.data?.orderDetails || item.orderDetails || {};
    const type = item?.type || 'order';
    const isMessage = type === 'message';
    const isUrgent = order.orderTypeTop === 'urgent';
    const cardBackgroundColor = item.read ? colors.card : colors.highlightCard;
    console.log("---------", order);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => {
          if (isMessage) {
            handleMessagePress(item);
          }
        }}
        style={[
          styles.card,
          {
            borderLeftColor: isUrgent ? 'red' : cardBackgroundColor,
            backgroundColor: cardBackgroundColor,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>
            {isMessage
              ? `💬 New message from ${item.senderName || 'Customer'}`
              : `🧵 New Order from ${order.name || 'Customer'}`}
          </Text>

          <Text style={[styles.detail, { color: colors.subText }]}>
            📞 {isMessage ? item.senderPhone : order.phone}
          </Text>

          {!isMessage ? (
            <>
              <Text style={[styles.detail, { color: colors.subText }]}>
                👕 {order.clothType || 'N/A'} | 🎨 {order.clothColor || 'N/A'}
              </Text>
              <Text style={[styles.detail, { color: colors.subText }]}>
                🏠 {order.address || 'N/A'}
              </Text>
            </>
          ) : (
            <Text style={[styles.detail, { color: colors.subText }]} numberOfLines={1}>
              💭 {order.messageText || 'New message received.'}
            </Text>
          )}
          <Text style={[styles.time, { color: colors.placeholder }]}>{formatDateTime(item.createdAt)}</Text>
        </View>

        {!isMessage && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.smallButton, styles.acceptBtn]}
              onPress={() => handleAccept(item)}
            >
              <Text style={styles.btnText}>Accept</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.smallButton, styles.denyBtn]}
              onPress={() => handleDeny(item)}
            >
              <Text style={styles.btnText}>Deny</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {notifications.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.subText }]}>No notifications yet 📭</Text>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Fabric Calculation Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={fabricModalVisible}
        onRequestClose={() => setFabricModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Fabric Calculation</Text>
            <Text style={[styles.modalSubtitle, { color: colors.subText }]}>
              Please calculate and enter the fabric required for this order.
            </Text>

            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }
              ]}
              placeholder="e.g. 4 meters"
              placeholderTextColor={colors.placeholder}
              value={fabricCalculation}
              onChangeText={setFabricCalculation}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => setFabricModalVisible(false)}
              >
                <Text style={{ color: colors.text }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: '#28A745' }]}
                onPress={handleConfirmFabric}
              >
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Accept Order</Text>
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
  container: { flex: 1, padding: 8 },
  emptyText: { textAlign: 'center', marginTop: 40, fontSize: 15 },
  card: {
    borderRadius: 10,
    marginVertical: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    borderLeftWidth: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  title: { fontWeight: 'bold', fontSize: 14 },
  detail: { fontSize: 12, marginTop: 2 },
  time: { fontSize: 11, marginTop: 3 },
  actions: { flexDirection: 'column', justifyContent: 'center', marginLeft: 8 },
  smallButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    marginVertical: 3,
    alignItems: 'center',
  },
  acceptBtn: { backgroundColor: '#28A745' },
  denyBtn: { backgroundColor: '#DC3545' },
  btnText: { color: '#FFF', fontWeight: 'bold', fontSize: 11 },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '85%',
    padding: 20,
    borderRadius: 10,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14,
    marginBottom: 15,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 5,
    marginLeft: 10,
  },
});