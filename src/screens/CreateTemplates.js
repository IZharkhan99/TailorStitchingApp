import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  SafeAreaView,
  ActivityIndicator,
  StatusBar,
  Dimensions
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  setDoc,
  doc,
  updateDoc,
  deleteDoc,
  getDocsFromCache,
  getDocsFromServer,
  query
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import normalizePhone from '../Components/normalizePhone';
import AppIcons from '../Components/AppIcons';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

// Static Data
const iconList = [
  { name: 'no' }, { name: 'ben' }, { name: 'chest' }, { name: 'col' },
  { name: 'cuff' }, { name: 'dsp' }, { name: 'fp' }, { name: 'hben' },
  { name: 'hem' }, { name: 'lo' }, { name: 'len' }, { name: 'loos' },
  { name: 'neck' }, { name: 'pat' }, { name: 'rd' }, { name: 'shal' },
  { name: 'shp' }, { name: 'sh' }, { name: 'srs' }, { name: 'ss' },
  { name: 'sp' }, { name: 'slv' }, { name: 'sd' }, { name: 'i1' },
  { name: 'i2' }, { name: 'i3' }, { name: 'i4' }, { name: 'i5' },
  { name: 'i6' }, { name: 'i7' }, { name: 'i8' }, { name: 'i9' },
  { name: 'i10' }, { name: 'i11' }, { name: 'i12' }, { name: 'i13' },
  { name: 'i14' }, { name: 'i15' }, { name: 'i16' }, { name: 'i17' },
  { name: 'i18' }, { name: 'i19' }, { name: 'i20' }, { name: 'i21' },
  { name: 'i22' }, { name: 'i23' },
];

