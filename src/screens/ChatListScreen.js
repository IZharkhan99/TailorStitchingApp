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
import { db } from '../Firebase/FirebaseConfig';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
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
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  const colors = {
    background: isDark ? '#121212' : '#F8F9FA',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A0A0A0' : '#6E7A8A',
    inputBg: isDark ? '#2C2C2C' : '#F0F2F5',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    primary: '#007AFF',
    fab: '#007AFF',
    fabIcon: '#FFFFFF',
    shadow: isDark ? '#000000' : '#000000',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
  };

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
    let unsubscribeChats = null;
    let unsubscribeCustomers = null;

    // Track initialization of both listeners to prevent UI flickering
    let customersLoaded = false;
    let chatsLoaded = false;

    const checkLoadingStatus = () => {
      if (customersLoaded && chatsLoaded) {
        setIsLoading(false);
      }
    };

    const initListeners = async () => {
      try {
        const userSession = await getUserSession();
        if (!userSession) {
          setIsLoading(false);
          return;
        }
        setSession(userSession);

        // 1. Listen to Customers
        const customersRef = collection(db, 'UsersData', userSession.phone, 'Customers');
        unsubscribeCustomers = onSnapshot(customersRef, (snapshot) => {
          const map = {};
          const list = [];
          snapshot.docs.forEach((doc) => {
            const data = doc.data();
            map[doc.id] = data;
            list.push({ id: doc.id, ...data });
          });
          setCustomersMap(map);
          setAllCustomers(list);

          if (!customersLoaded) {
            customersLoaded = true;
            checkLoadingStatus();
          }
        }, (error) => {
          console.error('Error listening to customers:', error);
          // Ensure we don't hang on loading if this fails
          if (!customersLoaded) {
            customersLoaded = true;
            checkLoadingStatus();
          }
        });

        // 2. Listen to Chats
        const chatsRef = collection(db, 'Chats');
        const q = query(
          chatsRef,
          where('users', 'array-contains', userSession.phone)
        );

        unsubscribeChats = onSnapshot(q, (snapshot) => {
          const chatList = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          }));

          // Sort by timestamp descending
          chatList.sort((a, b) => {
            const timeA = a.lastTimestamp?.seconds || 0;
            const timeB = b.lastTimestamp?.seconds || 0;
            return timeB - timeA;
          });

          setChats(chatList);

          if (!chatsLoaded) {
            chatsLoaded = true;
            checkLoadingStatus();
          }
        }, (error) => {
          console.error('Error listening to chats:', error);
          if (!chatsLoaded) {
            chatsLoaded = true;
            checkLoadingStatus();
          }
        });

      } catch (error) {
        console.error('Error initializing listeners:', error);
        setIsLoading(false);
      }
    };

    initListeners();

    return () => {
      if (unsubscribeChats) unsubscribeChats();
      if (unsubscribeCustomers) unsubscribeCustomers();
    };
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
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const oneDay = 24 * 60 * 60 * 1000;

    // If today
    if (diff < oneDay && now.getDate() === date.getDate()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    // If yesterday
    if (diff < 2 * oneDay && now.getDate() !== date.getDate()) {
      return 'Yesterday';
    }
    // Older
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
            {item.lastMessage || "No messages yet"}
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
        <Text style={[styles.headerTitle, { color: colors.text }]}>Messages</Text>
      </View>

      {/* Main Search Bar */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search conversations..."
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
                {searchQuery ? 'No conversations found' : 'No recent conversations'}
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
              <Text style={[styles.modalTitle, { color: colors.text }]}>New Chat</Text>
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
                placeholder="Search customers..."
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
                  <Text style={{ color: colors.subText }}>No customers found.</Text>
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