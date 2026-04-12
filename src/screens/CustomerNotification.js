import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { getNotifications, markNotificationRead } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';
import { useTheme } from '../ContextAPI/ThemeProvider';

const CustomerNotification = ({ navigation }) => {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  const [notifications, setNotifications] = useState([]);

  const fetchNotifications = async () => {
    try {
      const session = await getUserSession();
      if (!session?.phone) return;

      const { data } = await getNotifications(session.phone, true);
      setNotifications(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  const handleNotificationPress = async (item) => {
    if (item.type === 'message' || item.type === 'order_update') {
      await markNotificationRead(item.id);

      setNotifications(prev =>
        prev.map(n => n.id === item.id ? { ...n, read: 1 } : n)
      );

      // If it's a message, potentially navigate to chat
    }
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
            {item.type === 'message' 
              ? `${t('💬 Message from')} ${item.senderName || t('Tailor')}` 
              : item.title || t('🧵 Order Update')}
          </Text>
          <Text style={[styles.description, { color: colors.subText }]}>{item.body}</Text>
          <Text style={[styles.time, { color: colors.subText }]}>{formatDateTime(item.created_at || item.createdAt)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {notifications.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.subText }]}>{t('No notifications yet')} 📭</Text>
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
    padding: 16,
    borderRadius: 12,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  textContainer: { flex: 1 },
  title: { fontWeight: 'bold', fontSize: 15 },
  description: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  time: { fontSize: 11, marginTop: 8, opacity: 0.7 },
});