export default function CreateTemplates({ navigation }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Unified Color Palette (Matching Reference)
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
    iconTint: isDark ? '#FFFFFF' : '#1A1A1A',
  };

  // State Management
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isEditorVisible, setIsEditorVisible] = useState(false);
  const [isAddItemModalVisible, setIsAddItemModalVisible] = useState(false);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);

  // Editor State
  const [designName, setDesignName] = useState('');
  const [measurementFields, setMeasurementFields] = useState([]);
  const [step2Items, setStep2Items] = useState([]);
  const [templateDocId, setTemplateDocId] = useState(null);
  const [isUpdateMode, setIsUpdateMode] = useState(false);
  const [expandMeasurements, setExpandMeasurements] = useState(true);
  const [expandFeatures, setExpandFeatures] = useState(true);

  // Add Item Modal State
  const [modalMode, setModalMode] = useState(null); // 'step1', 'step2section', 'step2option'
  const [newItemName, setNewItemName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(iconList[0]);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'template' | 'row' | 'section' | 'option', data: any, index: number }

  useEffect(() => {
    fetchTemplates();
  }, []);

  // --- FIREBASE LOGIC: Cache-First Strategy ---
  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const session = await getUserSession();
      const userPhone = normalizePhone(session?.phone);
      if (!userPhone) throw new Error('Session invalid');

      const app = getApp();
      const db = getFirestore(app);
      const colRef = collection(db, 'UsersData', userPhone, 'TemplatesData');

      let snapshot;
      try {
        snapshot = await getDocsFromCache(colRef);
        if (snapshot.empty) throw new Error('Cache empty');
      } catch (e) {
        console.log('Fetching templates from server...');
        snapshot = await getDocsFromServer(colRef);
      }

      const data = snapshot.docs.map(doc => ({
        name: doc.id,
        ...doc.data(),
      }));
      setTemplates(data);
    } catch (error) {
      console.error('Error fetching templates:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveTemplate = async () => {
    try {
      const nameToSave = designName?.trim() || templateDocId?.trim();
      if (!nameToSave) {
        Alert.alert('Validation', 'Template name is required.');
        return;
      }

      if (measurementFields.length === 0 && step2Items.length === 0) {
        Alert.alert('Validation', 'Please add at least one measurement or feature.');
        return;
      }

      const session = await getUserSession();
      const userPhone = normalizePhone(session?.phone);
      const app = getApp();
      const db = getFirestore(app);

      // Format Data
      const measurementRows = measurementFields.map(row => ({
        fieldName: row.placeholder,
        iconName: row.image?.name,
        value: row.value || '',
        x: '', y: '', z: '' // Maintaining schema compatibility
      }));

      const sectionOptions = {};
      let currentSection = null;
      step2Items.forEach(item => {
        if (item.type === 'section') {
          currentSection = item.label;
          sectionOptions[currentSection] = [];
        } else if (item.type === 'option' && currentSection) {
          sectionOptions[currentSection].push(item);
        }
      });

      const garmentFeatures = Object.entries(sectionOptions).map(([section, options]) => ({
        section,
        options: options.map(opt => ({
          name: opt.label,
          iconName: opt.image?.name || '',
        })),
      }));

      const payload = {
        designName: nameToSave,
        measurements: measurementRows,
        garmentFeatures,
      };

      // Save to Firestore
      const docRef = doc(db, 'UsersData', userPhone, 'TemplatesData', nameToSave);
      await setDoc(docRef, payload);

      // Update User Flags
      const userRef = doc(db, 'UsersData', userPhone);
      await updateDoc(userRef, { garmentsFeature: true, measurementFeature: true });

      Alert.alert('Success', 'Template saved successfully.');
      resetEditor();
      setIsEditorVisible(false);
      fetchTemplates();

    } catch (error) {
      console.error('Save error:', error);
      Alert.alert('Error', 'Failed to save template.');
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    
    try {
      if (deleteTarget.type === 'template') {
         const session = await getUserSession();
         const userPhone = normalizePhone(session?.phone);
         const db = getFirestore();
         const docRef = doc(db, 'UsersData', userPhone, 'TemplatesData', deleteTarget.data);
         await deleteDoc(docRef);
         fetchTemplates();
      } else if (deleteTarget.type === 'row') {
         setMeasurementFields(prev => prev.filter((_, i) => i !== deleteTarget.index));
      } else if (deleteTarget.type === 'section' || deleteTarget.type === 'option') {
         setStep2Items(prev => prev.filter((_, i) => i !== deleteTarget.index));
      }
      // Note: Immediate Firestore update for row/section deletes during edit was removed for simplicity/atomicity.
      // Users must hit "Update" to persist deletion of rows inside a template to save writes.
      
      setIsDeleteModalVisible(false);
      setDeleteTarget(null);
    } catch (error) {
       console.error("Delete error", error);
       Alert.alert("Error", "Could not delete item.");
    }
  };

  // --- UI ACTIONS ---
  const resetEditor = () => {
    setDesignName('');
    setMeasurementFields([]);
    setStep2Items([]);
    setTemplateDocId(null);
    setIsUpdateMode(false);
  };

  const openEditor = (template = null) => {
    resetEditor();
    if (template) {
      setDesignName(template.designName || template.name);
      setTemplateDocId(template.name);
      setIsUpdateMode(true);
      
      // Map Measurements
      const mFields = (template.measurements || []).map(m => ({
        placeholder: m.fieldName || '',
        image: iconList.find(icon => icon.name === m.iconName) || iconList[0],
        value: m.value || '',
      }));
      setMeasurementFields(mFields);

      // Map Features
      let items = [];
      (template.garmentFeatures || []).forEach(sec => {
        items.push({ type: 'section', label: sec.section });
        (sec.options || []).forEach((opt, idx) => {
           items.push({
             type: 'option',
             label: opt.name,
             key: `opt_${sec.section}_${idx}`,
             image: iconList.find(icon => icon.name === opt.iconName) || iconList[0],
           });
        });
      });
      setStep2Items(items);
    }
    setIsEditorVisible(true);
  };

  const handleAddItem = () => {
    if (!newItemName.trim()) {
      Alert.alert('Validation', 'Name is required');
      return;
    }
    
    if (modalMode === 'step1') {
      setMeasurementFields(prev => [...prev, { placeholder: newItemName, image: selectedIcon }]);
    } else if (modalMode === 'step2section') {
      setStep2Items(prev => [...prev, { type: 'section', label: newItemName }]);
    } else if (modalMode === 'step2option') {
      const key = `custom_opt_${Date.now()}`;
      setStep2Items(prev => [...prev, { type: 'option', label: newItemName, key, image: selectedIcon }]);
    }
    setIsAddItemModalVisible(false);
  };

  const promptDelete = (type, data, index) => {
    setDeleteTarget({ type, data, index });
    setIsDeleteModalVisible(true);
  };

  // --- RENDER HELPERS ---
  const renderIconItem = ({ item }) => (
    <TouchableOpacity 
      onPress={() => setSelectedIcon(item)} 
      style={[styles.iconItem, selectedIcon.name === item.name && { borderColor: colors.primary, borderWidth: 2 }]}
    >
      <AppIcons name={item.name} size={50} style={{ tintColor: colors.text }} />
    </TouchableOpacity>
  );

  // Helper to group items for rendering Garment Features
  const getGroupedFeatures = () => {
    const groups = [];
    let currentGroup = null;
    
    step2Items.forEach((item, index) => {
      if (item.type === 'section') {
        if (currentGroup) groups.push(currentGroup);
        currentGroup = { ...item, index, options: [] };
      } else if (item.type === 'option') {
        if (currentGroup) {
          currentGroup.options.push({ ...item, index });
        }
      }
    });
    if (currentGroup) groups.push(currentGroup);
    return groups;
  };

  const groupedFeatures = getGroupedFeatures();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      
      {/* Template List */}
      <View style={styles.listContainer}>
        {loading ? (
           <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
        ) : (
          <FlatList
            data={templates}
            keyExtractor={item => item.name}
            contentContainerStyle={{ paddingBottom: 80 }}
            ListEmptyComponent={
               <Text style={[styles.emptyText, { color: colors.subText }]}>No templates found. Create one!</Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.templateCard, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}
                onPress={() => openEditor(item)}
                onLongPress={() => promptDelete('template', item.name)}
              >
                <View style={styles.cardIcon}>
                   <Text style={{ fontSize: 24 }}>📄</Text>
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.cardSubtitle, { color: colors.subText }]}>Tap to edit, Hold to delete</Text>
                </View>
                <Text style={[styles.chevron, { color: colors.subText }]}>›</Text>
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
        onPress={() => openEditor()}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Main Editor Modal */}
      <Modal visible={isEditorVisible} animationType="slide" onRequestClose={() => setIsEditorVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.divider }]}>
                <Text style={[styles.headerTitle, { color: colors.text }]}>
                   {isUpdateMode ? 'Edit Template' : 'New Template'}
                </Text>
                <TouchableOpacity onPress={() => setIsEditorVisible(false)} style={styles.closeBtn}>
                   <Text style={[styles.closeText, { color: colors.primary }]}>Close</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16 }}>
               {/* Name Input */}
               <Text style={[styles.label, { color: colors.text }]}>Template Name</Text>
               <TextInput
                 style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                 placeholder="e.g. Kurta Pajama"
                 placeholderTextColor={colors.placeholder}
                 value={designName}
                 onChangeText={setDesignName}
                 editable={!isUpdateMode} // Lock name on edit to prevent ID duplication issues or complex rename logic
               />

               {/* Measurements Section */}
               <TouchableOpacity 
                 style={[styles.sectionHeader, { backgroundColor: colors.card, borderColor: colors.divider }]}
                 onPress={() => setExpandMeasurements(!expandMeasurements)}
               >
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Measurements</Text>
                  <Text style={{ color: colors.subText }}>{expandMeasurements ? '▲' : '▼'}</Text>
               </TouchableOpacity>
               
               {expandMeasurements && (
                 <View style={styles.sectionContent}>
                    <View style={styles.gridContainer}>
                      {measurementFields.map((field, idx) => (
                        <TouchableOpacity 
                           key={idx} 
                           style={[styles.measureItem, { backgroundColor: colors.card, borderColor: colors.border }]} 
                           onLongPress={() => promptDelete('row', null, idx)}
                        >
                           <AppIcons name={field.image?.name} size={50} style={{ tintColor: colors.text, marginBottom: 5 }} />
                           <Text style={[styles.measureText, { color: colors.text }]} numberOfLines={1}>{field.placeholder}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity 
                       style={[styles.addButton, { borderColor: colors.primary }]} 
                       onPress={() => { setModalMode('step1'); setNewItemName(''); setIsAddItemModalVisible(true); }}
                    >
                       <Text style={[styles.addButtonText, { color: colors.primary }]}>+ Add Measurement</Text>
                    </TouchableOpacity>
                 </View>
               )}

               {/* Features Section */}
               <TouchableOpacity 
                 style={[styles.sectionHeader, { backgroundColor: colors.card, borderColor: colors.divider, marginTop: 16 }]}
                 onPress={() => setExpandFeatures(!expandFeatures)}
               >
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Garment Features</Text>
                  <Text style={{ color: colors.subText }}>{expandFeatures ? '▲' : '▼'}</Text>
               </TouchableOpacity>

               {expandFeatures && (
                 <View style={styles.sectionContent}>
                    {groupedFeatures.map((group, gIdx) => (
                      <View key={`group_${gIdx}`} style={styles.featureGroup}>
                         {/* Section Header */}
                         <TouchableOpacity 
                           onLongPress={() => promptDelete('section', null, group.index)}
                           style={[styles.groupHeader, { backgroundColor: colors.highlightCard, borderLeftColor: colors.primary }]}
                         >
                            <Text style={[styles.groupTitle, { color: colors.text }]}>{group.label}</Text>
                         </TouchableOpacity>

                         {/* Horizontal Options */}
                         <ScrollView 
                           horizontal 
                           showsHorizontalScrollIndicator={false} 
                           contentContainerStyle={styles.optionsContainer}
                         >
                            {group.options.map((opt, oIdx) => (
                              <TouchableOpacity
                                key={`opt_${oIdx}`}
                                onLongPress={() => promptDelete('option', null, opt.index)}
                                style={[styles.optionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                              >
                                 <AppIcons name={opt.image?.name} size={50} style={{ tintColor: colors.text, marginBottom: 8 }} />
                                 <Text style={[styles.optionText, { color: colors.text }]} numberOfLines={2}>
                                   {opt.label}
                                 </Text>
                              </TouchableOpacity>
                            ))}
                            {group.options.length === 0 && (
                               <Text style={{ color: colors.subText, padding: 10, fontStyle: 'italic' }}>No options</Text>
                            )}
                         </ScrollView>
                      </View>
                    ))}

                    <View style={styles.buttonRow}>
                        <TouchableOpacity 
                          style={[styles.addButton, { flex: 1, marginRight: 8, borderColor: colors.primary }]} 
                          onPress={() => { setModalMode('step2section'); setNewItemName(''); setIsAddItemModalVisible(true); }}
                        >
                           <Text style={[styles.addButtonText, { color: colors.primary }]}>+ Section</Text>
                        </TouchableOpacity>
                        <TouchableOpacity 
                          style={[styles.addButton, { flex: 1, borderColor: colors.primary }]} 
                          onPress={() => { setModalMode('step2option'); setNewItemName(''); setIsAddItemModalVisible(true); }}
                        >
                           <Text style={[styles.addButtonText, { color: colors.primary }]}>+ Option</Text>
                        </TouchableOpacity>
                    </View>
                 </View>
               )}

               <TouchableOpacity style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={saveTemplate}>
                  <Text style={styles.primaryBtnText}>{isUpdateMode ? 'Update Template' : 'Save Template'}</Text>
               </TouchableOpacity>
               <View style={{ height: 40 }} />
            </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Add Item Modal */}
      <Modal visible={isAddItemModalVisible} transparent animationType="fade" onRequestClose={() => setIsAddItemModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {modalMode === 'step1' ? 'Add Measurement' : modalMode === 'step2section' ? 'Add Section' : 'Add Option'}
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text, marginTop: 15 }]}
              placeholder="Enter icon name"
              placeholderTextColor={colors.placeholder}
              value={newItemName}
              onChangeText={setNewItemName}
            />
            
            {(modalMode === 'step1' || modalMode === 'step2option') && (
              <View style={{ height: 200, marginTop: 15 }}>
                 <Text style={[styles.label, { color: colors.subText, marginBottom: 5 }]}>Select Icon</Text>
                 <FlatList
                    data={iconList}
                    keyExtractor={(item, index) => index.toString()}
                    renderItem={renderIconItem}
                    numColumns={5}
                 />
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setIsAddItemModalVisible(false)}>
                 <Text style={{ color: colors.subText }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.primary, borderRadius: 8 }]} onPress={handleAddItem}>
                 <Text style={{ color: '#fff', fontWeight: 'bold' }}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal visible={isDeleteModalVisible} transparent animationType="fade" onRequestClose={() => setIsDeleteModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { width: 280, backgroundColor: colors.modalBg }]}>
            <Text style={[styles.modalTitle, { color: colors.text, textAlign: 'center' }]}>
               Confirm Deletion
            </Text>
            <Text style={{ textAlign: 'center', color: colors.subText, marginBottom: 20, marginTop: 10 }}>
                Are you sure you want to delete this {deleteTarget?.type}? This action cannot be undone.
            </Text>
            
            <TouchableOpacity
              style={[styles.dangerButton, { backgroundColor: '#FFEEED' }]}
              onPress={executeDelete}
            >
              <Text style={[styles.dangerButtonText, { color: colors.danger }]}>Delete</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.secondaryButton, { marginTop: 10 }]
              }
              onPress={() => setIsDeleteModalVisible(false)}
            >
              <Text style={[styles.secondaryButtonText, { color: colors.text }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContainer: { padding: 16 },
  emptyText: { textAlign: 'center', marginTop: 50, fontSize: 16 },
  templateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    elevation: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardIcon: { marginRight: 15 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  cardSubtitle: { fontSize: 12 },
  chevron: { fontSize: 20, fontWeight: '300' },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  fabText: { fontSize: 30, color: '#fff', marginTop: -2 },
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: width * 0.85,
    maxWidth: 400,
    borderRadius: 20,
    padding: 24,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  closeText: { fontSize: 16, fontWeight: '600' },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 5 },
  
  // Form Elements
  label: { fontSize: 14, fontWeight: '600', marginBottom: 8, marginTop: 10 },
  input: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    marginTop: 15,
  },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  sectionContent: { marginTop: 10 },
  
  // Grid & Items
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  measureItem: {
    width: '48%',
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  measureText: { fontSize: 14, fontWeight: '500' },
  
  // Updated Feature Styles
  featureGroup: {
    marginBottom: 16,
  },
  groupHeader: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderLeftWidth: 4,
    justifyContent: 'center',
  },
  groupTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  optionsContainer: {
    paddingLeft: 4,
    paddingBottom: 4,
  },
  optionCard: {
    width: 100,
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 10,
    padding: 8,
  },
  optionText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
    marginTop: 4,
  },
  iconItem: {
    width: '18%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    margin: '1%',
    borderRadius: 8,
  },
  
  // Buttons
  primaryButton: {
    marginTop: 30,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
    elevation: 2,
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  addButton: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 5,
    borderStyle: 'dashed',
  },
  addButtonText: { fontWeight: '600' },
  buttonRow: { flexDirection: 'row', marginTop: 10 },
  
  // Modal Actions
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 20,
    gap: 10,
  },
  actionBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    minWidth: 80,
    alignItems: 'center',
  },
  dangerButton: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    width: '100%',
  },
  dangerButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 16,
  },
});