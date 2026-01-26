import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
  SafeAreaView,
  StatusBar,
  LayoutAnimation,
  UIManager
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

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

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

  // --- Theme Colors (Matched to ReportProblem) ---
  const colors = useMemo(() => ({
    background: isDark ? '#121212' : '#F2F6F9',
    card: isDark ? '#1E1E1E' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#1A1A1A',
    subText: isDark ? '#A1A1A1' : '#6E7A8A',
    modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
    inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
    placeholder: isDark ? '#666666' : '#9CA3AF',
    border: isDark ? '#333333' : '#E5E7EB',
    divider: isDark ? '#333333' : '#F0F0F0',
    primary: '#007AFF',
    danger: '#FF3B30',
    success: '#34C759',
    warning: '#FF9500',
    shadow: isDark ? '#000000' : '#8898AA',
    fab: '#007AFF',
  }), [isDark]);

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
  const [formVisible, setFormVisible] = useState(false);

  // Alert Modal State
  const [modalData, setModalData] = useState({ visible: false, title: '', message: '', type: 'info', onConfirm: null });

  // --- Data Loading ---
  const loadExpenses = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const session = await getUserSession();
      if (!session?.phone) throw new Error('No user session found');

      const snapshot = await ExpenseService.fetchExpenses(session.phone);
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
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

  const showAlert = (title, message, type = 'info', onConfirm = null) => {
    setModalData({ visible: true, title, message, type, onConfirm });
  };

  const closeModal = () => {
    setModalData(prev => ({ ...prev, visible: false, onConfirm: null }));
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
      loadExpenses();
    } catch (error) {
      Logger.error('Save failed', error);
      showAlert('Error', 'Failed to save expense.', 'error');
    }
  };

  const handleDeletePress = (item) => {
    showAlert(
      'Delete Expense',
      'Are you sure you want to delete this expense? This action cannot be undone.',
      'confirm',
      () => confirmDelete(item.id)
    );
  };

  const confirmDelete = async (id) => {
    try {
      const session = await getUserSession();
      await ExpenseService.delete(session.phone, id);
      closeModal();
      loadExpenses();
    } catch (error) {
      Logger.error('Delete failed', error);
      closeModal();
      setTimeout(() => showAlert('Error', 'Failed to delete expense.', 'error'), 500);
    }
  };

  const openEditModal = (item) => {
    setType(item.type);
    setAmount(item.amount);
    setDescription(item.description || '');
    setEditingId(item.id);
    setFormVisible(true);
  };

  const openAddModal = () => {
    resetForm();
    setFormVisible(true);
  };

  // --- Render Components ---
  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <Text style={[styles.title, { color: colors.text }]}>
        Shop Expenses
      </Text>
      <Text style={[styles.subtitle, { color: colors.subText }]}>
        Track your daily spending and manage your budget efficiently.
      </Text>
    </View>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={{ fontSize: 50, marginBottom: 10 }}>💸</Text>
      <Text style={[styles.emptyText, { color: colors.subText }]}>No expenses yet</Text>
      <Text style={[styles.emptySubText, { color: colors.subText }]}>
        Tap the + button to add a new expense.
      </Text>
    </View>
  );

  const renderExpenseItem = ({ item }) => (
    <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{item.type}</Text>
        <Text style={[styles.cardAmount, { color: colors.success }]}>Rs. {item.amount}</Text>
      </View>

      {!!item.description && (
        <Text style={[styles.reportDescription, { color: colors.text }]}>
          {item.description}
        </Text>
      )}

      <View style={[styles.divider, { backgroundColor: colors.divider }]} />

      <View style={styles.cardFooter}>
        <Text style={[styles.dateText, { color: colors.subText }]}>
          {item.date}
        </Text>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => openEditModal(item)}
            activeOpacity={0.6}
          >
            <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleDeletePress(item)}
            activeOpacity={0.6}
          >
            <Text style={[styles.actionText, { color: colors.danger }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <FlatList
        data={expenses}
        keyExtractor={(item) => item.id}
        renderItem={renderExpenseItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={!loading ? renderEmptyState : null}
        contentContainerStyle={[styles.scrollContent, expenses.length === 0 && { flex: 1 }]}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      />

      {loading && !refreshing && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
        onPress={openAddModal}
        activeOpacity={0.8}
      >
        <Text style={{ fontSize: 30, color: '#FFF', marginTop: -2 }}>+</Text>
      </TouchableOpacity>

      {/* Form Modal (Bottom Sheet) */}
      <Modal
        visible={formVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setFormVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity 
            style={styles.modalBackdrop} 
            onPress={() => setFormVisible(false)} 
            activeOpacity={1} 
          />
          <View style={[styles.formModalContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            
            <View style={styles.formHeader}>
              <Text style={[styles.formTitle, { color: colors.text }]}>
                {editingId ? 'Edit Expense' : 'New Expense'}
              </Text>
              <TouchableOpacity onPress={() => setFormVisible(false)} style={styles.closeButton}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.subText }]}>Expense Type</Text>
                <TextInput
                  style={[styles.input, {
                    backgroundColor: colors.inputBg,
                    borderColor: formErrors.type ? colors.danger : colors.border,
                    color: colors.text
                  }]}
                  placeholder="e.g. Electricity, Rent"
                  placeholderTextColor={colors.placeholder}
                  value={type}
                  onChangeText={setType}
                />
                {!!formErrors.type && <Text style={[styles.errorText, { color: colors.danger }]}>{formErrors.type}</Text>}
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.subText }]}>Amount</Text>
                <TextInput
                  style={[styles.input, {
                    backgroundColor: colors.inputBg,
                    borderColor: formErrors.amount ? colors.danger : colors.border,
                    color: colors.text
                  }]}
                  placeholder="0.00"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                />
                {!!formErrors.amount && <Text style={[styles.errorText, { color: colors.danger }]}>{formErrors.amount}</Text>}
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.subText }]}>Description (Optional)</Text>
                <TextInput
                  style={[styles.input, {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                    minHeight: 100,
                    textAlignVertical: 'top'
                  }]}
                  placeholder="Add notes..."
                  placeholderTextColor={colors.placeholder}
                  multiline
                  value={description}
                  onChangeText={setDescription}
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                activeOpacity={0.8}
                onPress={handleSave}
              >
                <Text style={styles.primaryButtonText}>
                  {editingId ? 'Update Expense' : 'Save Expense'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Custom Alert Modal */}
      <Modal
        visible={modalData.visible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View style={styles.alertOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, {
              backgroundColor: modalData.type === 'error' || modalData.type === 'confirm' ? colors.danger + '20' : colors.primary + '20'
            }]}>
              <Text style={{ fontSize: 32 }}>
                {modalData.type === 'confirm' ? '⚠️' : modalData.type === 'error' ? '⚠️' : 'ℹ️'}
              </Text>
            </View>

            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {modalData.title}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              {modalData.message}
            </Text>

            {modalData.type === 'confirm' ? (
              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                  onPress={closeModal}
                >
                  <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                  onPress={modalData.onConfirm}
                >
                  <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.primary, width: '100%' }]}
                onPress={closeModal}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Okay</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.1)' },

  // Header
  headerContainer: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 6 },
  subtitle: { fontSize: 15, lineHeight: 22 },

  // Empty State
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  emptyText: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
  emptySubText: { fontSize: 14, textAlign: 'center' },

  // FAB
  fab: { 
    position: 'absolute', 
    bottom: 30, 
    right: 24, 
    width: 56, 
    height: 56, 
    borderRadius: 28, 
    alignItems: 'center', 
    justifyContent: 'center', 
    elevation: 6, 
    shadowOffset: { width: 0, height: 4 }, 
    shadowOpacity: 0.3, 
    shadowRadius: 8 
  },

  // Cards
  card: {
    borderRadius: 16,
    marginBottom: 16,
    padding: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  cardAmount: { fontSize: 18, fontWeight: '700' },
  reportDescription: { fontSize: 15, lineHeight: 22, marginBottom: 12 },
  divider: { height: 1, width: '100%', marginVertical: 10 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateText: { fontSize: 12, fontWeight: '500' },
  actionRow: { flexDirection: 'row' },
  actionButton: { flexDirection: 'row', alignItems: 'center', marginLeft: 20, paddingVertical: 4 },
  actionText: { fontSize: 14, fontWeight: '600' },

  // Form Modal
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalBackdrop: { flex: 1 },
  formModalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    maxHeight: '85%',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  formTitle: { fontSize: 20, fontWeight: '700' },
  closeButton: { padding: 4 },
  formGroup: { marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderWidth: 1, borderRadius: 12, padding: 16, fontSize: 16 },
  errorText: { fontSize: 12, marginTop: 4 },
  primaryButton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4, marginTop: 10 },
  primaryButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },

  // Alert Modal
  alertOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  modalMessage: { fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22, opacity: 0.8 },
  modalActionRow: { flexDirection: 'row', width: '100%' },
  modalButton: { paddingVertical: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  modalButtonText: { fontSize: 16, fontWeight: '600' },
});

export default ShopExpenses;