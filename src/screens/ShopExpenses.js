import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Modal,
  ScrollView,
  Animated,
  Dimensions,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  getDocsFromCache,
  getDocsFromServer,
} from '@react-native-firebase/firestore';
import formatDateTime from '../Components/formateDateTime';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

// --- Utility: Logger ---
const Logger = {
  log: (msg, data = '') => {
    if (__DEV__) console.log(`[ShopExpenses] ${msg}`, data);
  },
  error: (msg, err) => {
    if (__DEV__) console.error(`[ShopExpenses Error] ${msg}`, err);
  },
};

// --- Service: Firebase Operations ---
const ExpenseService = {
  getDb: () => getFirestore(getApp()),

  getCollectionRef: (phone) => {
    const db = getFirestore(getApp());
    return collection(db, 'UsersData', phone, 'ShopExpenses');
  },

  fetchExpenses: async (phone) => {
    const colRef = ExpenseService.getCollectionRef(phone);
    const q = query(colRef, orderBy('date', 'desc')); // Ordered by date

    try {
      // Offline-first strategy
      const snapshot = await getDocsFromCache(q);
      if (snapshot.empty) {
        Logger.log('Cache empty, fetching from server...');
        return await getDocsFromServer(q);
      }
      return snapshot;
    } catch (e) {
      Logger.log('Cache failed, fallback to server');
      return await getDocsFromServer(q);
    }
  },

  add: async (phone, data) => {
    const colRef = ExpenseService.getCollectionRef(phone);
    return await addDoc(colRef, data);
  },

  update: async (phone, id, data) => {
    const db = ExpenseService.getDb();
    const docRef = doc(db, 'UsersData', phone, 'ShopExpenses', id);
    return await updateDoc(docRef, data);
  },

  delete: async (phone, id) => {
    const db = ExpenseService.getDb();
    const docRef = doc(db, 'UsersData', phone, 'ShopExpenses', id);
    return await deleteDoc(docRef);
  },
};

