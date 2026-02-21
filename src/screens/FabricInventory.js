import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  FlatList,
  Modal,
  ScrollView,
  Alert,
  ActivityIndicator,
  Dimensions,
  SafeAreaView,
  StatusBar,
  Switch,
  KeyboardAvoidingView,
  Platform,
  RefreshControl
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocsFromCache,
  getDocsFromServer,
  getDocs,
  serverTimestamp,
} from '@react-native-firebase/firestore';
import { useFocusEffect } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';
import uploadImageToSupabase from '../Supabase/uploadImageToSupabase';
import { supabase } from '../Supabase/supabaseClient';
import ImageViewerModal from '../Components/ImageViewerModal';

// --- FEEDBACK MODAL (Same pattern as Customer screen) ---
const FeedbackModal = ({ visible, title, message, type, onClose, colors }) => {
  if (!visible) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={feedbackStyles.overlay}>
        <View style={[feedbackStyles.card, { backgroundColor: colors.modalBg }]}>
          <View style={[feedbackStyles.iconCircle, { backgroundColor: type === 'success' ? '#34C75920' : '#FF3B3020' }]}>
            <Text style={{ fontSize: 32 }}>{type === 'success' ? '✓' : '⚠️'}</Text>
          </View>
          <Text style={[feedbackStyles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[feedbackStyles.message, { color: colors.subText }]}>{message}</Text>
          <TouchableOpacity
            style={[feedbackStyles.button, { backgroundColor: type === 'success' ? '#34C759' : '#FF3B30' }]}
            onPress={onClose}
          >
            <Text style={feedbackStyles.buttonText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};


const { width } = Dimensions.get('window');

export default function FabricInventory({ navigation }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Modernized Color Palette based on Reference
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
  };

  const [fabrics, setFabrics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  // Modal States
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [selectedFabric, setSelectedFabric] = useState(null);

  // Feedback Modal
  const [feedback, setFeedback] = useState({ visible: false, title: '', message: '', type: 'info' });
  const showFeedback = (title, message, type = 'info') =>
    setFeedback({ visible: true, title, message, type });

  // Image Viewer State
  const [imageViewer, setImageViewer] = useState({ visible: false, images: [], index: 0 });
  const openImageViewer = (images, index = 0) =>
    setImageViewer({ visible: true, images, index });

  // Form State
  const [form, setForm] = useState({
    images: [],
    brand: '',
    type: '',
    color: '',
    pricePerMeter: '',
    quantity: '', // Added quantity field
    imported: false,
  });

  useFocusEffect(
    useCallback(() => {
      fetchFabrics();
    }, []),
  );

  /* ---------------- LOGIC: Cache First Strategy ---------------- */
  const fetchFabrics = async (isRefresh = false) => {
    try {
      const session = await getUserSession();
      const phone = session?.phone;
      if (!phone) return;

      if (!isRefresh) setLoading(true);

      const db = getFirestore();
      const colRef = collection(db, 'UsersData', phone, 'Fabrices');

      let snapshot;
      if (isRefresh) {
        // Force server fetch on pull-to-refresh
        snapshot = await getDocsFromServer(colRef);
      } else {
        try {
          // 1. Attempt to read from cache first
          snapshot = await getDocsFromCache(colRef);
          if (snapshot.empty) {
            throw new Error('Cache empty');
          }
        } catch (e) {
          // 2. Fallback to server
          console.log('Fetching fabrics from server...');
          snapshot = await getDocsFromServer(colRef);
        }
      }

      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setFabrics(data);
    } catch (error) {
      console.error('Error fetching fabrics:', error);
      // Final fallback
      try {
        const session = await getUserSession();
        const db = getFirestore();
        const snapshot = await getDocs(collection(db, 'UsersData', session?.phone, 'Fabrices'));
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setFabrics(data);
      } catch (finalErr) {
        console.error('Final fallback failed', finalErr);
      }
    } finally {
      if (isRefresh) setRefreshing(false);
      else setLoading(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchFabrics(true);
  }, []);

  /* ---------------- Form Handling ---------------- */
  const resetForm = () => {
    setForm({
      images: [],
      brand: '',
      type: '',
      color: '',
      pricePerMeter: '',
      quantity: '',
      imported: false,
    });
    setIsEditing(false);
    setSelectedFabric(null);
    setShowFormModal(false);
  };

  const openAddModal = () => {
    resetForm();
    setShowFormModal(true);
  };

  const openEditModal = (item) => {
    setForm({
      images: item.images || [],
      brand: item.brand,
      type: item.type,
      color: item.color,
      pricePerMeter: String(item.pricePerMeter),
      quantity: item.quantity ? String(item.quantity) : '',
      imported: item.imported || false,
    });
    setSelectedFabric(item);
    setIsEditing(true);
    setShowFormModal(true);
  };

  const confirmDelete = (item) => {
    setSelectedFabric(item);
    setShowDeleteModal(true);
  };

  const handleAddImage = async () => {
    const remaining = 3 - form.images.length;
    if (remaining <= 0) {
      Alert.alert('Limit Reached', 'You can only upload up to 3 images.');
      return;
    }

    try {
      setImageUploading(true);
      const session = await getUserSession();
      const phone = session?.phone;

      // Pass remaining slots so picker enforces the 3-image cap
      const results = await uploadImageToSupabase(phone, 'Fabrices', remaining);

      if (results && results.length > 0) {
        const newUrls = results
          .slice(0, remaining)
          .map(r => r.publicUrl)
          .filter(Boolean);

        setForm(prev => ({
          ...prev,
          images: [...prev.images, ...newUrls].slice(0, 3),
        }));
      }
    } catch (e) {
      console.error('Image upload error:', e);
      Alert.alert('Error', 'Failed to upload image.');
    } finally {
      setImageUploading(false);
    }
  };

  const handleSave = async () => {
    if (!form.brand || !form.type || !form.color || !form.pricePerMeter || !form.quantity) {
      Alert.alert('Validation', 'Brand, Type, Color, Price, and Quantity are required.');
      return;
    }

    try {
      setUploading(true);
      const session = await getUserSession();
      const phone = session?.phone;
      const db = getFirestore();
      const colRef = collection(db, 'UsersData', phone, 'Fabrices');

      // Images are already uploaded and stored as URLs in form.images
      const payload = {
        ...form,
        pricePerMeter: parseFloat(form.pricePerMeter) || 0,
        quantity: parseFloat(form.quantity) || 0,
        updatedAt: serverTimestamp(),
      };

      if (isEditing && selectedFabric) {
        await updateDoc(doc(db, 'UsersData', phone, 'Fabrices', selectedFabric.id), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await addDoc(colRef, payload);
      }

      resetForm();
      fetchFabrics();
      showFeedback(
        isEditing ? 'Updated!' : 'Saved!',
        isEditing ? 'Fabric updated successfully.' : 'New fabric added to inventory.',
        'success'
      );
    } catch (e) {
      console.error('Save error:', e);
      Alert.alert('Error', 'Failed to save fabric.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedFabric) return;
    try {
      const session = await getUserSession();
      const phone = session?.phone;
      const db = getFirestore();

      // 🗑️ Delete associated images from Supabase Storage first
      if (selectedFabric.images && selectedFabric.images.length > 0) {
        const folderPath = `Fabrices/${phone}`;
        const filesToDelete = selectedFabric.images.map(url => {
          const parts = url.split(`/${folderPath}/`);
          return parts.length > 1 ? `${folderPath}/${parts[1]}` : null;
        }).filter(Boolean);

        if (filesToDelete.length > 0) {
          const { error: storageError } = await supabase.storage
            .from('StitchUserImages')
            .remove(filesToDelete);
          if (storageError) {
            console.warn('Supabase image delete warning:', storageError.message);
          }
        }
      }

      // 🗑️ Then delete the Firestore document
      await deleteDoc(doc(db, 'UsersData', phone, 'Fabrices', selectedFabric.id));

      setShowDeleteModal(false);
      setSelectedFabric(null);
      fetchFabrics();
      showFeedback('Deleted', 'Fabric removed from inventory.', 'success');
    } catch (e) {
      console.error('Delete error:', e);
      Alert.alert('Error', 'Failed to delete fabric.');
    }
  };

  /* ---------------- Search Logic ---------------- */
  const filteredFabrics = useMemo(() => {
    if (!search.trim()) return fabrics;
    const q = search.toLowerCase();
    return fabrics.filter(
      f =>
        f.brand?.toLowerCase().includes(q) ||
        f.type?.toLowerCase().includes(q) ||
        f.color?.toLowerCase().includes(q)
    );
  }, [search, fabrics]);

  const renderItem = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => openEditModal(item)}
      style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}
    >
      {/* Tappable image — opens full viewer */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => item.images?.length > 0 && openImageViewer(item.images, 0)}
        style={{ position: 'relative' }}
      >
        <Image
          source={item.images?.[0] ? { uri: item.images[0] } : require('../Resource/profile_fill.png')}
          style={[styles.cardImage, { backgroundColor: colors.highlightCard }]}
        />
        {/* Image count badge */}
        {item.images?.length > 1 && (
          <View style={styles.imgCountBadge}>
            <Text style={styles.imgCountText}>🖼 {item.images.length}</Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>{item.brand}</Text>
          {item.imported && <View style={styles.badge}><Text style={styles.badgeText}>Imp</Text></View>}
        </View>

        <Text style={[styles.cardSubtitle, { color: colors.subText }]} numberOfLines={1}>
          {item.type} • {item.color}
        </Text>

        <Text style={[styles.cardSubtitle, { color: colors.subText, marginTop: -4 }]} numberOfLines={1}>
          Qty: {item.quantity ? item.quantity + ' m' : 'N/A'}
        </Text>

        <View style={styles.priceRow}>
          <Text style={[styles.priceText, { color: colors.primary }]}>Rs. {item.pricePerMeter}/m</Text>
          <TouchableOpacity
            style={styles.deleteIconBtn}
            onPress={() => confirmDelete(item)}
          >
            <Text style={{ color: colors.danger, fontWeight: 'bold' }}>✕</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Header */}
      <View style={styles.headerContainer}>

      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          placeholder="Search brand, type, or color..."
          placeholderTextColor={colors.placeholder}
          value={search}
          onChangeText={setSearch}
          style={[styles.searchInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border }]}
        />
      </View>

      {/* List */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredFabrics}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          numColumns={2}
          columnWrapperStyle={styles.listColumnWrapper}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: colors.subText }]}>No fabrics found.</Text>
          }
        />
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
        onPress={openAddModal}
        activeOpacity={0.8}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* --- ADD/EDIT MODAL (Bottom Sheet Style) --- */}
      <Modal
        visible={showFormModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFormModal(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowFormModal(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                {isEditing ? 'Edit Fabric' : 'New Fabric'}
              </Text>
              <TouchableOpacity onPress={() => setShowFormModal(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              {/* Image Uploader */}
              <ScrollView horizontal style={styles.imageScroll} showsHorizontalScrollIndicator={false}>
                {form.images.length < 3 && (
                  <TouchableOpacity
                    style={[styles.uploadBox, { borderColor: colors.primary, backgroundColor: colors.highlightCard }]}
                    onPress={handleAddImage}
                    disabled={imageUploading}
                  >
                    {imageUploading ? (
                      <ActivityIndicator color={colors.primary} />
                    ) : (
                      <Text style={{ fontSize: 24, color: colors.primary }}>+</Text>
                    )}
                  </TouchableOpacity>
                )}
                {form.images.map((img, idx) => (
                  <View key={idx} style={{ marginRight: 10, marginTop: 15 }}>
                    <Image source={{ uri: img }} style={styles.previewImage} />
                    <TouchableOpacity
                      style={styles.removeImageBtn}
                      onPress={() => setForm(prev => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }))}
                    >
                      <Text style={{ color: '#FFF', fontSize: 10, fontWeight: 'bold' }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: colors.text }]}>Brand Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                value={form.brand}
                onChangeText={t => setForm({ ...form, brand: t })}
                placeholder="e.g. Gul Ahmed"
                placeholderTextColor={colors.placeholder}
              />

              <View style={styles.rowInputs}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Type</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                    value={form.type}
                    onChangeText={t => setForm({ ...form, type: t })}
                    placeholder="Cotton"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Color</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                    value={form.color}
                    onChangeText={t => setForm({ ...form, color: t })}
                    placeholder="Blue"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              </View>

              <View style={styles.rowInputs}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Price (per meter)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                    value={form.pricePerMeter}
                    onChangeText={t => setForm({ ...form, pricePerMeter: t })}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Quantity (meters)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                    value={form.quantity}
                    onChangeText={t => setForm({ ...form, quantity: t })}
                    keyboardType="numeric"
                    placeholder="Total meters"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              </View>

              <View style={[styles.switchRow, { backgroundColor: colors.highlightCard }]}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>Imported Fabric</Text>
                <Switch
                  trackColor={{ false: '#767577', true: colors.primary }}
                  thumbColor={'#f4f3f4'}
                  onValueChange={() => setForm({ ...form, imported: !form.imported })}
                  value={form.imported}
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                onPress={handleSave}
                disabled={uploading}
              >
                {uploading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>{isEditing ? 'Update Fabric' : 'Save Fabric'}</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- DELETE CONFIRMATION MODAL (Alert Style) --- */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Delete Fabric</Text>
            <Text style={[styles.modalMessage, { color: colors.subText }]}>
              Are you sure you want to delete this fabric from your inventory?
            </Text>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                onPress={handleDelete}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- FEEDBACK MODAL --- */}
      <FeedbackModal
        visible={feedback.visible}
        title={feedback.title}
        message={feedback.message}
        type={feedback.type}
        onClose={() => setFeedback(f => ({ ...f, visible: false }))}
        colors={colors}
      />

      {/* --- IMAGE VIEWER MODAL --- */}
      <ImageViewerModal
        visible={imageViewer.visible}
        images={imageViewer.images}
        initialIndex={imageViewer.index}
        onClose={() => setImageViewer(v => ({ ...v, visible: false }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchContainer: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  searchInput: {
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  listColumnWrapper: {
    justifyContent: 'space-between',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
  },
  // Card Styles
  card: {
    width: (width - 40) / 2,
    borderRadius: 12,
    marginBottom: 16,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardImage: {
    width: '100%',
    height: 120,
    resizeMode: 'cover',
  },
  cardContent: {
    padding: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 4,
  },
  cardSubtitle: {
    fontSize: 12,
    marginBottom: 8,
  },
  badge: {
    backgroundColor: '#FFD700',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#000',
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceText: {
    fontSize: 13,
    fontWeight: '700',
  },
  deleteIconBtn: {
    padding: 4,
  },
  // FAB
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  fabText: {
    color: '#fff',
    fontSize: 32,
    lineHeight: 34,
    marginTop: -2,
  },

  // --- NEW MODAL STYLES (Matched to Reference) ---
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  modalBackdrop: {
    flex: 1
  },
  // Bottom Sheet Style
  bottomSheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '40%',
    maxHeight: '90%',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  dragIndicator: {
    width: 40,
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700'
  },
  // Alert Style
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 'auto',
    marginTop: 'auto',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center'
  },
  modalMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
    opacity: 0.8
  },
  modalActionRow: {
    flexDirection: 'row',
    width: '100%'
  },
  modalButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600'
  },
  // ----------------------------------------------------

  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 8,
  },
  rowInputs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  imageScroll: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  uploadBox: {
    width: 70,
    height: 70,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  previewImage: {
    width: 70,
    height: 70,
    borderRadius: 8,
  },
  removeImageBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#FF3B30',
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFF',
    zIndex: 10,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginVertical: 12,
  },
  primaryButton: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  imgCountBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  imgCountText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
});

const feedbackStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: 300,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    opacity: 0.8,
  },
  button: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

//there is issue related to stored images in supabase and firebase will fix soon