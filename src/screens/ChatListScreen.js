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
  Modal
} from 'react-native';
import { db } from '../Firebase/FirebaseConfig';
import { collection, onSnapshot } from 'firebase/firestore';
import { useTheme } from '../ContextAPI/ThemeProvider';
import { useNavigation } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';

const icons = {
  search: require('../Resource/search.png'),
  close: require('../Resource/Close.png'),
};

export default function ChatListScreen() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const navigation = useNavigation();

  const colors = {
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    primary: '#007AFF',
    fab: '#007AFF',
    fabIcon: '#FFFFFF',
  };

  const [customers, setCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalVisible, setModalVisible] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');

  useEffect(() => {
    let unsubscribeCustomers = null;

    const initListeners = async () => {
      try {
        const userSession = await getUserSession();
        if (!userSession) {
          setIsLoading(false);
          return;
        }
        setSession(userSession);

        // ✅ Correct Firestore path
        const customersRef = collection(
          db,
          'UsersData',
          userSession.phone,
          'Customers'
        );

        unsubscribeCustomers = onSnapshot(
          customersRef,
          (snapshot) => {
            const list = snapshot.docs.map((doc) => ({
              id: doc.id,
              ...doc.data(),
            }));

            setCustomers(list);
            setFilteredCustomers(list);
            setIsLoading(false);
          },
          (error) => {
            console.log('Error listening to customers:', error);
            setIsLoading(false);
          }
        );
      } catch (error) {
        console.error('Error initializing:', error);
        setIsLoading(false);
      }
    };

    initListeners();

    return () => {
      if (unsubscribeCustomers) unsubscribeCustomers();
    };
  }, []);

  // Main Screen Search Filter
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

  // Modal Search Filter Logic
  const getModalCustomers = () => {
    if (!modalSearchQuery.trim()) return customers;
    const queryLower = modalSearchQuery.toLowerCase();
    return customers.filter(
      c =>
        (c.name && c.name.toLowerCase().includes(queryLower)) ||
        (c.id && c.id.toLowerCase().includes(queryLower))
    );
  };

  const openChat = (customer) => {
    if (!session?.phone) return;

    // Close modal if open
    setModalVisible(false);

    const otherId = customer.phone || customer.id;
    const chatId = [session.phone, otherId].sort().join('_');

    navigation.navigate('ChatScreen', {
      chatId,
      receiverPhone: otherId,
      receiverName: customer.name || 'User',
      receiverImage: customer.image || customer.avatar,
      senderPhone: session.phone,
      senderName: session.name,
      senderImage: session.avatar || session.image,
    });
  };

  const renderCustomerItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => openChat(item)}
      activeOpacity={0.7}
    >
      <View style={styles.cardContent}>
        <Image
          source={item.image ? { uri: item.image } : require('../Resource/profile_fill.png')}
          style={[styles.avatar, { borderColor: colors.border }]}
        />
        <View style={styles.cardInfo}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Customers</Text>
      </View>

      <View style={styles.searchHeaderContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.headerSearchInput, { color: colors.text }]}
            placeholder="Search customers..."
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
          data={filteredCustomers}
          keyExtractor={item => item.id}
          renderItem={renderCustomerItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
          ListEmptyComponent={
            <View style={styles.centerEmpty}>
              <Text style={{ color: colors.subText }}>No customers found.</Text>
            </View>
          }
        />
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.fab }]}
        onPress={() => {
          setModalSearchQuery('');
          setModalVisible(true);
        }}
        activeOpacity={0.8}
      >
        <Text style={[styles.fabIconText, { color: colors.fabIcon }]}>+</Text>
      </TouchableOpacity>

      {/* New Chat Modal */}
      <Modal
        visible={isModalVisible}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>New Chat</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeButton}>
              <Image source={icons.close} style={[styles.closeIcon, { tintColor: colors.text }]} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchHeaderContainer}>
            <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
              <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
              <TextInput
                style={[styles.headerSearchInput, { color: colors.text }]}
                placeholder="Search to start chat..."
                placeholderTextColor={colors.placeholder}
                value={modalSearchQuery}
                onChangeText={setModalSearchQuery}
                autoFocus={true}
              />
              {modalSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setModalSearchQuery('')}>
                  <Image source={icons.close} style={[styles.clearIcon, { tintColor: colors.subText }]} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <FlatList
            data={getModalCustomers()}
            keyExtractor={item => item.id}
            renderItem={renderCustomerItem}
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            ListEmptyComponent={
              <View style={styles.centerEmpty}>
                <Text style={{ color: colors.subText }}>No user found.</Text>
              </View>
            }
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 28, fontWeight: '700' },
  centerEmpty: { alignItems: 'center', marginTop: 50 },
  searchHeaderContainer: { paddingHorizontal: 16, paddingBottom: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 10, paddingHorizontal: 12, borderWidth: 1 },
  searchIcon: { width: 18, height: 18, marginRight: 8 },
  headerSearchInput: { flex: 1, fontSize: 16, height: '100%', padding: 0 },
  clearIcon: { width: 16, height: 16, opacity: 0.6 },
  card: { borderRadius: 16, marginBottom: 12, padding: 12, borderWidth: 1, shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  cardContent: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12, borderWidth: 1 },
  cardInfo: { flex: 1, justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  // FAB Styles
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  fabIconText: {
    fontSize: 32,
    fontWeight: '400',
    marginTop: -2,
  },
  // Modal Styles
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  closeButton: {
    padding: 4,
  },
  closeIcon: {
    width: 24,
    height: 24,
  },
});