const ShopExpenses = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // --- Theme Colors ---
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#aaaaaa' : '#666666',
    modalBg: isDark ? '#252525' : '#ffffff',
    inputBg: isDark ? '#333333' : '#f9f9f9',
    placeholder: isDark ? '#888888' : '#a0a0a0',
    border: isDark ? '#444444' : '#e0e0e0',
    primary: '#0984e3',
    danger: '#e74c3c',
    success: '#27ae60',
    fab: '#007AFF',
    overlay: 'rgba(0,0,0,0.6)',
  };

  // --- State ---
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Form State
  const [type, setType] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState({ type: '', amount: '' });
  const [editingId, setEditingId] = useState(null);

  // Modal Visibility State
  const [formVisible, setFormVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  // Animations
  const fabScale = useRef(new Animated.Value(1)).current;

  // --- Data Loading ---
  const loadExpenses = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const session = await getUserSession();
      if (!session?.phone) throw new Error('No user session found');

      const snapshot = await ExpenseService.fetchExpenses(session.phone);
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setExpenses(data);
    } catch (error) {
      Logger.error('Fetch failed', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  // --- Actions ---
  const handleRefresh = () => {
    setRefreshing(true);
    loadExpenses(true);
  };

  const resetForm = () => {
    setType('');
    setAmount('');
    setDescription('');
    setFormErrors({ type: '', amount: '' });
    setEditingId(null);
  };

  const validateForm = () => {
    let isValid = true;
    const errors = { type: '', amount: '' };

    if (!type.trim()) {
      errors.type = 'Expense type is required';
      isValid = false;
    }
    if (!amount.trim()) {
      errors.amount = 'Amount is required';
      isValid = false;
    } else if (isNaN(amount)) {
      errors.amount = 'Amount must be a number';
      isValid = false;
    }

    setFormErrors(errors);
    return isValid;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      const session = await getUserSession();
      const payload = {
        type: type.trim(),
        amount: amount.trim(),
        description: description.trim(),
        date: formatDateTime(),
      };

      if (editingId) {
        await ExpenseService.update(session.phone, editingId, payload);
      } else {
        await ExpenseService.add(session.phone, payload);
      }

      setFormVisible(false);
      resetForm();
      loadExpenses(); // Refresh list
    } catch (error) {
      Logger.error('Save failed', error);
      // In a real app, show a toast here
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      const session = await getUserSession();
      await ExpenseService.delete(session.phone, itemToDelete.id);
      setDeleteModalVisible(false);
      setItemToDelete(null);
      loadExpenses();
    } catch (error) {
      Logger.error('Delete failed', error);
    }
  };

  // --- Render Handlers ---
  const openEditModal = (item) => {
    setType(item.type);
    setAmount(item.amount);
    setDescription(item.description || '');
    setEditingId(item.id);
    setFormVisible(true);
  };

  const openDeleteModal = (item) => {
    setItemToDelete(item);
    setDeleteModalVisible(true);
  };

  const renderExpenseItem = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.text }]}
      onPress={() => openEditModal(item)}
      onLongPress={() => openDeleteModal(item)}
      delayLongPress={400}
    >
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{item.type}</Text>
        <Text style={[styles.cardAmount, { color: colors.success }]}>Rs. {item.amount}</Text>
      </View>
      
      {!!item.description && (
        <Text style={[styles.cardDesc, { color: colors.subText }]} numberOfLines={2}>
          {item.description}
        </Text>
      )}
      
      <View style={styles.cardFooter}>
        <Text style={[styles.cardDate, { color: colors.subText }]}>{item.date}</Text>
        <Text style={[styles.hintText, { color: colors.primary }]}>Tap to Edit • Hold to Delete</Text>
      </View>
    </TouchableOpacity>
  );

  const animateFab = (toValue) => {
    Animated.spring(fabScale, { toValue, useNativeDriver: true }).start();
  };

  // --- Sub-components (Modals) ---
  const DeleteConfirmationModal = () => (
    <Modal
      animationType="fade"
      transparent
      visible={deleteModalVisible}
      onRequestClose={() => setDeleteModalVisible(false)}
    >
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.confirmBox, { backgroundColor: colors.modalBg }]}>
          <Text style={[styles.confirmTitle, { color: colors.text }]}>Delete Expense?</Text>
          <Text style={[styles.confirmMsg, { color: colors.subText }]}>
            Are you sure you want to remove this expense record?
          </Text>
          <View style={styles.confirmActions}>
            <TouchableOpacity 
              style={[styles.confirmBtn, { backgroundColor: colors.subText }]} 
              onPress={() => setDeleteModalVisible(false)}
            >
              <Text style={styles.confirmBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.confirmBtn, { backgroundColor: colors.danger }]} 
              onPress={confirmDelete}
            >
              <Text style={styles.confirmBtnText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {loading && !refreshing ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={expenses}
          keyExtractor={(item) => item.id}
          renderItem={renderExpenseItem}
          contentContainerStyle={styles.listContent}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.subText }]}>No expenses found.</Text>
              <Text style={[styles.emptySubText, { color: colors.subText }]}>Tap + to add one.</Text>
            </View>
          }
        />
      )}

      {/* Floating Action Button */}
      <Animated.View style={[styles.fabContainer, { transform: [{ scale: fabScale }] }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            resetForm();
            setFormVisible(true);
          }}
          onPressIn={() => animateFab(0.9)}
          onPressOut={() => animateFab(1)}
          style={[styles.fab, { backgroundColor: colors.fab }]}
        >
          <Text style={styles.fabIcon}>＋</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Add/Edit Modal */}
      <Modal
        animationType="slide"
        transparent
        visible={formVisible}
        onRequestClose={() => setFormVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
        >
          <View style={[styles.formContainer, { backgroundColor: colors.modalBg }]}>
            <View style={styles.formHeader}>
              <Text style={[styles.formTitle, { color: colors.text }]}>
                {editingId ? 'Edit Expense' : 'New Expense'}
              </Text>
              <TouchableOpacity onPress={() => setFormVisible(false)}>
                <Text style={[styles.closeBtn, { color: colors.subText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: colors.text }]}>Type</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: formErrors.type ? colors.danger : colors.border }]}
                placeholder="e.g. Electricity, Rent"
                placeholderTextColor={colors.placeholder}
                value={type}
                onChangeText={setType}
              />
              {!!formErrors.type && <Text style={[styles.errorText, { color: colors.danger }]}>{formErrors.type}</Text>}

              <Text style={[styles.label, { color: colors.text }]}>Amount</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: formErrors.amount ? colors.danger : colors.border }]}
                placeholder="0.00"
                placeholderTextColor={colors.placeholder}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />
              {!!formErrors.amount && <Text style={[styles.errorText, { color: colors.danger }]}>{formErrors.amount}</Text>}

              <Text style={[styles.label, { color: colors.text }]}>Description (Optional)</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, height: 80, textAlignVertical: 'top' }]}
                placeholder="Notes..."
                placeholderTextColor={colors.placeholder}
                multiline
                value={description}
                onChangeText={setDescription}
              />

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={handleSave}
              >
                <Text style={styles.saveBtnText}>{editingId ? 'Update Expense' : 'Save Expense'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <DeleteConfirmationModal />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 100 },
  
  card: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  cardAmount: { fontSize: 18, fontWeight: '700' },
  cardDesc: { fontSize: 14, marginBottom: 10, lineHeight: 20 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  cardDate: { fontSize: 12 },
  hintText: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase' },

  fabContainer: { position: 'absolute', bottom: 30, right: 30 },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000', 
    shadowOpacity: 0.3, 
    shadowOffset: { width: 0, height: 4 }
  },
  fabIcon: { fontSize: 32, color: '#fff', marginTop: -2 },

  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  // Form Styles
  formContainer: {
    width: width * 0.9,
    borderRadius: 16,
    padding: 24,
    elevation: 10,
  },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  formTitle: { fontSize: 20, fontWeight: 'bold' },
  closeBtn: { fontSize: 24, fontWeight: 'bold' },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  input: { 
    borderWidth: 1, 
    borderRadius: 10, 
    paddingHorizontal: 12, 
    paddingVertical: 10, 
    fontSize: 16, 
    marginBottom: 12 
  },
  errorText: { fontSize: 12, marginBottom: 12, marginTop: -8 },
  saveBtn: { padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  // Confirm Modal Styles
  confirmBox: { width: width * 0.8, padding: 24, borderRadius: 16, elevation: 5 },
  confirmTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  confirmMsg: { fontSize: 14, marginBottom: 20, lineHeight: 22 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  confirmBtn: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, marginLeft: 10 },
  confirmBtnText: { color: '#fff', fontWeight: 'bold' },

  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyText: { fontSize: 18, fontWeight: 'bold' },
  emptySubText: { fontSize: 14, marginTop: 8 },
});

export default ShopExpenses;