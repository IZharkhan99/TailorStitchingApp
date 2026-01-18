import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  Modal,
  Image,
  StyleSheet,
  SafeAreaView,
  Dimensions,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  doc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocs,
  query,
  orderBy
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

// Optimized: Distinct assets for clarity (Assumed file existence based on instruction)
const icons = {
  search: require('./../Resource/search.png'), 
  close: require('./../Resource/Close.png'),
  profile: require('./../Resource/profile.png'), 
  add: require('./../Resource/add.png'), 
};

const Customer = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // --- THEME & COLORS ---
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
    overlay: 'rgba(0,0,0,0.6)',
  };

  // --- STATE ---
  const [allCustomers, setAllCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  
  // Modal States
  const [selectedCustomer, setSelectedCustomer] = useState(null); 
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // --- REAL-TIME DATA SYNC (Replaces useFocusEffect & manual fetch) ---
  useEffect(() => {
    let unsubscribe;

    const setupListener = async () => {
      try {
        const session = await getUserSession();
        const uniquePhone = session?.phone;
        if (!uniquePhone) {
          setLoading(false);
          return;
        }

        const app = getApp();
        const db = getFirestore(app);
        // N+1 Optimization: Only fetch the customer list, not sub-collections
        const customersRef = collection(db, 'UsersData', uniquePhone, 'Customers');
        // Optional: Order by name or date if field exists
        const q = query(customersRef, orderBy('name', 'asc')); 

        unsubscribe = onSnapshot(q, (snapshot) => {
          const customerList = snapshot.docs.map(docSnapshot => ({
            id: docSnapshot.id,
            ...docSnapshot.data(),
            // Designs are NOT fetched here to prevent N+1 performance issues
            designs: [], 
          }));
          
          setAllCustomers(customerList);
          // Allow filter logic to run via the search effect
          if (!search.trim()) {
            setFilteredCustomers(customerList);
          }
          setLoading(false);
        }, (error) => {
          console.error('Snapshot Listener Error:', error);
          setLoading(false);
        });

      } catch (error) {
        console.error('Error setting up listener:', error);
        setLoading(false);
      }
    };

    setupListener();

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  // --- SEARCH FILTER ---
  useEffect(() => {
    if (search.trim()) {
      const filtered = allCustomers.filter(
        cust =>
          cust.name?.toLowerCase().includes(search.toLowerCase()) ||
          cust.phone?.toString().includes(search),
      );
      setFilteredCustomers(filtered);
    } else {
      setFilteredCustomers(allCustomers);
    }
  }, [search, allCustomers]);

  // --- ON-DEMAND DATA FETCHING ---
  // Fetch designs only when specific customer modal is opened
  const handleOpenCustomerDetails = async (customer) => {
    setSelectedCustomer(customer);
    setLoadingDetails(true);

    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);

      const designsRef = collection(db, 'UsersData', uniquePhone, 'Customers', customer.id, 'Designs');
      const designSnap = await getDocs(designsRef);

      const designs = designSnap.docs.map(d => ({
        designType: d.id,
        ...d.data(),
      }));

      // Update the selected customer with fetched designs
      setSelectedCustomer(prev => ({
        ...prev,
        designs: designs
      }));

    } catch (error) {
      console.error("Error fetching customer designs:", error);
    } finally {
      setLoadingDetails(false);
    }
  };

  // --- ATOMIC BATCH DELETE ---
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      const customerId = deleteTarget.id;
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);
      const batch = writeBatch(db); // Create atomic batch

      const customerDocRef = doc(db, 'UsersData', uniquePhone, 'Customers', customerId);

      // 1. Get Sub-collections to delete
      const subCollections = ['Designs'];
      for (const subColName of subCollections) {
        const subColRef = collection(db, 'UsersData', uniquePhone, 'Customers', customerId, subColName);
        const subDocsSnap = await getDocs(subColRef);
        
        // Add each sub-doc delete to batch
        subDocsSnap.docs.forEach((d) => {
          batch.delete(d.ref);
        });
      }

      // 2. Add parent document delete to batch
      batch.delete(customerDocRef);

      // 3. Commit all changes atomically
      await batch.commit();

      setDeleteTarget(null);
      // No need to call fetchCustomers(), onSnapshot handles UI update
    } catch (error) {
      console.error('Error deleting customer:', error);
      alert('Failed to delete customer. Please try again.');
    }
  };

  // --- OPTIMIZED RENDER ITEM ---
  const renderItem = useCallback(({ item }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => handleOpenCustomerDetails(item)}
      onLongPress={() => setDeleteTarget(item)}
      style={[
        styles.card, 
        { 
          backgroundColor: colors.card, 
          shadowColor: colors.shadow,
          borderColor: colors.border,
          borderWidth: isDark ? 1 : 0
        }
      ]}>
      <Image
        source={item.image ? { uri: item.image } : icons.profile}
        style={[styles.avatar, { borderColor: colors.border, backgroundColor: colors.inputBg }]}
      />
      <View style={styles.cardInfo}>
        <Text style={[styles.nameText, { color: colors.text }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.phoneText, { color: colors.subText }]}>{item.phone}</Text>
        {item.address ? (
            <Text style={[styles.addressText, { color: colors.subText }]} numberOfLines={1}>
            {item.address}
            </Text>
        ) : null}
      </View>
      <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
    </TouchableOpacity>
  ), [colors, isDark]); // Dependencies for useCallback

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      
      {/* Search Header */}
      <View style={[styles.headerContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Image source={icons.search} style={[styles.searchIcon, { tintColor: colors.subText }]} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search customers..."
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

      {/* List */}
      {loading ? (
        <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
            data={filteredCustomers}
            renderItem={renderItem}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            ListEmptyComponent={
            <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: colors.subText }]}>No customers found</Text>
            </View>
            }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        onPress={() => navigation.navigate('AddCustomer')}
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}>
        <Image source={icons.add} style={{ width: 24, height: 24, tintColor: '#FFF' }} />
      </TouchableOpacity>

      {/* --- CUSTOM DETAILS MODAL --- */}
      <Modal
        visible={!!selectedCustomer}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedCustomer(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalContainer, { backgroundColor: colors.modalBg }]}>
            
            {/* Header */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Customer Profile</Text>
              <TouchableOpacity onPress={() => setSelectedCustomer(null)} style={styles.closeBtn}>
                <Image source={icons.close} style={[styles.closeBtnIcon, { tintColor: colors.subText }]} />
              </TouchableOpacity>
            </View>

            {/* Content */}
            {selectedCustomer && (
              <View style={styles.modalBody}>
                <Image
                    source={selectedCustomer.image ? {uri: selectedCustomer.image} : icons.profile}
                    style={[styles.modalAvatar, { borderColor: colors.border }]}
                />
                <Text style={[styles.modalName, { color: colors.text }]}>{selectedCustomer.name}</Text>
                <Text style={[styles.modalPhone, { color: colors.primary }]}>{selectedCustomer.phone}</Text>
                
                <View style={[styles.infoBox, { backgroundColor: colors.inputBg }]}>
                    <Text style={[styles.infoLabel, { color: colors.subText }]}>Address</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]}>
                        {selectedCustomer.address || 'N/A'}
                    </Text>
                </View>

                {loadingDetails && (
                   <View style={{ marginBottom: 15 }}>
                     <ActivityIndicator size="small" color={colors.primary} />
                     <Text style={{ color: colors.subText, fontSize: 10, textAlign: 'center' }}>Syncing history...</Text>
                   </View>
                )}

                {/* Action Buttons */}
                <View style={styles.actionRow}>
                    <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: colors.success }]}
                        onPress={() => {
                            const cust = selectedCustomer;
                            setSelectedCustomer(null);
                            navigation.navigate('Main', {
                                screen: 'Add',
                                params: { customer: cust },
                            });
                        }}>
                        <Text style={styles.actionButtonText}>Place Order</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: colors.primary }]}
                        onPress={() => {
                            const cust = selectedCustomer;
                            setSelectedCustomer(null);
                            navigation.navigate('AddCustomer', { customer: cust });
                        }}>
                        <Text style={styles.actionButtonText}>Edit Profile</Text>
                    </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* --- CUSTOM DELETE MODAL --- */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.alertContainer, { backgroundColor: colors.modalBg }]}>
            <Text style={[styles.alertTitle, { color: colors.text }]}>Delete Customer</Text>
            <Text style={[styles.alertMessage, { color: colors.subText }]}>
              Are you sure you want to delete {deleteTarget?.name}? This action cannot be undone.
            </Text>
            
            <View style={styles.alertBtnRow}>
                <TouchableOpacity 
                    style={[styles.alertBtn, { backgroundColor: colors.inputBg }]} 
                    onPress={() => setDeleteTarget(null)}>
                    <Text style={[styles.alertBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                    style={[styles.alertBtn, { backgroundColor: colors.danger }]} 
                    onPress={confirmDelete}>
                    <Text style={[styles.alertBtnText, { color: '#FFF' }]}>Delete</Text>
                </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Header & Search
  headerContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  searchIcon: {
    width: 18,
    height: 18,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: '100%',
    padding: 0,
  },
  clearIcon: {
    width: 16,
    height: 16,
    opacity: 0.6,
  },

  // List Item
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
    elevation: 2, 
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
  },
  cardInfo: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  nameText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  phoneText: {
    fontSize: 14,
  },
  addressText: {
    fontSize: 12,
    marginTop: 2,
  },
  chevron: {
    fontSize: 20,
    marginLeft: 8,
    opacity: 0.5,
  },

  // Empty State
  emptyContainer: {
    alignItems: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
  },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 30,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    zIndex: 10,
  },

  // Common Modal Styles
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  
  // Details Modal
  modalContainer: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnIcon: {
    width: 14,
    height: 14,
  },
  modalBody: {
    alignItems: 'center',
    padding: 20,
  },
  modalAvatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    marginBottom: 12,
  },
  modalName: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  modalPhone: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 20,
  },
  infoBox: {
    width: '100%',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
  },
  infoLabel: {
    fontSize: 12,
    marginBottom: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },

  // Alert Modal (Delete Confirmation)
  alertContainer: {
    width: '85%',
    padding: 24,
    borderRadius: 16,
    elevation: 20,
  },
  alertTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 10,
  },
  alertMessage: {
    fontSize: 15,
    marginBottom: 24,
    lineHeight: 22,
  },
  alertBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  alertBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  alertBtnText: {
    fontWeight: '600',
    fontSize: 15,
  },
});

export default Customer;