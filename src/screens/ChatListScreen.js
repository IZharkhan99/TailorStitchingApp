import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  SafeAreaView,
  StatusBar,
  Modal,
  Platform,
  KeyboardAvoidingView
} from 'react-native';
import { getChats, getCustomers } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { useTheme } from '../ContextAPI/ThemeProvider';
import { useNavigation } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';

const icons = {
  search: require('../Resource/search.png'),
  close: require('../Resource/Close.png'),
  // Using profile_fill as fallback
  defaultAvatar: require('../Resource/profile_fill.png'),
};

export default function ChatListScreen() {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();
  const navigation = useNavigation();

  // Unified Color Palette removed as it is now in useTheme() hook

  const [chats, setChats] = useState([]);
  const [customersMap, setCustomersMap] = useState({});
  const [allCustomers, setAllCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalVisible, setModalVisible] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');

  useEffect(() => {
    const initData = async (forceRefresh = false) => {
      try {
        const userSession = await getUserSession();
        if (!userSession) {
          setIsLoading(false);
          return;
        }
        setSession(userSession);

        // Fetch Chats
        const { data: chatList } = await getChats(userSession.phone, forceRefresh);
        setChats(chatList || []);

        // Fetch Customers (for starting new chats)
        const { data: customerList } = await getCustomers(userSession.phone);
        setAllCustomers(customerList || []);
        
        const map = {};
        customerList.forEach(c => map[c.customer_phone] = c);
        setCustomersMap(map);

      } catch (error) {
        console.error('Error initializing chat list:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initData();
  }, []);

  const openChat = (customerPhone, customerDataFromChat = {}) => {
    if (!session?.phone) return;
    setModalVisible(false);

    const personalizedInfo = customersMap[customerPhone] || {};
    const chatId = [session.phone, customerPhone].sort().join('_');

    navigation.navigate('ChatScreen', {
      chatId,
      receiverPhone: customerPhone,
      receiverName: personalizedInfo.name || customerDataFromChat.name || 'User',
      receiverImage: personalizedInfo.image || customerDataFromChat.avatar,
      senderPhone: session.phone,
      senderName: session.name,
      senderImage: session.avatar || session.image,
    });
  };

  const formatSmartTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const oneDay = 24 * 60 * 60 * 1000;

    if (diff < oneDay && now.getDate() === date.getDate()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (diff < 2 * oneDay && now.getDate() !== date.getDate()) {
      return t('Yesterday');
    }
    return date.toLocaleDateString();
  };

  // Filter main chat list based on search query
  const getFilteredChats = () => {
    if (!searchQuery.trim()) return chats;
    const lowerQuery = searchQuery.toLowerCase();

    return chats.filter(item => {
      const otherPhone = item.users.find(p => p !== session?.phone);
      const personalizedInfo = customersMap[otherPhone] || {};
      const displayName = personalizedInfo.name || item.userDetails?.[otherPhone]?.name || otherPhone;
      return displayName.toLowerCase().includes(lowerQuery);
    });
  };

  const renderChatItem = ({ item }) => {
    const otherPhone = item.users.find(p => p !== session?.phone);
    const personalizedInfo = customersMap[otherPhone] || {};

    const displayName = personalizedInfo.name || item.userDetails?.[otherPhone]?.name || otherPhone;
    const displayImage = personalizedInfo.image || item.userDetails?.[otherPhone]?.avatar;

    return (
      <TouchableOpacity
        style={[styles.chatCard, { backgroundColor: colors.card }]}
        onPress={() => openChat(otherPhone, item.userDetails?.[otherPhone])}
        activeOpacity={0.7}
      >
        <Image
          source={displayImage ? { uri: displayImage } : icons.defaultAvatar}
          style={[styles.avatar, { borderColor: colors.border }]}
        />
        <View style={styles.chatInfo}>
          <View style={styles.chatHeaderRow}>
            <Text style={[styles.chatTitle, { color: colors.text }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[styles.timeText, { color: colors.subText }]}>
              {formatSmartTime(item.lastTimestamp)}
            </Text>
          </View>
          <Text style={[styles.lastMessage, { color: colors.subText }]} numberOfLines={1}>
            {item.last_message || t("No messages yet")}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const getFilteredModalCustomers = () => {
    if (!modalSearchQuery.trim()) return allCustomers;
    return allCustomers.filter(c =>
      c.name?.toLowerCase().includes(modalSearchQuery.toLowerCase()) ||
      c.id?.includes(modalSearchQuery)
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Main Header */}
      <View style={styles.headerContainer}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Messages')}</Text>
      </View>

      {/* Main Search Bar */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder={t("Search conversations...")}
            placeholderTextColor={colors.placeholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Image source={icons.close} style={[styles.clearIcon, { tintColor: colors.subText }]} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={getFilteredChats()}
          keyExtractor={item => item.id}
          renderItem={renderChatItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
          ListEmptyComponent={
            <View style={styles.centerEmpty}>
              <Image
                source={icons.search}
                style={{ width: 50, height: 50, tintColor: colors.border, marginBottom: 10, opacity: 0.5 }}
              />
              <Text style={{ color: colors.subText, fontSize: 16 }}>
                {searchQuery ? t('No conversations found') : t('No recent conversations')}
              </Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.fab, shadowColor: colors.fab }]}
        onPress={() => {
          setModalSearchQuery('');
          setModalVisible(true);
        }}
      >
        <Text style={[styles.fabIconText, { color: colors.fabIcon }]}>+</Text>
      </TouchableOpacity>

      {/* New Chat Modal (Refactored to match ReportProblem.js style) */}
      <Modal
        visible={isModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            onPress={() => setModalVisible(false)}
            activeOpacity={1}
          />

          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />

            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('New Chat')}</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={styles.closeButton}
              >
                <Image source={icons.close} style={[styles.closeIcon, { tintColor: colors.subText }]} />
              </TouchableOpacity>
            </View>

            <View style={[styles.searchBox, { backgroundColor: colors.inputBg, marginBottom: 16 }]}>
              <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder={t("Search customers...")}
                placeholderTextColor={colors.placeholder}
                value={modalSearchQuery}
                onChangeText={setModalSearchQuery}
              />
            </View>

            <FlatList
              data={getFilteredModalCustomers()}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalItem, { borderBottomColor: colors.border }]}
                  onPress={() => openChat(item.id, item)}
                >
                  <Image
                    source={item.image ? { uri: item.image } : icons.defaultAvatar}
                    style={styles.avatarSmall}
                  />
                  <View style={styles.modalItemInfo}>
                    <Text style={[styles.modalItemName, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.modalItemPhone, { color: colors.subText }]}>{item.phone}</Text>
                  </View>
                </TouchableOpacity>
              )}
              contentContainerStyle={{ paddingBottom: 20 }}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.centerEmpty}>
                  <Text style={{ color: colors.subText }}>{t('No customers found.')}</Text>
                </View>
              }
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Header
  headerContainer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 5 },
  headerTitle: { fontSize: 32, fontWeight: '800', letterSpacing: 0.5 },

  // Search
  searchContainer: { paddingHorizontal: 20, paddingVertical: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchIcon: { width: 20, height: 20, marginRight: 10, opacity: 0.7 },
  searchInput: { flex: 1, fontSize: 16, height: '100%' },
  clearIcon: { width: 18, height: 18, opacity: 0.7 },

  // List
  listContent: { paddingBottom: 100 },
  separator: { height: 1, marginLeft: 84, opacity: 0.5 },
  centerEmpty: { alignItems: 'center', marginTop: 60, opacity: 0.8 },

  // Chat Card
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginRight: 16,
    borderWidth: 0.5,
  },
  chatInfo: { flex: 1, justifyContent: 'center' },
  chatHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  chatTitle: { fontSize: 17, fontWeight: '600', flex: 1, marginRight: 10 },
  timeText: { fontSize: 12, fontWeight: '500' },
  lastMessage: { fontSize: 14, lineHeight: 20 },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 30,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  fabIconText: { fontSize: 32, color: '#fff', fontWeight: '300', marginTop: -2 },

  // Modal Styles (Updated to match ReportProblem.js)
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalBackdrop: { flex: 1 },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    height: '85%', // Bottom sheet style
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  closeButton: { padding: 4 },
  closeIcon: { width: 20, height: 20 },

  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarSmall: { width: 44, height: 44, borderRadius: 22, marginRight: 12 },
  modalItemInfo: { flex: 1 },
  modalItemName: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  modalItemPhone: { fontSize: 14 },
});