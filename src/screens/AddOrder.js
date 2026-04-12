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
import { getCustomers, createCustomer, createOrder, updateOrder, saveDesign, getCosts, getTemplates } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { getUserSession } from '../Components/getUserSession';
import normalizePhone from '../Components/normalizePhone';
import formatDateTime from '../Components/formateDateTime';
import AppIcons from '../Components/AppIcons';
import SendPushNotification from '../Components/SendPushNotification';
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

// --- CUSTOM MODAL FOR FEEDBACK (Refactored to match ReportProblem.js) ---
const FeedbackModal = ({ visible, title, message, type, onClose, onConfirm, colors }) => {
  if (!visible) return null;

  // Fallback colors if not provided
  const primaryColor = colors?.primary || '#007AFF';
  const dangerColor = colors?.danger || '#FF3B30';
  const successColor = colors?.success || '#34C759';
  const modalBg = colors?.modalBg || '#FFFFFF';
  const textColor = colors?.text || '#1A1A1A';
  const subTextColor = colors?.subText || '#6E7A8A';
  const inputBg = colors?.inputBg || '#F9FAFB';

  const isError = type === 'error';
  const isConfirm = type === 'confirm';
  const isSuccess = type === 'success';

  let icon = 'ℹ️';
  let iconBg = primaryColor + '20';
  if (isError) { icon = '⚠️'; iconBg = dangerColor + '20'; }
  else if (isConfirm) { icon = '⚠️'; iconBg = dangerColor + '20'; }
  else if (isSuccess) { icon = '✅'; iconBg = successColor + '20'; }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.alertContent, { backgroundColor: modalBg }]}>
          <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
            <Text style={{ fontSize: 32 }}>{icon}</Text>
          </View>

          <Text style={[styles.modalTitle, { color: textColor }]}>
            {title}
          </Text>
          <Text style={[styles.modalMessage, { color: subTextColor }]}>
            {message}
          </Text>

          {onConfirm ? (
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: inputBg, flex: 1, marginRight: 8 }]}
                onPress={onClose}
              >
                <Text style={[styles.modalButtonText, { color: textColor }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: dangerColor, flex: 1, marginLeft: 8 }]}
                onPress={onConfirm}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Confirm</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: primaryColor, width: '100%' }]}
              onPress={onClose}
            >
              <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Okay</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const AddOrder = ({ navigation, route }) => {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  // --- STATE --- //
  const [loading, setLoading] = useState(false);
  const [image, setImage] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState({});

  // Measurements & Features
  const [measurementFields, setMeasurementFields] = useState([]);
  const [step2Items, setStep2Items] = useState([]);
  const [step2Options, setStep2Options] = useState({});

  // Order Specifics
  const [clothType, setClothType] = useState('');
  const [clothColor, setClothColor] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [orderTypeTop, setOrderTypeTop] = useState('Normal');
  const [orderTypeBottom, setOrderTypeBottom] = useState(null);
  const [costList, setCostList] = useState([]);

  // Urgent Date Picker State
  const [urgentDate, setUrgentDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerMode, setDatePickerMode] = useState('date');

  // Design Template
  const [designTypeName, setDesignTypeName] = useState(t('selectDesignPlaceholder'));
  const [designTypeData, setDesignTypeData] = useState([]);
  const [showDesignModal, setShowDesignModal] = useState(false);

  // Multiple Items State
  const [orderItems, setOrderItems] = useState([]);

  // UI Toggles
  const [expandStep1, setExpandStep1] = useState(true);
  const [expandStep2, setExpandStep2] = useState(false);
  const [expandStep3, setExpandStep3] = useState(false);

  // Edit Mode
  const [isUpdate, setIsUpdate] = useState(false);
  const [orderId4Update, setOrderID4Update] = useState(null);

  // Feedback
  const [feedback, setFeedback] = useState({ visible: false, title: '', message: '', type: 'info', onConfirm: null });

  const fromCustomerScreen = route?.params?.fromCustomerScreen;

  // Refs for measurement inputs to handle auto-focus
  const inputRefs = useRef({});

  // --- HELPERS: DATA FETCHING --- //
  const getDocSmart = async (docRef) => {
    try {
      return await getDocFromCache(docRef);
    } catch (e) {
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

  // --- INITIALIZATION --- //

  // Reset all form states to default
  const resetForm = () => {
    setLoading(false);
    setImage('');
    setName('');
    setPhone('');
    setAddress('');
    setErrors({});

    setMeasurementFields([]);
    setStep2Items([]);
    setStep2Options({});

    setClothType('');
    setClothColor('');
    setAdditionalInstructions('');
    setOrderTypeTop('Normal');
    setOrderTypeBottom(null); // Will be set to default in init if costList exists

    setUrgentDate(new Date());
    setShowDatePicker(false);

    setDesignTypeName('Select Design');
    setOrderItems([]);

    setExpandStep1(true);
    setExpandStep2(false);
    setExpandStep3(false);

    setIsUpdate(false);
    setOrderID4Update(null);
    setFeedback({ visible: false, title: '', message: '', type: 'info', onConfirm: null });

    inputRefs.current = {};
  };

  useFocusEffect(
    useCallback(() => {
      const init = async () => {
        // 1. Reset State on Focus
        resetForm();

        // 2. Fetch Data
        const [costs] = await Promise.all([
          fetchCostList(),
          fetchTemplates()
        ]);

        // 3. Set Default Cost Type if available
        if (costs && costs.length > 0) {
          setOrderTypeBottom(costs[0].type);
        }

        // 4. Handle Navigation Params (Edit or Pre-fill)
        if (route?.params?.customer) {
          loadCustomerData(route.params.customer);
        } else if (route?.params?.orderDetails) {
          loadOrderForUpdate(route.params.orderDetails);
        }
      };
      init();

      return () => {
        // Cleanup on unmount/blur if needed
      };
    }, [route?.params])
  );

  const fetchCostList = async () => {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return [];

      const { data } = await getCosts(uniquePhone);
      const costs = data || [];

      costs.sort((a, b) => {
        const typeA = (a.type || '').toString().toLowerCase();
        const typeB = (b.type || '').toString().toLowerCase();
        return typeA.localeCompare(typeB);
      });

      setCostList(costs);
      return costs;
    } catch (e) {
      Logger.error('Fetch CostList', e);
      return [];
    }
  };

  const fetchTemplates = async () => {
    try {
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      const { data } = await getTemplates(uniquePhone);
      
      // Assumes DB has 'name' or 'design_type'
      const templates = (data || []).map(d => ({ name: d.name || d.design_type || 'Template', ...d }));
      
      setDesignTypeData(templates);
      return templates;
    } catch (e) {
      Logger.error('Fetch Templates', e);
      return [];
    }
  };

  const loadCustomerData = (c) => {
    setName(c.name || '');
    setPhone(normalizePhone(c.phone || ''));
    setAddress(c.address || '');
    setImage(c.image || '');

    if (c.designs && c.designs.length > 0) {
      const firstDesign = c.designs[0];
      setDesignTypeName(firstDesign.designType);
      loadDesignSchema(firstDesign);
    }
  };

  const loadOrderForUpdate = (data) => {
    setIsUpdate(true);
    setName(data.name || '');
    setPhone(data.phone || '');
    setAddress(data.address || '');
    setImage(data.image || '');
    setOrderID4Update(data.order.id);

    const order = data.order;
    setClothColor(order.color || '');
    setClothType(order.clothType || '');
    setOrderTypeTop(order.orderType || 'Normal');
    setOrderTypeBottom(order.orderTypeBottom || null);
    setAdditionalInstructions(order.additionalInstructions || '');

    if (order.orderType === 'Urgent' && order.completeAt) {
      const date = order.completeAt.toDate ? order.completeAt.toDate() : new Date(order.completeAt);
      setUrgentDate(date);
    }

    if (order.design) {
      setDesignTypeName(order.design.designType || 'Custom');
      loadDesignSchema(order.design, true);
    }
  };

  const loadDesignSchema = (designData, isEdit = false) => {
    // Measurements
    if (Array.isArray(designData.measurements)) {
      const fields = designData.measurements.map(m => ({
        placeholder: m.fieldName || '',
        image: iconList.find(icon => icon.name === m.iconName) || iconList[0],
        x: m.x || '',
        y: m.y || '',
        z: m.z || '',
      }));
      setMeasurementFields(fields);
    }

    // Garment Features
    if (Array.isArray(designData.garmentFeatures)) {
      let items = [];
      let optionsMap = {};

      designData.garmentFeatures.forEach(section => {
        items.push({ type: 'section', label: section.section });
        (section.options || []).forEach((opt, idx) => {
          const key = `option_${section.section}_${idx}`;
          items.push({
            type: 'option',
            label: opt.name,
            key,
            image: iconList.find(icon => icon.name === opt.iconName) || iconList[0],
          });
          // If loading existing data, check selection
          if (section.option && section.option.name === opt.name) {
            optionsMap[section.section] = key;
          }
        });
      });
      setStep2Items(items);
      if (isEdit || Object.keys(optionsMap).length > 0) {
        setStep2Options(optionsMap);
      }
    }
  };

  // --- ACTIONS --- //
  const handleDesignSelection = async (designName) => {
    setDesignTypeName(designName);
    setShowDesignModal(false);

    // Logic: Try to find user's saved design first, else template
    // Simplified for performance: Just check local templates first
    const foundTemplate = designTypeData.find(t => t.name === designName);
    if (foundTemplate) {
      loadDesignSchema(foundTemplate);
    } else {
      // If not in templates, maybe check server (omitted for speed unless necessary)
      showFeedback('Info', 'Template loaded from basic config.', 'info');
    }
  };

  const pickImage = async () => {
    if (!phone) {
      showFeedback(t('phoneRequired'), t('phoneRequired'), 'error');
      return;
    }
    try {
      const result = await uploadImageToSupabase(phone, 'CustomerImages');
      if (result?.publicUrl) setImage(result.publicUrl);
    } catch (e) {
      showFeedback('Error', 'Image upload failed', 'error');
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!name.trim()) newErrors.name = t('fullName') + ' ' + t('is_required');
    if (!phone.trim()) newErrors.phone = t('phoneNumber') + ' ' + t('is_required');
    if (!address.trim()) newErrors.address = t('address') + ' ' + t('is_required');
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const extractDesignData = () => {
    // Measurements
    const measurementRows = measurementFields.map(row => ({
      fieldName: row.placeholder,
      iconName: row.image?.name || '',
      x: row.x || '',
      y: row.y || '',
      z: row.z || '',
    }));

    // Garment Features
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

    return { measurements: measurementRows, garmentFeatures };
  };

  const handlePrioritySelect = (type) => {
    if (type === 'Normal') {
      setOrderTypeTop('Normal');
    } else {
      // Urgent
      if (Platform.OS === 'ios') {
        setDatePickerMode('datetime');
      } else {
        setDatePickerMode('date');
      }
      setShowDatePicker(true);
    }
  };

  const onDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      if (event.type === 'dismissed') {
        setShowDatePicker(false);
        return;
      }
      const currentDate = selectedDate || urgentDate;
      setShowDatePicker(false);
      setUrgentDate(currentDate);

      if (datePickerMode === 'date') {
        setDatePickerMode('time');
        setTimeout(() => setShowDatePicker(true), 100);
      } else {
        setOrderTypeTop('Urgent');
      }
    } else {
      // iOS
      const currentDate = selectedDate || urgentDate;
      setUrgentDate(currentDate);
    }
  };

  const handleAddAnotherItem = () => {
    if (!validateForm()) return;

    const designData = extractDesignData();
    if (designData.garmentFeatures.length === 0) {
      showFeedback(t('validation'), t('selectGarmentFeature'), 'error');
      return;
    }

    const newItem = {
      designType: designTypeName,
      orderType: orderTypeTop,
      orderTypeBottom: orderTypeBottom,
      color: clothColor,
      clothType,
      additionalInstructions,
      measurements: measurementFields,
      garmentFeatures: designData.garmentFeatures,
      completeAt: orderTypeTop === 'Urgent' ? urgentDate : 0,
    };

    setOrderItems([...orderItems, newItem]);

    // Reset Fields
    setClothType('');
    setClothColor('');
    setAdditionalInstructions('');
    setOrderTypeTop('Normal');
    if (costList.length > 0) setOrderTypeBottom(costList[0].type);

    setMeasurementFields([]);
    setStep2Items([]);
    setStep2Options({});
    setDesignTypeName('Select Design');

    setExpandStep1(true);
    setExpandStep2(false);
    setExpandStep3(false);

    inputRefs.current = {};

    showFeedback(t('success'), t('itemAddedToCart'), 'success');
  };

  const handlePlaceOrUpdateOrder = async () => {
    if (!validateForm()) return;
    setLoading(true);
    try {
      const session = await getUserSession();
      const tailorPhone = session?.phone;
      if (!tailorPhone) throw new Error('No Session');

      const customerPhone = normalizePhone(phone);
      
      // 1. Ensure Customer Exists
      const { data: existingCustomers } = await getCustomers(tailorPhone);
      const exists = existingCustomers.find(c => c.phone === customerPhone);
      
      let customerId = exists ? exists.id : null;

      if (!exists) {
        const { id } = await createCustomer({
          tailor_phone: tailorPhone,
          name,
          phone: customerPhone,
          address,
          image_url: image
        });
        customerId = id;
      }

      // 2. Prepare Current Item
      const currentDesignData = extractDesignData();
      const currentItem = {
        tailor_phone: tailorPhone,
        customer_phone: customerPhone,
        customer_name: name,
        customer_address: address,
        customer_image: image,
        design_type: designTypeName,
        cloth_type: clothType,
        color: clothColor,
        measurements: currentDesignData.measurements,
        garment_features: currentDesignData.garmentFeatures,
        additional_instructions: additionalInstructions,
        order_type_top: orderTypeTop,
        order_type_bottom: orderTypeBottom,
        is_urgent: orderTypeTop === 'Urgent' ? 1 : 0,
        amount: 0,
        paid_advance: 0,
        amount_status: 'Unpaid',
        status: 'pending',
        complete_date: orderTypeTop === 'Urgent' ? urgentDate.toISOString() : null,
      };

      // 3 & 4. Save to Database
      if (isUpdate && orderId4Update) {
        await updateOrder(orderId4Update, currentItem);
      } else {
        const pendingItems = orderItems.map(item => ({
          tailor_phone: tailorPhone,
          customer_phone: customerPhone,
          customer_name: name,
          customer_address: address,
          customer_image: image,
          design_type: item.designType,
          cloth_type: item.clothType,
          color: item.color,
          measurements: item.measurements.map(m => ({
            fieldName: m.placeholder, iconName: m.image?.name || '', x: m.x, y: m.y, z: m.z
          })),
          garment_features: item.garmentFeatures,
          additional_instructions: item.additionalInstructions,
          order_type_top: item.orderType,
          order_type_bottom: item.orderTypeBottom,
          is_urgent: item.orderType === 'Urgent' ? 1 : 0,
          amount: 0,
          paid_advance: 0,
          amount_status: 'Unpaid',
          status: 'pending',
          complete_date: item.orderType === 'Urgent' && item.completeAt ? new Date(item.completeAt).toISOString() : null,
        }));

        if (measurementFields.length > 0) {
          pendingItems.push(currentItem);
        }

        if (pendingItems.length === 0) {
          showFeedback(t('error'), t('noItemsToPlace'), 'error');
          setLoading(false);
          return;
        }

        for (const order of pendingItems) {
          await createOrder(order);
        }
      }

      // 5. Save Design Preferences for future usage
      await saveDesign({
        customer_id: customerId,
        design_type: designTypeName,
        measurements: currentDesignData.measurements,
        garment_features: currentDesignData.garmentFeatures
      });

      // 6. Notify & Exit
      SendPushNotification(phone, t('appName'), isUpdate ? t('updateOrder') : t('orderPlaced'), { type: 'message' });
      showFeedback(t('success'), isUpdate ? t('success') : t('success'), 'success');
      setTimeout(() => navigation.navigate('Pending'), 1500);

    } catch (e) {
      Logger.error('Place Order Error', e);
      showFeedback(t('error'), t('error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const showFeedback = (title, message, type, onConfirm = null) => {
    setFeedback({ visible: true, title, message, type, onConfirm });
  };

  // --- RENDERERS --- //
  const handleMeasurementChange = (index, field, value, maxLength, nextField) => {
    const text = value.replace(/[^0-9]/g, '');
    setMeasurementFields(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: text };
      return updated;
    });
    if (text.length === maxLength && nextField) {
      inputRefs.current[`${index}_${nextField}`]?.focus();
    }
  };

  const renderMeasurementInput = (input, idx) => (
    <View key={idx} style={[styles.mBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.mIconContainer}>
        <AppIcons name={input.image?.name} style={styles.mIcon} />
        <Text numberOfLines={1} style={[styles.mLabel, { color: colors.subText }]}>{input.placeholder}</Text>
      </View>
      <View style={styles.mInputGroup}>
        <TextInput
          ref={(el) => (inputRefs.current[`${idx}_x`] = el)}
          style={[styles.mInputMain, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
          placeholder="00"
          placeholderTextColor={colors.placeholder}
          keyboardType="number-pad"
          maxLength={2}
          value={input.x}
          onChangeText={(v) => handleMeasurementChange(idx, 'x', v, 2, 'y')}
        />
        <View style={styles.mInputStack}>
          <TextInput
            ref={(el) => (inputRefs.current[`${idx}_y`] = el)}
            style={[styles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
            keyboardType="number-pad"
            placeholderTextColor={colors.placeholder}
            placeholder='0'
            maxLength={1}
            value={input.y}
            onChangeText={(v) => handleMeasurementChange(idx, 'y', v, 1, 'z')}
          />
          <View style={[styles.mDivider, { backgroundColor: colors.text }]} />
          <TextInput
            ref={(el) => (inputRefs.current[`${idx}_z`] = el)}
            style={[styles.mInputSmall, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
            keyboardType="number-pad"
            placeholderTextColor={colors.placeholder}
            placeholder='0'
            maxLength={1}
            value={input.z}
            onChangeText={(v) => handleMeasurementChange(idx, 'z', v, 1, null)}
          />
        </View>
      </View>
    </View>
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
            <Text style={{ color: colors.subText, padding: 10, fontStyle: 'italic' }}>{t('noOptions')}</Text>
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
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t('customerDetails')}</Text>
            <View style={styles.row}>
              <View style={styles.flex1}>
                <Text style={[styles.label, { color: colors.text }]}>{t('fullName')}</Text>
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
                  editable={!isUpdate}
                />
                {errors.phone && <Text style={styles.errorText}>{errors.phone}</Text>}
              </View>

              <TouchableOpacity onPress={pickImage} style={[styles.imagePicker, { backgroundColor: colors.highlight, borderColor: errors.image ? colors.danger : colors.border }]}>
                {image ? <Image source={{ uri: image }} style={styles.avatarImg} /> : <Text style={{ fontSize: 24, color: colors.subText }}>📷</Text>}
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
              <TouchableOpacity onPress={() => setShowDesignModal(true)} style={[styles.designBadge, { backgroundColor: colors.highlight }]}>
                <Text style={[styles.designText, { color: colors.primary }]}>{designTypeName} ✎</Text>
              </TouchableOpacity>
            </View>

            {/* Measurements */}
            <TouchableOpacity onPress={() => setExpandStep1(!expandStep1)} style={[styles.sectionToggle, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Measurements</Text>
              <Text style={{ color: colors.subText }}>{expandStep1 ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            {expandStep1 && (
              <View style={styles.gridContainer}>
                {measurementFields.map(renderMeasurementInput)}
              </View>
            )}

            {/* Garment Features */}
            <TouchableOpacity onPress={() => setExpandStep2(!expandStep2)} style={[styles.sectionToggle, { borderBottomColor: colors.divider, marginTop: 10 }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Garment Features</Text>
              <Text style={{ color: colors.subText }}>{expandStep2 ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            {expandStep2 && (
              <View style={styles.featuresContainer}>
                {renderGarmentFeatures()}
              </View>
            )}

            {/* Additional Info */}
            <TouchableOpacity onPress={() => setExpandStep3(!expandStep3)} style={[styles.sectionToggle, { borderBottomColor: colors.divider, marginTop: 10 }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Additional Info</Text>
              <Text style={{ color: colors.subText }}>{expandStep3 ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            {expandStep3 && (
              <View style={{ marginTop: 12 }}>
                <View style={styles.row}>
                  <View style={styles.flex1}>
                    <Text style={[styles.label, { color: colors.text }]}>Cloth Type</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                      value={clothType} onChangeText={setClothType} placeholder="Cotton, etc."
                      placeholderTextColor={colors.placeholder}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.label, { color: colors.text }]}>Color</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                      value={clothColor} onChangeText={setClothColor} placeholder="Blue, etc."
                      placeholderTextColor={colors.placeholder}
                    />
                  </View>
                </View>

                <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Instructions</Text>
                <TextInput
                  style={[styles.textArea, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text, height: 60 }]}
                  value={additionalInstructions} onChangeText={setAdditionalInstructions} placeholder="Additional notes..."
                  placeholderTextColor={colors.placeholder} multiline
                />

                {!fromCustomerScreen && (
                  <>
                    <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Priority</Text>
                    <View style={styles.row}>
                      {['Normal', 'Urgent'].map(t => (
                        <TouchableOpacity key={t}
                          onPress={() => handlePrioritySelect(t)}
                          style={[styles.typeBtn, {
                            backgroundColor: orderTypeTop === t ? colors.primary : colors.inputBg,
                            borderColor: orderTypeTop === t ? colors.primary : colors.border
                          }]}
                        >
                          <Text style={{ color: orderTypeTop === t ? '#FFF' : colors.text, fontWeight: '600' }}>{t}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {orderTypeTop === 'Urgent' && (
                      <Text style={{ color: colors.danger, marginTop: 6, textAlign: "center", fontSize: 13, fontWeight: '500' }}>
                        Deadline {urgentDate.toLocaleString()}
                      </Text>
                    )}

                    <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Cost Type</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {costList.map(c => (
                        <TouchableOpacity key={c.id}
                          onPress={() => setOrderTypeBottom(c.type)}
                          style={[styles.typeBtn, {
                            flex: 0,
                            width: '31%',
                            marginHorizontal: 0,
                            marginBottom: 8,
                            backgroundColor: orderTypeBottom === c.type ? colors.primary : colors.inputBg,
                            borderColor: orderTypeBottom === c.type ? colors.primary : colors.border
                          }]}
                        >
                          <Text style={{ color: orderTypeBottom === c.type ? '#FFF' : colors.text, fontSize: 12 }} numberOfLines={1}>{c.type}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
              </View>
            )}

            {/* ACTIONS */}
            <View style={styles.actionRow}>
              {!isUpdate && !fromCustomerScreen && (
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, marginRight: 10, borderColor: colors.primary, borderWidth: 1 }]} onPress={handleAddAnotherItem}>
                  <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>Add Another Item</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]} onPress={handlePlaceOrUpdateOrder} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>{isUpdate ? 'Update Order' : 'Place Order'}</Text>}
              </TouchableOpacity>
            </View>

          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* --- DESIGN MODAL (Refactored to Bottom Sheet) --- */}
      <Modal
        visible={showDesignModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDesignModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowDesignModal(false)} activeOpacity={1} />
          <View style={[styles.formModalContent, { backgroundColor: colors.modalBg }]}>
            <View style={styles.dragIndicator} />

            <View style={styles.formHeader}>
              <Text style={[styles.formTitle, { color: colors.text }]}>
                Select Design
              </Text>
              <TouchableOpacity onPress={() => setShowDesignModal(false)} style={styles.closeButton}>
                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={designTypeData}
              keyExtractor={(item) => item.name}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalItem, { borderBottomColor: colors.divider }]}
                  onPress={() => handleDesignSelection(item.name)}
                >
                  <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* --- DATE PICKER MODAL FOR IOS --- */}
      {showDatePicker && Platform.OS === 'ios' && (
        <Modal transparent animationType="fade" visible={showDatePicker} onRequestClose={() => setShowDatePicker(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.alertContent, { backgroundColor: colors.card, paddingBottom: 16 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 16 }]}>Select Completion Time</Text>
              <DateTimePicker
                value={urgentDate}
                mode="datetime"
                display="spinner"
                onChange={onDateChange}
                textColor={colors.text}
                style={{ width: '100%', height: 180 }}
              />
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.primary, width: '100%', marginTop: 16 }]}
                onPress={() => { setShowDatePicker(false); setOrderTypeTop('Urgent'); }}
              >
                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* --- DATE PICKER FOR ANDROID --- */}
      {showDatePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={urgentDate}
          mode={datePickerMode}
          display="default"
          onChange={onDateChange}
        />
      )}

      <FeedbackModal
        visible={feedback.visible}
        title={feedback.title}
        message={feedback.message}
        type={feedback.type}
        onConfirm={feedback.onConfirm}
        onClose={() => setFeedback({ ...feedback, visible: false })}
        colors={colors}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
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
  errorText: { color: '#FF3B30', fontSize: 12, marginTop: 2 },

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
  featureSectionTitle: { fontSize: 14, fontWeight: 'bold', marginTop: 12, marginBottom: 8 },
  featureRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, borderWidth: 1, marginBottom: 6 },
  featureIcon: { width: 30, height: 30, resizeMode: 'contain' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  designBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  designText: { fontSize: 12, fontWeight: '600' },

  typeBtn: { flex: 1, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, marginHorizontal: 2 },

  actionRow: { flexDirection: 'row', marginTop: 24, gap: 10 },
  primaryBtn: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  secondaryBtn: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontSize: 16, fontWeight: 'bold' },

  // --- MODAL STYLES (Refactored) ---
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalBackdrop: { flex: 1 },

  // Alert Modal Content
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
  iconCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  modalMessage: { fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22, opacity: 0.8 },
  modalActionRow: { flexDirection: 'row', width: '100%' },
  modalButton: { paddingVertical: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  modalButtonText: { fontSize: 16, fontWeight: '600' },

  // Form/Bottom Sheet Modal Content
  formModalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    minHeight: '50%',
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
  modalItem: { paddingVertical: 14, borderBottomWidth: 1 },

  // New Feature Styles
  featureGroup: { marginBottom: 16 },
  groupHeader: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, marginBottom: 8, borderLeftWidth: 4, justifyContent: 'center' },
  groupTitle: { fontSize: 16, fontWeight: '700' },
  optionsContainer: { paddingLeft: 4, paddingBottom: 4 },
  optionCard: { width: 100, height: 100, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, marginRight: 10, padding: 8 },
  optionText: { fontSize: 12, textAlign: 'center', fontWeight: '500', marginTop: 4 },
});

export default AddOrder;