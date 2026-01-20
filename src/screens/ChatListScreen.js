import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
  SafeAreaView,
  StatusBar,
  Dimensions,
  Alert
} from 'react-native';
import { db } from '../Firebase/FirebaseConfig';

import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDocs,
  updateDoc
} from 'firebase/firestore';

import { useTheme } from '../ContextAPI/ThemeProvider';
import { useNavigation } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';

const { width, height } = Dimensions.get('window');

const icons = {
  search: require('../Resource/search.png'),
  close: require('../Resource/Close.png'),
};

export default function ChatListScreen() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  // Unified Theme Palette matching Reference
  const colors = {
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    highlightCard: isDark ? '#252525' : '#E8F4FF',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    divider: isDark ? '#333333' : '#F0F0F0',
    primary: '#007AFF',
    danger: '#FF3B30',
    success: '#34C759',
    shadow: isDark ? '#000000' : '#8898AA',
    unread: '#FF3B30',
  };

  // State
  const [modalVisible, setModalVisible] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [mainSearch, setMainSearch] = useState('');
  const [chats, setChats] = useState([]);
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // --- Initialization & Listeners ---
  useEffect(() => {
    let unsubscribeChats = null;
    let unsubscribeCustomers = null;
    const messageListeners = {};

    // Track loaded chat IDs to ensure we only hide loader when data is ready
    const loadedChatIds = new Set();
    let initialLoadComplete = false;

    const initChatListeners = async () => {
      try {
        const userSession = await getUserSession();
        if (!userSession) {
          setIsLoading(false);
          return;
        }
        setSession(userSession);

        // --- REAL-TIME CUSTOMERS LISTENER ---
        // Ensures name and image are fetched from UsersData/{phone}/Customers
        const customersRef = collection(db, 'UsersData', userSession.phone, 'Customers');
        unsubscribeCustomers = onSnapshot(customersRef, (snapshot) => {
          const list = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
          setCustomers(list);
          // Note: filteredCustomers will be updated by the useEffect dependency on [customers]
        }, (error) => {
          console.log('Error listening to customers:', error);
        });

        const chatsRef = collection(db, 'Chats');
        // Listener 1: Get Chats where user is a participant
        const q = query(chatsRef, where('users', 'array-contains', userSession.phone));

        unsubscribeChats = onSnapshot(q, (snapshot) => {
          // If no chats, stop loading immediately and clear state
          if (snapshot.empty) {
            setIsLoading(false);
            initialLoadComplete = true;
            setChats([]);
            Object.keys(messageListeners).forEach(key => {
              if (messageListeners[key]) messageListeners[key]();
              delete messageListeners[key];
            });
            return;
          }

          // Capture IDs in this snapshot to check against loaded IDs
          const currentSnapshotIds = snapshot.docs.map(d => d.id);

          snapshot.docChanges().forEach((change) => {
            if (change.type === 'removed') {
              // Handle chat removal if necessary
              const chatId = change.doc.id;
              if (messageListeners[chatId]) {
                messageListeners[chatId]();
                delete messageListeners[chatId];
              }
              setChats(prev => prev.filter(c => c.id !== chatId));
            }
          });

          snapshot.docs.forEach((chatDoc) => {
            const chatData = { id: chatDoc.id, ...chatDoc.data() };

            // Prevent duplicate listeners
            if (messageListeners[chatData.id]) return;

            const messagesRef = collection(db, 'Chats', chatData.id, 'messages');

            // Listener 2: Nested listener for last message
            const unsubscribeMessages = onSnapshot(messagesRef, (msgSnapshot) => {
              const messages = msgSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

              // Sort in memory to find last message safely
              messages.sort((a, b) => (a.timestamp?.toDate() || 0) - (b.timestamp?.toDate() || 0));

              const lastMessageObj = messages[messages.length - 1] || {};
              const lastMessage = lastMessageObj.text || 'No messages yet';
              const lastTimestamp = lastMessageObj.timestamp || null;

              // Calculate unread count
              const unreadCount = messages.filter(
                m => !m.readBy?.includes(userSession.phone) && m.sender !== userSession.phone
              ).length;

              setChats(prev => {
                const existingIndex = prev.findIndex(c => c.id === chatData.id);
                const updatedChat = {
                  ...chatData,
                  lastMessage,
                  lastTimestamp,
                  unreadCount,
                  otherUserPhone: chatData.users.find(u => u !== userSession.phone)
                };

                if (existingIndex > -1) {
                  const newChats = [...prev];
                  newChats[existingIndex] = updatedChat;
                  return newChats;
                }
                return [...prev, updatedChat];
              });

              // Check if we can stop loading (only for initial load)
              if (!initialLoadComplete) {
                loadedChatIds.add(chatData.id);
                const allLoaded = currentSnapshotIds.every(id => loadedChatIds.has(id));
                if (allLoaded) {
                  setIsLoading(false);
                  initialLoadComplete = true;
                }
              }
            });

            messageListeners[chatData.id] = unsubscribeMessages;
          });
        }, (error) => {
          console.log('Error listening to chats:', error);
          setIsLoading(false);
        });
      } catch (error) {
        console.error("Error initializing chats:", error);
        setIsLoading(false);
      }
    };

    initChatListeners();

    // Cleanup
    return () => {
      if (unsubscribeChats) unsubscribeChats();
      if (unsubscribeCustomers) unsubscribeCustomers();
      Object.values(messageListeners).forEach(unsub => unsub());
    };
  }, []);

  // --- Actions ---
  const openNewChatModal = () => {
    setModalVisible(true);
  };

  const openChat = async (customerOrChatUser) => {
    if (!session?.phone) return;

    // Determine IDs safely
    const otherId = customerOrChatUser.id || customerOrChatUser.phone;
    const chatId = [session.phone, otherId].sort().join('_');

    try {
      // Mark messages as read
      const messagesRef = collection(db, 'Chats', chatId, 'messages');
      const snapshot = await getDocs(messagesRef); // We need fresh status for updates

      const updatePromises = snapshot.docs.map(async (msgDoc) => {
        const msgData = msgDoc.data();
        if (!msgData.readBy?.includes(session.phone)) {
          const msgRef = doc(db, 'Chats', chatId, 'messages', msgDoc.id);
          return updateDoc(msgRef, {
            readBy: [...(msgData.readBy || []), session.phone]
          });
        }
      });

      await Promise.all(updatePromises);

      navigation.navigate('ChatScreen', {
        chatId,
        receiverPhone: otherId,
        receiverName: customerOrChatUser.name || 'User',
        receiverImage: customerOrChatUser.image || customerOrChatUser.avatar,
        senderPhone: session.phone,
        senderName: session.name,
        senderImage: session.avatar || session.image,
      });

      setModalVisible(false);
    } catch (error) {
      console.error('Error opening chat:', error);
      Alert.alert('Error', 'Could not open chat.');
    }
  };

  // --- Filtering ---
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredCustomers(customers);
    } else {
      const queryLower = searchQuery.toLowerCase();
      setFilteredCustomers(
        customers.filter(
          c =>
            (c.name && c.name.toLowerCase().includes(queryLower)) ||
            (c.id && c.id.toLowerCase().includes(queryLower))
        )
      );
    }
  }, [searchQuery, customers]);

  const getDisplayChats = () => {
    let list = chats;
    if (mainSearch.trim()) {
      const lower = mainSearch.toLowerCase();
      list = list.filter(chat => {
        if (!session) return false;
        const otherPhone = chat.users.find(u => u !== session.phone);
        // Try to find rich data in local customer list if available, else fallback to chat data
        const matchedCustomer = customers.find(c => c.phone === otherPhone || c.id === otherPhone);
        const otherUser = matchedCustomer || chat.userDetails?.[otherPhone] || { name: otherPhone };

        const name = (otherUser.name || '').toLowerCase();
        const phone = (otherPhone || '').toLowerCase();
        return name.includes(lower) || phone.includes(lower);
      });
    }
    return list.sort((a, b) => (b.lastTimestamp?.toDate() || 0) - (a.lastTimestamp?.toDate() || 0));
  };

  const displayChats = getDisplayChats();

  // --- Render Items ---
  const renderCustomerItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.customerItem, { borderColor: colors.divider }]}
      onPress={() => openChat(item)}
      activeOpacity={0.7}
    >
      <Image
        source={item.image ? { uri: item.image } : require('../Resource/profile.png')}
        style={[styles.avatar, { borderColor: colors.border }]}
      />
      <View style={styles.textContainer}>
        <Text style={[styles.titleText, { color: colors.text }]}>{item.name || 'Unknown'}</Text>
        <Text style={[styles.subText, { color: colors.subText }]}>{item.id}</Text>
      </View>
    </TouchableOpacity>
  );

  const renderChatItem = ({ item: chat }) => {
    if (!session) return null;

    const otherPhone = chat.users.find(u => u !== session.phone);
    // Try to find rich data in local customer list if available, else fallback to chat data
    const matchedCustomer = customers.find(c => c.phone === otherPhone || c.id === otherPhone);
    const otherUser = matchedCustomer || chat.userDetails?.[otherPhone] || { name: otherPhone, avatar: null };

    const unread = chat.unreadCount || 0;
    const timeString = chat.lastTimestamp?.toDate
      ? new Date(chat.lastTimestamp.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: colors.card, borderColor: unread > 0 ? colors.primary : colors.border, borderWidth: unread > 0 ? 1 : 0 }]}
        onPress={() => openChat({ id: otherPhone, ...otherUser })}
        activeOpacity={0.9}
      >
        <View style={styles.cardContent}>
          <Image
            source={otherUser.avatar || otherUser.image ? { uri: otherUser.avatar || otherUser.image } : require('../Resource/profile.png')}
            style={[styles.avatar, { backgroundColor: '#ddd' }]}
          />
          <View style={styles.cardInfo}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>{otherUser.name || 'User'}</Text>
              <Text style={[styles.timeText, { color: colors.subText }]}>{timeString}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text numberOfLines={1} style={[styles.cardSub, { color: unread > 0 ? colors.text : colors.subText, fontWeight: unread > 0 ? '700' : '400', flex: 1 }]}>
                {chat.lastMessage}
              </Text>
              {unread > 0 && (
                <View style={[styles.unreadBadge, { backgroundColor: colors.unread }]}>
                  <Text style={styles.unreadText}>{unread}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };


  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Messages</Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchHeaderContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.headerSearchInput, { color: colors.text }]}
            placeholder="Search chats..."
            placeholderTextColor={colors.placeholder}
            value={mainSearch}
            onChangeText={setMainSearch}
          />
          {mainSearch.length > 0 && (
            <TouchableOpacity onPress={() => setMainSearch('')}>
              <Image source={icons.close} style={[styles.clearIcon, { tintColor: colors.subText }]} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {
        isLoading ? (
          <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) :
          <FlatList
            data={displayChats}
            keyExtractor={item => item.id}
            renderItem={renderChatItem}
            contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
            ListEmptyComponent={
              <View style={styles.centerEmpty}>
                <Text style={{ color: colors.subText }}>No conversations yet.</Text>
              </View>
            }
          />
      }


      {/* FAB for New Chat */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
        onPress={openNewChatModal}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* New Chat Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>New Chat</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                <Text style={[styles.closeX, { color: colors.subText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={[styles.searchContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
              <Text style={{ fontSize: 16, marginRight: 8 }}>🔍</Text>
              <TextInput
                placeholder="Search customers..."
                value={searchQuery}
                placeholderTextColor={colors.placeholder}
                onChangeText={setSearchQuery}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>

            {/* Customer List */}
            <FlatList
              data={filteredCustomers}
              keyExtractor={item => item.id}
              renderItem={renderCustomerItem}
              contentContainerStyle={{ paddingVertical: 10 }}
              ListEmptyComponent={
                <View style={styles.centerEmpty}>
                  <Text style={{ color: colors.subText }}>No customers found.</Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 28, fontWeight: '700' },
  centerEmpty: { alignItems: 'center', marginTop: 50 },

  // Search Header Styles
  searchHeaderContainer: { paddingHorizontal: 16, paddingBottom: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 10, paddingHorizontal: 12, borderWidth: 1 },
  searchIcon: { width: 18, height: 18, marginRight: 8 },
  headerSearchInput: { flex: 1, fontSize: 16, height: '100%', padding: 0 },
  clearIcon: { width: 16, height: 16, opacity: 0.6 },

  // Card Styles (Matching Reference)
  card: { borderRadius: 16, marginBottom: 12, padding: 12, shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  cardContent: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 54, height: 54, borderRadius: 27, marginRight: 12, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' },
  cardInfo: { flex: 1, justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardSub: { fontSize: 14 },
  timeText: { fontSize: 12 },

  // Badges
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // FAB
  fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 4 } },
  fabText: { fontSize: 32, color: '#fff', fontWeight: '400', marginTop: -4 },

  // Modal Styles (Matching Reference)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: width * 0.9, maxHeight: height * 0.8, borderRadius: 20, padding: 20, elevation: 10 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 4 },
  closeX: { fontSize: 22, fontWeight: '600' },

  // Search inside Modal
  searchContainer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 46, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 8 },

  // Customer List Item inside Modal
  customerItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 0.5 },
  textContainer: { flex: 1 },
  titleText: { fontSize: 16, fontWeight: '600' },
  subText: { fontSize: 13, marginTop: 2 }
});