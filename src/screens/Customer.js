import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  RefreshControl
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
  orderBy,
  setDoc,
  getDocFromCache,
  getDocFromServer,
  getDocsFromCache,
  getDocsFromServer,
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';
import ImageViewerModal from '../Components/ImageViewerModal';
import normalizePhone from '../Components/normalizePhone';
import AppIcons from '../Components/AppIcons';
import uploadImageToSupabase from '../Supabase/uploadImageToSupabase';

const { width } = Dimensions.get('window');

// --- LOGGER ---
const Logger = {
  info: (msg, data) => console.log(`[INFO] ${msg}`, data || ''),
  error: (msg, error) => console.error(`[ERROR] ${msg}`, error || ''),
};

// --- ICONS MAPPING (For AddCustomer Form) ---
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

// --- ASSETS (For Customer List) ---
const icons = {
  search: require('./../Resource/search.png'),
  close: require('./../Resource/Close.png'),
  profile: require('./../Resource/profile.png'),
  add: require('./../Resource/add.png'),
};

// --- CUSTOM MODAL FOR FEEDBACK (Updated to Alert Style) ---
const FeedbackModal = ({ visible, title, message, type, onClose, colors }) => {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={formStyles.modalOverlaySuccess}>
        <View style={[formStyles.alertContent, { backgroundColor: colors.modalBg }]}>
          <View style={[formStyles.iconCircle, { backgroundColor: type === 'success' ? colors.success + '20' : colors.danger + '20' }]}>
            <Text style={{ fontSize: 32 }}>{type === 'success' ? '✓' : (type === 'error' ? '⚠️' : 'ℹ️')}</Text>
          </View>
          <Text style={[formStyles.alertTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[formStyles.alertMessage, { color: colors.subText }]}>
            {message}
          </Text>
          <TouchableOpacity
            style={[
              formStyles.alertButton,
              {
                backgroundColor: type === 'error'
                  ? colors.danger
                  : type === 'success'
                    ? colors.success
                    : colors.primary,
                width: '100%'
              },
            ]}
            onPress={onClose}
          >
            <Text style={[formStyles.alertButtonText, { color: '#FFFFFF' }]}>
              OK
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

// --- ADD/EDIT CUSTOMER FORM COMPONENT ---
const AddCustomerView = ({ onBack, initialCustomer, navigation, isModal }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // --- THEME COLORS ---
  const colors = {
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
    highlight: isDark ? '#1A2A3A' : '#E0F7FF',
    overlay: 'rgba(0,0,0,0.6)',
  };

  // --- STATE ---
  const [loading, setLoading] = useState(false);
  const [image, setImage] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState({});

  // Measurements & Garment Features
  const [measurementFields, setMeasurementFields] = useState([]);
  const [step2Items, setStep2Items] = useState([]);
  const [step2Options, setStep2Options] = useState({});
  const [step3Description, setStep3Description] = useState('');
  const [clothType, setClothType] = useState('');
  const [clothColor, setClothColor] = useState('');

  // UI State
  const [expandStep1, setExpandStep1] = useState(true);
  const [expandStep2, setExpandStep2] = useState(false);

  // Modals
  const [designTypeData, setDesignTypeData] = useState([]);
  const [measurementDesign, setMeasurementDesign] = useState(false);
  const [designTypeName, setDesignTypeName] = useState('Design Type');

  // Feedback Modal
  const [feedback, setFeedback] = useState({ visible: false, title: '', message: '', type: 'info' });

  const [isEdit, setIsEdit] = useState(false);
  const [editId, setEditId] = useState(null);

  // Refs for measurement inputs to handle auto-focus
  const inputRefs = useRef({});

  // --- HELPERS: DATA FETCHING ---
  const getDocSmart = async (docRef) => {
    try {
      return await getDocFromCache(docRef);
    } catch (e) {
      Logger.info('Cache miss, fetching from server', docRef.path);
      return await getDocFromServer(docRef);
    }
  };

  const getDocsSmart = async (queryRef) => {
    try {
      return await getDocsFromCache(queryRef);
    } catch (e) {
      return await getDocsFromServer(queryRef);
    }
  };

  // --- INITIALIZATION ---
  useEffect(() => {
    const init = async () => {
      if (initialCustomer) {
        await loadCustomerForEdit(initialCustomer);
      } else {
        await loadDefaultTemplate();
      }
    };
    init();
  }, [initialCustomer]);

  const loadDefaultTemplate = async () => {
    try {
      setLoading(true);
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;

      const app = getApp();
      const db = getFirestore(app);
      const docRef = doc(db, 'UsersData', uniquePhone);
      const docSnap = await getDocSmart(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data()?.TemplatesData || {};
        setupMeasurements(data.measurements || []);
        setupGarmentFeatures(data.garmentFeatures || []);
      }
    } catch (e) {
      Logger.error('Load Template Error', e);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomerForEdit = async (c) => {
    try {
      setIsEdit(true);
      setEditId(c.id);
      setName(c.name);
      setPhone(normalizePhone(c.phone));
      setAddress(c.address);
      setImage(c.image);
      setClothType(c.clothType);
      setClothColor(c.color);
      setStep3Description(c.additionalInstructions);
      setDesignTypeName(c.designs?.[0]?.designType || 'Design Type');

      const selectedDesign = c.designs?.[0];
      if (selectedDesign) {
        setupMeasurements(selectedDesign.measurements, true);
        setupGarmentFeatures(selectedDesign.garmentFeatures, true);
      } else {
        Logger.info('No design found for customer');
        // Fallback to default template if no design exists
        await loadDefaultTemplate();
      }
    } catch (e) {
      Logger.error('Load Customer Error', e);
    }
  };

  const setupMeasurements = (measurements, withValues = false) => {
    const fields = measurements.map(m => ({
      placeholder: m.fieldName || '',
      image: iconList.find(icon => icon.name === m.iconName) || iconList[0],
      x: withValues ? m.x : '',
      y: withValues ? m.y : '',
      z: withValues ? m.z : '',
    }));
    setMeasurementFields(fields);
  };

  const setupGarmentFeatures = (features, isEditMode = false) => {
    let items = [];
    let optionsMap = {};

    features.forEach(section => {
      items.push({ type: 'section', label: section.section });
      (section.options || []).forEach((opt, idx) => {
        const key = `option_${section.section}_${idx}`;
        items.push({
          type: 'option',
          label: opt.name,
          key,
          image: iconList.find(icon => icon.name === opt.iconName) || iconList[0],
        });

        if (isEditMode && section.option?.name === opt.name) {
          optionsMap[section.section] = key;
        }
      });
    });

    setStep2Items(items);
    if (isEditMode) setStep2Options(optionsMap);
  };

  // --- ACTIONS ---
  const pickImage = async () => {
    if (!phone) {
      showFeedback('Phone Required', 'Please enter a phone number first.', 'error');
      return;
    }
    try {
      const result = await uploadImageToSupabase(phone, 'CustomerImages');
      if (result[0]?.publicUrl) {
        setImage(result[0].publicUrl);
      } else {
        showFeedback('Upload Failed', 'Could not upload image.', 'error');
      }
    } catch (e) {
      Logger.error('Image Pick Error', e);
      showFeedback('Error', 'Failed to pick image.', 'error');
    }
  };

  const handleAddOrUpdate = async () => {
    // Validation
    const newErrors = {};
    if (!name.trim()) newErrors.name = 'Name is required';
    if (!phone.trim()) newErrors.phone = 'Phone is required';
    if (!address.trim()) newErrors.address = 'Address is required';

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setLoading(true);
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) throw new Error('No Session');

      const formattedPhone = normalizePhone(phone);
      const app = getApp();
      const db = getFirestore(app);

      // Measurements Payload
      const measurementRows = measurementFields.map(row => ({
        fieldName: row.placeholder,
        iconName: row.image?.name || '',
        x: row.x || '',
        y: row.y || '',
        z: row.z || '',
      }));

      // Garment Features Payload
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

      const garmentFeatures = Object.entries(step2Options).map(([section, selectedKey]) => {
        const options = sectionOptions[section] || [];
        const selectedOption = options.find(opt => opt.key === selectedKey);
        return selectedOption ? {
          section,
          option: { name: selectedOption.label, iconName: selectedOption.image?.name || '' },
          options: options.map(opt => ({ name: opt.label, iconName: opt.image?.name || '' })),
        } : null;
      }).filter(Boolean);

      const customerData = { name, phone: formattedPhone, address, image };
      const designData = { measurements: measurementRows, garmentFeatures };

      // 1. Save Customer Profile
      const customerRef = doc(db, 'UsersData', tailorPhone, 'Customers', formattedPhone);
      await setDoc(customerRef, customerData, { merge: true });

      // 2. Save Design
      const designRef = doc(db, 'UsersData', tailorPhone, 'Customers', formattedPhone, 'Designs', designTypeName);
      await setDoc(designRef, designData, { merge: true });

      showFeedback('Success', 'Customer data saved successfully!', 'success');
      setTimeout(() => onBack(), 1500);

    } catch (e) {
      Logger.error('Save Error', e);
      showFeedback('Error', 'Failed to save customer data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDesignTypeFetch = async () => {
    try {
      setLoading(true);
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);
      const templatesRef = collection(db, 'UsersData', uniquePhone, 'TemplatesData');
      const snapshot = await getDocsSmart(templatesRef);

      const templates = snapshot.docs.map(d => ({ name: d.id, ...d.data() }));
      setDesignTypeData(templates);
      setMeasurementDesign(true);
    } catch (e) {
      Logger.error('Fetch Templates Error', e);
      showFeedback('Error', 'Could not fetch templates.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateSelection = async (designName) => {
    try {
      setMeasurementDesign(false);
      setLoading(true);

      const session = await getUserSession();
      const tailorPhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);

      let dataToLoad = null;
      let isExistingData = false;

      // Only attempt to fetch existing customer design if a phone number is provided
      if (phone && phone.trim()) {
        try {
          const formattedPhone = normalizePhone(phone);
          // Check Customer's existing design
          const designRef = doc(db, 'UsersData', tailorPhone, 'Customers', formattedPhone, 'Designs', designName);
          const designSnap = await getDocSmart(designRef);

          if (designSnap.exists()) {
            dataToLoad = designSnap.data();
            isExistingData = true;
          }
        } catch (err) {
          // Fallback if phone normalization fails or other error occurs, use template instead
          Logger.info('Skipping server fetch for existing design', err);
        }
      }

      if (!dataToLoad) {
        // Fallback to Template
        const foundTemplate = designTypeData.find(t => t.name === designName);
        if (foundTemplate) dataToLoad = foundTemplate;
      }

      if (dataToLoad) {
        setDesignTypeName(designName);
        setupMeasurements(dataToLoad.measurements || [], isExistingData);
        setupGarmentFeatures(dataToLoad.garmentFeatures || [], isExistingData);
      } else {
        showFeedback('Not Found', 'Design template not found.', 'error');
      }
    } catch (e) {
      Logger.error('Select Design Error', e);
    } finally {
      setLoading(false);
    }
  };

  const showFeedback = (title, message, type) => {
    setFeedback({ visible: true, title, message, type });
  };

  // --- RENDER HELPERS ---
  const renderMeasurementInput = (input, idx) => {
    return (
      <View key={idx} style={[formStyles.mBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={formStyles.mIconContainer}>
          <AppIcons name={input.image?.name} style={formStyles.mIcon} />
          <Text numberOfLines={1} style={[formStyles.mLabel, { color: colors.subText }]}>{input.placeholder}</Text>
        </View>
        <View style={formStyles.mInputGroup}>
          {/* X Value */}
          <TextInput
            ref={(el) => (inputRefs.current[`${idx}_x`] = el)}
            style={[formStyles.mInputMain, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
            placeholder="00"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            maxLength={2}
            value={input.x}
            onChangeText={(v) => {
              const text = v.replace(/[^0-9]/g, '');
              const updated = [...measurementFields];
              updated[idx].x = text;
              setMeasurementFields(updated);
              if (text.length === 2) {
                inputRefs.current[`${idx}_y`]?.focus();
              }
            }}
          />
          {/* Y / Z Values */}
          <View style={formStyles.mInputStack}>
            <TextInput
              ref={(el) => (inputRefs.current[`${idx}_y`] = el)}
              style={[formStyles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.placeholder}
              maxLength={1}
              value={input.y}
              onChangeText={(v) => {
                const text = v.replace(/[^0-9]/g, '');
                const updated = [...measurementFields];
                updated[idx].y = text;
                setMeasurementFields(updated);
                if (text.length === 1) {
                  inputRefs.current[`${idx}_z`]?.focus();
                }
              }}
            />
            <View style={[formStyles.mDivider, { backgroundColor: colors.text }]} />
            <TextInput
              ref={(el) => (inputRefs.current[`${idx}_z`] = el)}
              style={[formStyles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.placeholder}
              maxLength={1}
              value={input.z}
              onChangeText={(v) => {
                const text = v.replace(/[^0-9]/g, '');
                const updated = [...measurementFields];
                updated[idx].z = text;
                setMeasurementFields(updated);
              }}
            />
          </View>
        </View>
      </View>
    );
  };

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

  const renderGarmentFeatures = () => {
    const groupedFeatures = getGroupedFeatures();

    return groupedFeatures.map((group, gIdx) => (
      <View key={`group_${gIdx}`} style={formStyles.featureGroup}>
        <View style={[formStyles.groupHeader, { backgroundColor: colors.highlight, borderLeftColor: colors.primary }]}>
          <Text style={[formStyles.groupTitle, { color: colors.text }]}>{group.label}</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={formStyles.optionsContainer}
        >
          {group.options.map((opt, oIdx) => {
            const isSelected = step2Options[group.label] === opt.key;
            return (
              <TouchableOpacity
                key={`opt_${oIdx}`}
                onPress={() => setStep2Options(p => ({ ...p, [group.label]: opt.key }))}
                style={[
                  formStyles.optionCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: isSelected ? colors.primary : colors.border,
                    borderWidth: isSelected ? 2 : 1
                  }
                ]}
              >
                <AppIcons name={opt.image?.name} size={55} style={{ tintColor: colors.text, marginBottom: 8 }} />
                <Text style={[formStyles.optionText, { color: colors.text }]} numberOfLines={2}>
                  {opt.label}
                </Text>
                {isSelected && (
                  <View style={{ position: 'absolute', top: 5, right: 5 }}>
                    <Text style={{ color: colors.primary, fontSize: 10 }}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
          {group.options.length === 0 && (
            <Text style={{ color: colors.subText, padding: 10, fontStyle: 'italic' }}>No options</Text>
          )}
        </ScrollView>
      </View>
    ));
  };

  return (
    <View style={{ flex: 1, backgroundColor: isModal ? 'transparent' : colors.background }}>
      {/* Custom Header for Form View - Only show if not in modal */}
      {!isModal && (
        <View style={[formStyles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={onBack} style={formStyles.backBtn}>
            <Text style={[formStyles.backText, { color: colors.primary }]}>Cancel</Text>
          </TouchableOpacity>
          <Text style={[formStyles.headerTitle, { color: colors.text }]}>
            {isEdit ? 'Edit Customer' : 'New Customer'}
          </Text>
          <View style={{ width: 50 }} />
        </View>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[formStyles.scrollContent, isModal && { paddingHorizontal: 0, paddingTop: 0 }]}>

          {/* CUSTOMER CARD */}
          <View style={[formStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[formStyles.cardTitle, { color: colors.text }]}>Customer Details</Text>
            <View style={formStyles.row}>
              <View style={formStyles.flex1}>
                <Text style={[formStyles.label, { color: colors.text }]}>Name</Text>
                <TextInput
                  style={[formStyles.input, { backgroundColor: colors.inputBg, borderColor: errors.name ? colors.danger : colors.border, color: colors.text }]}
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter Name"
                  placeholderTextColor={colors.placeholder}
                />
                <Text style={[formStyles.label, { color: colors.text, marginTop: 10 }]}>Phone</Text>
                <TextInput
                  style={[formStyles.input, { backgroundColor: colors.inputBg, borderColor: errors.phone ? colors.danger : colors.border, color: colors.text }]}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="03XXXXXXXXX"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="phone-pad"
                  editable={!isEdit} // Prevent changing phone on edit as it is the ID
                />
              </View>

              <TouchableOpacity onPress={pickImage} style={[formStyles.imagePicker, { backgroundColor: colors.highlight, borderColor: errors.image ? colors.danger : colors.border }]}>
                {image ? <Image source={{ uri: image }} style={formStyles.avatarImg} /> : <Text style={{ fontSize: 24 }}>📷</Text>}
              </TouchableOpacity>
            </View>

            <Text style={[formStyles.label, { color: colors.text, marginTop: 10 }]}>Address</Text>
            <TextInput
              style={[formStyles.textArea, { backgroundColor: colors.inputBg, borderColor: errors.address ? colors.danger : colors.border, color: colors.text }]}
              value={address}
              onChangeText={setAddress}
              placeholder="Enter full address"
              placeholderTextColor={colors.placeholder}
              multiline
            />
          </View>

          {/* ORDER CARD */}
          <View style={[formStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={formStyles.cardHeaderRow}>
              <Text style={[formStyles.cardTitle, { color: colors.text }]}>Order Details</Text>
              <TouchableOpacity onPress={handleDesignTypeFetch} style={[formStyles.designBadge, { backgroundColor: colors.highlight }]}>
                <Text style={[formStyles.designText, { color: colors.primary }]}>{designTypeName} ✎</Text>
              </TouchableOpacity>
            </View>

            {/* MEASUREMENTS TOGGLE */}
            <TouchableOpacity onPress={() => setExpandStep1(!expandStep1)} style={[formStyles.sectionToggle, { borderBottomColor: colors.divider }]}>
              <Text style={[formStyles.sectionTitle, { color: colors.text }]}>Measurements</Text>
              <Text style={{ color: colors.subText }}>{expandStep1 ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {expandStep1 && (
              <View style={formStyles.gridContainer}>
                {measurementFields.map(renderMeasurementInput)}
              </View>
            )}

            {/* GARMENT FEATURES TOGGLE */}
            <TouchableOpacity onPress={() => setExpandStep2(!expandStep2)} style={[formStyles.sectionToggle, { borderBottomColor: colors.divider, marginTop: 10 }]}>
              <Text style={[formStyles.sectionTitle, { color: colors.text }]}>Garment Features</Text>
              <Text style={{ color: colors.subText }}>{expandStep2 ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {expandStep2 && (
              <View style={formStyles.featuresContainer}>
                {renderGarmentFeatures()}
              </View>
            )}

            <TouchableOpacity
              style={[formStyles.primaryBtn, { backgroundColor: colors.primary, marginTop: 20 }]}
              onPress={handleAddOrUpdate}
              disabled={loading}
            >
              {loading ? <ActivityIndicator color="#FFF" /> : <Text style={formStyles.primaryBtnText}>{isEdit ? 'Update Order' : 'Save Order'}</Text>}
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* --- DESIGN TYPE MODAL (Updated to Bottom Sheet) --- */}
      <Modal visible={measurementDesign} transparent animationType="slide" onRequestClose={() => setMeasurementDesign(false)}>
        <View style={formStyles.modalOverlay}>
          <TouchableOpacity style={formStyles.modalBackdrop} onPress={() => setMeasurementDesign(false)} activeOpacity={1} />
          <View style={[formStyles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>
            <View style={formStyles.dragIndicator} />
            <View style={formStyles.sheetHeader}>
              <Text style={[formStyles.sheetTitle, { color: colors.text }]}>Select Design</Text>
              <TouchableOpacity onPress={() => setMeasurementDesign(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={designTypeData}
              keyExtractor={(item) => item.name}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[formStyles.modalItem, { borderBottomColor: colors.divider }]}
                  onPress={() => handleTemplateSelection(item.name)}
                >
                  <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* --- FEEDBACK MODAL --- */}
      <FeedbackModal
        visible={feedback.visible}
        title={feedback.title}
        message={feedback.message}
        type={feedback.type}
        onClose={() => setFeedback({ ...feedback, visible: false })}
        colors={colors}
      />
    </View>
  );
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
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [formVisible, setFormVisible] = useState(false);

  const [allCustomers, setAllCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Modal States
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [showImage, setShowImage] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
  }, []);

  // --- REAL-TIME DATA SYNC ---
  useEffect(() => {
    let unsubscribe;

    const setupListener = async () => {
      try {
        const session = await getUserSession();
        const uniquePhone = session?.phone;
        if (!uniquePhone) {
          setLoading(false);
          setRefreshing(false);
          return;
        }

        const app = getApp();
        const db = getFirestore(app);
        const customersRef = collection(db, 'UsersData', uniquePhone, 'Customers');
        const q = query(customersRef, orderBy('name', 'asc'));

        unsubscribe = onSnapshot(q, (snapshot) => {
          const customerList = snapshot.docs.map(docSnapshot => ({
            id: docSnapshot.id,
            ...docSnapshot.data(),
            designs: [],
          }));

          setAllCustomers(customerList);
          if (!search.trim()) {
            setFilteredCustomers(customerList);
          }
          setLoading(false);
          setRefreshing(false);
        }, (error) => {
          console.error('Snapshot Listener Error:', error);
          setLoading(false);
          setRefreshing(false);
        });

      } catch (error) {
        console.error('Error setting up listener:', error);
        setLoading(false);
        setRefreshing(false);
      }
    };

    setupListener();

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [refreshKey]);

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
  const handleOpenCustomerDetails = async (customer) => {
    console.log("------------------------- Customer Profile Rendering -------------------------")
    setSelectedCustomer(customer);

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

      setSelectedCustomer(prev => ({
        ...prev,
        designs: designs
      }));

    } catch (error) {
      console.error("Error fetching customer designs:", error);
    }
  };

  // --- ATOMIC BATCH DELETE ---
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      const customerId = deleteTarget.id;
      const customerPhone = deleteTarget.phone;
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const app = getApp();
      const db = getFirestore(app);
      const batch = writeBatch(db);

      const customerDocRef = doc(db, 'UsersData', uniquePhone, 'Customers', customerId);

      const subCollections = ['Designs'];
      for (const subColName of subCollections) {
        const subColRef = collection(db, 'UsersData', uniquePhone, 'Customers', customerId, subColName);
        const subDocsSnap = await getDocs(subColRef);

        subDocsSnap.docs.forEach((d) => {
          batch.delete(d.ref);
        });
      }

      batch.delete(customerDocRef);

      if (customerPhone) {
        const placeOrderDocRef = doc(db, 'UsersData', uniquePhone, 'PlaceOrders', customerPhone);
        batch.delete(placeOrderDocRef);
      }

      await batch.commit();

      setDeleteTarget(null);
    } catch (error) {
      console.error('Error deleting customer:', error);
      alert('Failed to delete customer. Please try again.');
    }
  };

  // --- RENDER ITEM ---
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
  ), [colors, isDark]);

  // --- MAIN RENDER ---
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.subText }]}>No customers found</Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        onPress={() => {
          setEditingCustomer(null);
          setFormVisible(true);
        }}
        style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}>
        <Image source={icons.add} style={{ width: 24, height: 24, tintColor: '#FFF' }} />
      </TouchableOpacity>

      {/* --- CUSTOM DETAILS MODAL (Updated to Bottom Sheet) --- */}
      <Modal
        visible={!!selectedCustomer}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedCustomer(null)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setSelectedCustomer(null)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg }]}>

            {/* Header */}
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Customer Profile</Text>
              <TouchableOpacity onPress={() => setSelectedCustomer(null)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Content */}
            {selectedCustomer && (
              <View style={{ alignItems: 'center' }}>
                <TouchableOpacity onPress={() => setShowImage(true)}>
                  <Image
                    source={selectedCustomer.image ? { uri: selectedCustomer.image } : icons.profile}
                    style={[styles.modalAvatar, { borderColor: colors.border }]}
                  />
                </TouchableOpacity>
                <Text style={[styles.modalName, { color: colors.text }]}>{selectedCustomer.name}</Text>
                <Text style={[styles.modalPhone, { color: colors.primary }]}>{selectedCustomer.phone}</Text>

                <View style={[styles.infoBox, { backgroundColor: colors.inputBg }]}>
                  <Text style={[styles.infoLabel, { color: colors.subText }]}>Address</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {selectedCustomer.address || 'N/A'}
                  </Text>
                </View>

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
                      setEditingCustomer(cust);
                      setFormVisible(true);
                    }}>
                    <Text style={styles.actionButtonText}>Edit Profile</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* --- ADD/EDIT CUSTOMER MODAL --- */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setFormVisible(false)} activeOpacity={1} />
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.modalBg, height: '90%', maxHeight: '90%' }]}>
            <View style={styles.dragIndicator} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                {editingCustomer ? 'Edit Customer' : 'New Customer'}
              </Text>
              <TouchableOpacity onPress={() => setFormVisible(false)}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>
            <AddCustomerView
              onBack={() => setFormVisible(false)}
              initialCustomer={editingCustomer}
              navigation={navigation}
              isModal={true}
            />
          </View>
        </View>
      </Modal>

      {/* --- CUSTOM DELETE MODAL (Updated to Alert Style) --- */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}>
        <View style={[styles.modalOverlay, { paddingLeft: 30 }]}>
          <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.danger + '20' }]}>
              <Text style={{ fontSize: 32 }}>⚠️</Text>
            </View>
            <Text style={[styles.alertTitle, { color: colors.text }]}>Delete Customer</Text>
            <Text style={[styles.alertMessage, { color: colors.subText }]}>
              Are you sure you want to delete {deleteTarget?.name}? This action cannot be undone.
            </Text>

            <View style={styles.alertActionRow}>
              <TouchableOpacity
                style={[styles.alertButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 10 }]}
                onPress={() => setDeleteTarget(null)}>
                <Text style={[styles.alertButtonText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.alertButton, { backgroundColor: colors.danger, flex: 1 }]}
                onPress={confirmDelete}>
                <Text style={[styles.alertButtonText, { color: '#FFF' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <ImageViewerModal
        visible={showImage}
        imageUri={selectedCustomer?.image}
        onClose={() => setShowImage(false)}
      />
    </SafeAreaView>
  );
};

// --- STYLES FOR CUSTOMER LIST ---
const styles = StyleSheet.create({ // Updated to match CompleteOrder.js styles
  container: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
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
  emptyContainer: {
    alignItems: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
  },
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
  // --- MODAL & ALERT STYLES (From CompleteOrder.js) ---
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalBackdrop: {
    flex: 1,
  },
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
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  // Alert Styles
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    marginBottom: 'auto',
    marginTop: 'auto',
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  alertTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  alertMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
    opacity: 0.8,
  },
  alertActionRow: {
    flexDirection: 'row',
    width: '100%',
  },
  alertButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  // Content Styles for Profile Modal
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
});

// --- STYLES FOR ADD/EDIT FORM ---
const formStyles = StyleSheet.create({
  scrollContent: { padding: 16, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 50, borderBottomWidth: 1 },
  backBtn: { padding: 8 },
  backText: { fontSize: 16 },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  card: { borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, elevation: 2 },
  cardTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  row: { flexDirection: 'row', gap: 16 },
  flex1: { flex: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { height: 44, borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, fontSize: 15, marginBottom: 4 },
  textArea: { height: 80, borderRadius: 8, borderWidth: 1, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  imagePicker: { width: 90, height: 90, borderRadius: 45, borderWidth: 1, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  mBox: { width: '48%', borderRadius: 8, borderWidth: 1, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mIconContainer: { alignItems: 'center', width: 40 },
  mIcon: { width: 50, height: 50, marginBottom: 4, },
  mLabel: { fontSize: 10, textAlign: 'center' },
  mInputGroup: { flex: 1, flexDirection: 'row', gap: 4 },
  mInputMain: { flex: 1, height: 40, borderRadius: 6, borderWidth: 1, textAlign: 'center', fontSize: 16, fontWeight: 'bold', marginTop: 15 },
  mInputStack: { width: 30, alignItems: 'center', justifyContent: 'center' },
  mInputSmall: { width: '100%', height: 35, borderRadius: 4, borderWidth: 1, textAlign: 'center', fontSize: 10 },
  mDivider: { width: 20, height: 1, marginVertical: 1 },
  sectionToggle: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  featuresContainer: { marginTop: 8 },
  designBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  designText: { fontSize: 12, fontWeight: '600' },
  primaryBtn: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  modalItem: { paddingVertical: 14, borderBottomWidth: 1 },
  featureGroup: { marginBottom: 16 },
  groupHeader: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, marginBottom: 8, borderLeftWidth: 4, justifyContent: 'center' },
  groupTitle: { fontSize: 16, fontWeight: '700' },
  optionsContainer: { paddingLeft: 4, paddingBottom: 4 },
  optionCard: { width: 100, height: 100, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, marginRight: 10, padding: 8 },
  optionText: { fontSize: 12, textAlign: 'center', fontWeight: '500', marginTop: 4 },
  // --- MODAL & ALERT STYLES (Duplicated for Form View) ---
  modalOverlay: {
    flex: 1,
    //alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalOverlaySuccess: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalBackdrop: {
    flex: 1,
  },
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
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  alertContent: {
    width: width * 0.85,
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    marginBottom: 'auto',
    marginTop: 'auto',
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  alertTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  alertMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
    opacity: 0.8,
  },
  alertButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});

export default Customer;