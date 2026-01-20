import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  FlatList,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { getApp } from '@react-native-firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocFromCache,
  getDocFromServer,
  getDocsFromCache,
  getDocsFromServer,
} from '@react-native-firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import normalizePhone from '../Components/normalizePhone';
import AppIcons from '../Components/AppIcons';
import uploadImageToSupabase from '../Supabase/uploadImageToSupabase';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

// --- LOGGER ---
const Logger = {
  info: (msg, data) => console.log(`[INFO] ${msg}`, data || ''),
  error: (msg, error) => console.error(`[ERROR] ${msg}`, error || ''),
};

// --- ICONS MAPPING ---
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

// --- CUSTOM MODAL FOR FEEDBACK ---
const FeedbackModal = ({ visible, title, message, type, onClose }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const bgColor = isDark ? '#1E1E1E' : '#FFFFFF';
  const textColor = isDark ? '#FFFFFF' : '#1A1A1A';
  
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { backgroundColor: bgColor }]}>
          <Text style={[styles.modalTitle, { color: type === 'error' ? '#FF3B30' : textColor }]}>
            {title}
          </Text>
          <Text style={[styles.modalMessage, { color: isDark ? '#A1A1A1' : '#6E7A8A' }]}>
            {message}
          </Text>
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 20 }]} onPress={onClose}>
            <Text style={styles.primaryBtnText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const AddCustomer = ({ navigation, route }) => {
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
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState('');
  const [newFieldName, setNewFieldName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(iconList[0]);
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
      if (route?.params?.customer) {
        await loadCustomerForEdit(route.params.customer);
      } else {
        await loadDefaultTemplate();
      }
    };
    init();
  }, [route?.params?.customer]);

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
      if (result?.publicUrl) {
        setImage(result.publicUrl);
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
    //if (!image.trim()) newErrors.image = 'Image is required';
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
      setTimeout(() => navigation.goBack(), 1500);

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
      
      // Logic: Try to find this design for this customer first, else fallback to template
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      const formattedPhone = normalizePhone(phone);
      const app = getApp();
      const db = getFirestore(app);

      // Check Customer's existing design
      const designRef = doc(db, 'UsersData', tailorPhone, 'Customers', formattedPhone, 'Designs', designName);
      const designSnap = await getDocSmart(designRef);

      let dataToLoad = null;

      if (designSnap.exists()) {
        dataToLoad = designSnap.data();
      } else {
        // Fallback to Template
        const foundTemplate = designTypeData.find(t => t.name === designName);
        if (foundTemplate) dataToLoad = foundTemplate;
      }

      if (dataToLoad) {
        setDesignTypeName(designName);
        setupMeasurements(dataToLoad.measurements || [], !!designSnap.exists()); // Only keep values if it came from customer record
        setupGarmentFeatures(dataToLoad.garmentFeatures || [], !!designSnap.exists());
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
      <View key={idx} style={[styles.mBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.mIconContainer}>
          <AppIcons name={input.image?.name} style={styles.mIcon} />
          <Text numberOfLines={1} style={[styles.mLabel, { color: colors.subText }]}>{input.placeholder}</Text>
        </View>
        <View style={styles.mInputGroup}>
           {/* X Value */}
           <TextInput
             ref={(el) => (inputRefs.current[`${idx}_x`] = el)}
             style={[styles.mInputMain, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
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
           <View style={styles.mInputStack}>
              <TextInput
                ref={(el) => (inputRefs.current[`${idx}_y`] = el)}
                style={[styles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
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
              <View style={[styles.mDivider, { backgroundColor: colors.text }]} />
              <TextInput
                ref={(el) => (inputRefs.current[`${idx}_z`] = el)}
                style={[styles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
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

  const renderGarmentFeatures = () => {
    const groupedFeatures = getGroupedFeatures();

    return groupedFeatures.map((group, gIdx) => (
      <View key={`group_${gIdx}`} style={styles.featureGroup}>
         {/* Section Header */}
         <View style={[styles.groupHeader, { backgroundColor: colors.highlight, borderLeftColor: colors.primary }]}>
            <Text style={[styles.groupTitle, { color: colors.text }]}>{group.label}</Text>
         </View>

         {/* Horizontal Options */}
         <ScrollView 
           horizontal 
           showsHorizontalScrollIndicator={false} 
           contentContainerStyle={styles.optionsContainer}
         >
            {group.options.map((opt, oIdx) => {
               const isSelected = step2Options[group.label] === opt.key;
               return (
                 <TouchableOpacity
                   key={`opt_${oIdx}`}
                   onPress={() => setStep2Options(p => ({ ...p, [group.label]: opt.key }))}
                   style={[
                     styles.optionCard, 
                     { 
                       backgroundColor: colors.card, 
                       borderColor: isSelected ? colors.primary : colors.border,
                       borderWidth: isSelected ? 2 : 1
                     }
                   ]}
                 >
                    <AppIcons name={opt.image?.name} size={55} style={{ tintColor: colors.text, marginBottom: 8 }} />
                    <Text style={[styles.optionText, { color: colors.text }]} numberOfLines={2}>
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
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      
     

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          
          {/* CUSTOMER CARD */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Customer Details</Text>
            <View style={styles.row}>
               <View style={styles.flex1}>
                 <Text style={[styles.label, { color: colors.text }]}>Name</Text>
                 <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: errors.name ? colors.danger : colors.border, color: colors.text }]}
                    value={name}
                    onChangeText={setName}
                    placeholder="Enter Name"
                    placeholderTextColor={colors.placeholder}
                 />
                 <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Phone</Text>
                 <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: errors.phone ? colors.danger : colors.border, color: colors.text }]}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="03XXXXXXXXX"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="phone-pad"
                 />
               </View>
               
               <TouchableOpacity onPress={pickImage} style={[styles.imagePicker, { backgroundColor: colors.highlight, borderColor: errors.image ? colors.danger : colors.border }]}>
                  {image ? <Image source={{ uri: image }} style={styles.avatarImg} /> : <Text style={{ fontSize: 24 }}>📷</Text>}
               </TouchableOpacity>
            </View>
            
            <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Address</Text>
            <TextInput
              style={[styles.textArea, { backgroundColor: colors.inputBg, borderColor: errors.address ? colors.danger : colors.border, color: colors.text }]}
              value={address}
              onChangeText={setAddress}
              placeholder="Enter full address"
              placeholderTextColor={colors.placeholder}
              multiline
            />
          </View>

          {/* ORDER CARD */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
               <Text style={[styles.cardTitle, { color: colors.text }]}>Order Details</Text>
               <TouchableOpacity onPress={handleDesignTypeFetch} style={[styles.designBadge, { backgroundColor: colors.highlight }]}>
                  <Text style={[styles.designText, { color: colors.primary }]}>{designTypeName} ✎</Text>
               </TouchableOpacity>
            </View>

            {/* MEASUREMENTS TOGGLE */}
            <TouchableOpacity onPress={() => setExpandStep1(!expandStep1)} style={[styles.sectionToggle, { borderBottomColor: colors.divider }]}>
               <Text style={[styles.sectionTitle, { color: colors.text }]}>Measurements</Text>
               <Text style={{ color: colors.subText }}>{expandStep1 ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            
            {expandStep1 && (
               <View style={styles.gridContainer}>
                 {measurementFields.map(renderMeasurementInput)}
               </View>
            )}

            {/* GARMENT FEATURES TOGGLE */}
            <TouchableOpacity onPress={() => setExpandStep2(!expandStep2)} style={[styles.sectionToggle, { borderBottomColor: colors.divider, marginTop: 10 }]}>
               <Text style={[styles.sectionTitle, { color: colors.text }]}>Garment Features</Text>
               <Text style={{ color: colors.subText }}>{expandStep2 ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {expandStep2 && (
              <View style={styles.featuresContainer}>
                {renderGarmentFeatures()}
              </View>
            )}
            
            <TouchableOpacity 
              style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 20 }]}
              onPress={handleAddOrUpdate}
              disabled={loading}
            >
               {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>{isEdit ? 'Update Order' : 'Save Order'}</Text>}
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* --- DESIGN TYPE MODAL --- */}
      <Modal visible={measurementDesign} transparent animationType="fade" onRequestClose={() => setMeasurementDesign(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setMeasurementDesign(false)}>
           <View style={[styles.modalContainer, { backgroundColor: colors.modalBg }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Select Design</Text>
              <FlatList
                data={designTypeData}
                keyExtractor={(item) => item.name}
                renderItem={({ item }) => (
                   <TouchableOpacity 
                     style={[styles.modalItem, { borderBottomColor: colors.divider }]}
                     onPress={() => handleTemplateSelection(item.name)}
                   >
                     <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
                   </TouchableOpacity>
                )}
              />
           </View>
        </TouchableOpacity>
      </Modal>

      {/* --- FEEDBACK MODAL --- */}
      <FeedbackModal 
        visible={feedback.visible} 
        title={feedback.title} 
        message={feedback.message} 
        type={feedback.type} 
        onClose={() => setFeedback({ ...feedback, visible: false })}
      />

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  
  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 50, borderBottomWidth: 1 },
  backBtn: { padding: 8 },
  backText: { fontSize: 16 },
  headerTitle: { fontSize: 18, fontWeight: '600' },

  // Cards
  card: { borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, elevation: 2 },
  cardTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  
  // Inputs
  row: { flexDirection: 'row', gap: 16 },
  flex1: { flex: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { height: 44, borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, fontSize: 15, marginBottom: 4 },
  textArea: { height: 80, borderRadius: 8, borderWidth: 1, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  
  // Image Picker
  imagePicker: { width: 90, height: 90, borderRadius: 45, borderWidth: 1, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%', resizeMode: 'cover' },

  // Measurements Grid
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  mBox: { width: '48%', borderRadius: 8, borderWidth: 1, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mIconContainer: { alignItems: 'center', width: 40 },
  mIcon: { width: 50, height: 50, marginBottom: 4, },
  mLabel: { fontSize: 10, textAlign: 'center' },
  mInputGroup: { flex: 1, flexDirection: 'row', gap: 4 },
  mInputMain: { flex: 1, height: 40, borderRadius: 6, borderWidth: 1, textAlign: 'center', fontSize: 16, fontWeight: 'bold' ,marginTop:15},
  mInputStack: { width: 30, alignItems: 'center', justifyContent: 'center' },
  mInputSmall: { width: '100%', height: 35, borderRadius: 4, borderWidth: 1, textAlign: 'center', fontSize: 10 },
  mDivider: { width: 20, height: 1, marginVertical: 1 },

  // Features
  sectionToggle: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  featuresContainer: { marginTop: 8 },
  featureSectionTitle: { fontSize: 14, fontWeight: 'bold', marginTop: 12, marginBottom: 8 },
  featureRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, borderWidth: 1, marginBottom: 6 },
  featureIcon: { width: 30, height: 30, resizeMode: 'contain' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  designBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  designText: { fontSize: 12, fontWeight: '600' },

  // Buttons
  primaryBtn: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContainer: { width: '100%', maxWidth: 400, borderRadius: 16, padding: 20, elevation: 5 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  modalMessage: { fontSize: 16, marginBottom: 20 },
  modalItem: { paddingVertical: 14, borderBottomWidth: 1 },

  // New Feature Styles
  featureGroup: { marginBottom: 16 },
  groupHeader: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, marginBottom: 8, borderLeftWidth: 4, justifyContent: 'center' },
  groupTitle: { fontSize: 16, fontWeight: '700' },
  optionsContainer: { paddingLeft: 4, paddingBottom: 4 },
  optionCard: { width: 100, height: 100, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, marginRight: 10, padding: 8 },
  optionText: { fontSize: 12, textAlign: 'center', fontWeight: '500', marginTop: 4 },
});

export default AddCustomer;