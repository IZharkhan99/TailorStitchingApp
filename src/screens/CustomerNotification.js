import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import { useTheme } from '../ContextAPI/ThemeProvider';

const CustomerNotification = ({ navigation }) => {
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
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#eee',
    iconTint: '#1e90ff',
  };

  const [notifications, setNotifications] = useState([]);

  const fetchNotifications = async () => {
    try {
      const session = await getUserSession();
      if (!session?.phone) return;

      const snapshot = await firestore()
        .collection('UsersData')
        .doc(session.phone)
        .collection('Notifications')
        .orderBy('createdAt', 'desc')
        .get();

      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  const handleNotificationPress = async (item) => {
    if (item.type === 'message') {
      const session = await getUserSession();
      if (!session?.phone) return;

      await firestore()
        .collection('UsersData')
        .doc(session.phone)
        .collection('Notifications')
        .doc(item.id)
        .update({ read: true });

      setNotifications(prev =>
        prev.map(n => n.id === item.id ? { ...n, read: true } : n)
      );

      // navigation.navigate('ChatMenu', {
      //   receiverPhone: item.senderPhone,
      //   receiverName: item.senderName,
      // });
    }
    // Orders: display only, no click action
  };

  const renderItem = ({ item }) => {
    const isUnread = !item.read;
    return (
      <TouchableOpacity
        style={[
          styles.notificationCard,
          { backgroundColor: isUnread ? colors.highlightCard : colors.card },
        ]}
        activeOpacity={0.8}
        onPress={() => handleNotificationPress(item)}
      >
        <View style={styles.textContainer}>
          <Text style={[styles.title, { color: colors.text }]}>
            {item.type === 'message' ? `💬 Message from ${item.senderName || 'Tailor'}` : '🧵 Order Update'}
          </Text>
          <Text style={[styles.description, { color: colors.subText }]}>{item.body}</Text>
          <Text style={[styles.time, { color: colors.subText }]}>{formatDateTime(item.createdAt)}</Text>
        </View>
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
    </View>
  );
};

export default CustomerNotification;

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  emptyText: { textAlign: 'center', marginTop: 40, fontSize: 15 },
  notificationCard: {
    padding: 10,
    borderRadius: 12,
    marginVertical: 6,
  },
  textContainer: { flex: 1 },
  title: { fontWeight: 'bold', fontSize: 14 },
  description: { fontSize: 13, marginTop: 2 },
  time: { fontSize: 11, marginTop: 2 },
});