import React, { useEffect, useState, useRef } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  View,
  Image,
  TouchableOpacity,
  Text,
  StyleSheet,
  Modal,
  FlatList,
  Animated,
  Platform,
  Dimensions,
} from 'react-native';
import CustomerDashboard from '../screens/CustomerDashboard';
import CustomerNotification from '../screens/CustomerNotification';
import CustomerProfile from '../screens/CustomerProfile';
import Tailors from '../screens/Tailors';
import AppIcons from '../Components/AppIcons';
import { getUserSession } from '../Components/getUserSession';
import { supabase } from '../Supabase/supabaseClient';
import { useTheme } from '../ContextAPI/ThemeProvider';

const Tab = createBottomTabNavigator();
const { width } = Dimensions.get('window');

const CustomerTabNavigator = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#bbbbbb' : '#777777',
    highlightCard: isDark ? '#1A2A3A' : '#E0F7FF',
    modalBg: isDark ? '#1E1E1E' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#eee',
    iconTint: '#1e90ff',
  };

  const [assignedTailors, setAssignedTailors] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [modalVisible, setModalVisible] = useState(false);
  const [totalUnread, setTotalUnread] = useState(0);
  const [session, setSession] = useState(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loadSession = async () => {
      const s = await getUserSession();
      setSession(s);
    };
    loadSession();
  }, []);

  useEffect(() => {
    if (!session?.phone) return;

    let chatChannel = null;

    const fetchTailors = async () => {
      try {
        const customerPhone = session.phone;

        // Find all tailors who have this customer
        const { data: customerRecords } = await supabase
          .from('customers')
          .select('tailor_phone')
          .eq('customer_phone', customerPhone);

        if (!customerRecords || customerRecords.length === 0) {
          setAssignedTailors([]);
          return;
        }

        const tailorPhones = customerRecords.map(r => r.tailor_phone);

        // Fetch tailor profiles
        const { data: tailorProfiles } = await supabase
          .from('profiles')
          .select('*')
          .in('phone', tailorPhones)
          .eq('role', 'Tailor');

        const assigned = (tailorProfiles || []).map(t => ({
          Name: t.name,
          Phone: t.phone,
          Image: t.image_url,
          phoneId: t.phone,
        }));

        setAssignedTailors(assigned);

        // Fetch unread counts for each tailor
        const fetchUnreadCounts = async () => {
          const counts = {};
          let total = 0;
          for (const tailor of assigned) {
            const chatId = [tailor.Phone, customerPhone].sort().join('_');
            const { count } = await supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .eq('chat_id', chatId)
              .eq('receiver', customerPhone)
              .eq('seen', false);
            const unread = count || 0;
            counts[tailor.Phone] = unread;
            total += unread;
          }
          setUnreadCounts(counts);
          setTotalUnread(total);
        };

        await fetchUnreadCounts();

        // Subscribe to real-time message changes
        chatChannel = supabase
          .channel('customer-chat-badges')
          .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'messages',
          }, () => {
            fetchUnreadCounts();
          })
          .subscribe();

      } catch (err) {
        console.log('Error fetching assigned tailors:', err);
      }
    };

    fetchTailors();

    return () => {
      if (chatChannel) supabase.removeChannel(chatChannel);
    };
  }, [session]);

  useEffect(() => {
    if (modalVisible) {
      Animated.spring(slideAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [modalVisible]);

  const openChat = async (tailor) => {
    if (!session?.phone) return;

    // Fetch current user's profile from Supabase
    const { data: userData } = await supabase
      .from('profiles')
      .select('phone, name, image_url')
      .eq('phone', session.phone)
      .single();

    const chatId = [session.phone, tailor.Phone].sort().join('_');

    navigation.navigate('ChatScreen', {
      chatId,
      receiverPhone: tailor.Phone,
      receiverName: tailor.Name,
      receiverImage: tailor.Image,
      senderPhone: userData?.phone || session.phone,
      senderName: userData?.name || '',
      senderImage: userData?.image_url || '',
    });

    setModalVisible(false);
  };

  const handleChatPress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.85,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
    setModalVisible(true);
  };

  const HeaderRight = () => (
    <View style={styles.headerRightContainer}>
      <TouchableOpacity 
        onPress={handleChatPress} 
        style={styles.headerIconButton}
        activeOpacity={0.6}
      >
        <Animated.View style={[
          styles.headerIconCircle,
          { backgroundColor: colors.highlightCard },
          { transform: [{ scale: scaleAnim }] }
        ]}>
          <AppIcons name="chat2" style={[styles.headerIcon, { tintColor: colors.text }]} />
          {totalUnread > 0 && (
            <View style={styles.headerBadge}>
              <Text style={styles.badgeText}>
                {totalUnread > 99 ? '99+' : totalUnread}
              </Text>
            </View>
          )}
        </Animated.View>
      </TouchableOpacity>

      <TouchableOpacity 
        onPress={() => navigation.navigate('CustomerNotification')} 
        style={styles.headerIconButton}
        activeOpacity={0.6}
      >
        <View style={[styles.headerIconCircle, { backgroundColor: colors.highlightCard }]}>
          <AppIcons name="noti" style={[styles.headerIcon, { tintColor: colors.text }]} />
          <View style={styles.headerBadge}>
            <Text style={styles.badgeText}>4</Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );

  const AnimatedTabIcon = ({ name, color, focused, customStyle }) => {
    const scaleValue = useRef(new Animated.Value(focused ? 1 : 0.9)).current;
    const bounceValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      Animated.parallel([
        Animated.spring(scaleValue, {
          toValue: focused ? 1 : 0.9,
          useNativeDriver: true,
          tension: 100,
          friction: 5,
        }),
        Animated.spring(bounceValue, {
          toValue: focused ? 1 : 0,
          useNativeDriver: true,
          tension: 50,
          friction: 7,
        }),
      ]).start();
    }, [focused]);

    return (
      <View style={styles.tabIconContainer}>
        <Animated.View 
          style={[
            styles.tabIconWrapper,
            focused && { backgroundColor: colors.highlightCard },
            {
              transform: [
                { scale: scaleValue },
                { translateY: bounceValue.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -3]
                })}
              ]
            }
          ]}
        >
          <AppIcons 
            name={name} 
            style={[
              customStyle || styles.tabIcon, 
              { tintColor: color }
            ]} 
          />
        </Animated.View>
      </View>
    );
  };

  return (
    <>
      <Tab.Navigator
        screenOptions={{
          tabBarLabelStyle: styles.tabBarLabel,
          tabBarStyle: [
            styles.tabBar, 
            { backgroundColor: colors.card, borderTopColor: colors.divider }
          ],
          tabBarActiveTintColor: colors.iconTint,
          tabBarInactiveTintColor: colors.subText,
          headerStyle: [
            styles.header, 
            { backgroundColor: colors.card, borderBottomColor: colors.divider }
          ],
          headerTitleStyle: [
            styles.headerTitle, 
            { color: colors.text }
          ],
          headerRight: () => <HeaderRight />,
          tabBarShowLabel: true,
          tabBarHideOnKeyboard: true,
        }}
      >
        <Tab.Screen
          name="CustomerDashboard"
          component={CustomerDashboard}
          options={{
            tabBarLabel: 'Home',
            tabBarIcon: ({ color, focused }) => (
              <AnimatedTabIcon name="home" color={color} focused={focused} />
            ),
            headerShown: true,
            title: 'Dashboard',
          }}
        />
        <Tab.Screen
          name="Tailor"
          component={Tailors}
          options={{
            tabBarLabel: 'Tailors',
            tabBarIcon: ({ color, focused }) => (
              <AnimatedTabIcon 
                name="sessior" 
                color={color} 
                focused={focused}
                customStyle={styles.tailorIcon}
              />              
            ),
            headerShown: true,
            title: 'Find Tailors',
          }}
        />
        <Tab.Screen
          name="Notification"
          component={CustomerNotification}
          options={{
            tabBarLabel: 'Activity',
            tabBarIcon: ({ color, focused }) => (
              <AnimatedTabIcon name="noti" color={color} focused={focused} />
            ),
            headerShown: false,
          }}
        />
        <Tab.Screen
          name="Profile"
          component={CustomerProfile}
          options={{
            tabBarLabel: 'Profile',
            tabBarIcon: ({ color, focused }) => (
              <AnimatedTabIcon name="profFill" color={color} focused={focused} />
            ),
            headerShown: false,
          }}
        />
      </Tab.Navigator>

      {/* Premium Modal with Blur Effect */}
      <Modal 
        visible={modalVisible} 
        transparent 
        animationType="none"
        onRequestClose={() => setModalVisible(false)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity 
            style={styles.modalBackdrop}
            activeOpacity={1} 
            onPress={() => setModalVisible(false)}
          >
            <Animated.View 
              style={[
                styles.modalContainer,
                {
                  transform: [{
                    translateY: slideAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [600, 0]
                    })
                  }],
                  opacity: slideAnim
                }
              ]}
            >
              <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()}>
                <View style={[styles.modalContent, { backgroundColor: colors.modalBg }]}>
                  {/* Drag Handle */}
                  <View style={styles.dragHandleContainer}>
                    <View style={[styles.modalHandle, { backgroundColor: colors.divider }]} />
                  </View>

                  {/* Header */}
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={[styles.modalTitle, { color: colors.text }]}>Messages</Text>
                      <Text style={[styles.modalSubtitle, { color: colors.subText }]}>
                        {assignedTailors.length} {assignedTailors.length === 1 ? 'conversation' : 'conversations'}
                      </Text>
                    </View>
                    {totalUnread > 0 && (
                      <View style={styles.totalUnreadBadge}>
                        <Text style={styles.totalUnreadText}>
                          {totalUnread > 99 ? '99+' : totalUnread}
                        </Text>
                      </View>
                    )}
                  </View>
                  
                  <FlatList
                    data={assignedTailors}
                    keyExtractor={(item) => item.Phone}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContainer}
                    renderItem={({ item, index }) => (
                      <Animated.View
                        style={{
                          opacity: slideAnim,
                          transform: [{
                            translateX: slideAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [50, 0]
                            })
                          }]
                        }}
                      >
                        <TouchableOpacity 
                          style={[
                            styles.tailorRow,
                            { borderBottomColor: colors.divider },
                            index === assignedTailors.length - 1 && styles.tailorRowLast
                          ]} 
                          onPress={() => openChat(item)}
                          activeOpacity={0.6}
                        >
                          {/* Avatar with Gradient Border for Unread */}
                          <View style={styles.avatarContainer}>
                            <View style={[
                              styles.avatarBorder,
                              unreadCounts[item.Phone] > 0 && styles.avatarBorderUnread
                            ]}>
                              <View style={styles.tailorAvatar}>
                                {item.Image ? (
                                  <Image source={{ uri: item.Image }} style={[styles.avatarImage, { backgroundColor: colors.divider }]} />
                                ) : (
                                  <View style={[styles.avatarPlaceholder, { backgroundColor: colors.iconTint }]}>
                                    <Text style={styles.avatarText}>
                                      {item.Name?.charAt(0).toUpperCase()}
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>
                            {unreadCounts[item.Phone] > 0 && (
                              <View style={[styles.onlineIndicator, { backgroundColor: colors.modalBg, borderColor: colors.modalBg }]}>
                                <View style={styles.onlineIndicatorInner} />
                              </View>
                            )}
                          </View>
                          
                          {/* Info Section */}
                          <View style={styles.tailorInfo}>
                            <Text style={[styles.tailorName, { color: colors.text }]} numberOfLines={1}>
                              {item.Name}
                            </Text>
                            <Text style={[
                              styles.tailorStatus,
                              unreadCounts[item.Phone] > 0 
                                ? { color: colors.iconTint, fontWeight: '600' }
                                : { color: colors.subText, fontWeight: '500' }
                            ]} numberOfLines={1}>
                              {unreadCounts[item.Phone] > 0 
                                ? `${unreadCounts[item.Phone]} new ${unreadCounts[item.Phone] === 1 ? 'message' : 'messages'}`
                                : 'Tap to open conversation'}
                            </Text>
                          </View>

                          {/* Badge & Arrow */}
                          <View style={styles.tailorRowRight}>
                            {unreadCounts[item.Phone] > 0 && (
                              <View style={styles.modalBadge}>
                                <Text style={styles.modalBadgeText}>
                                  {unreadCounts[item.Phone] > 99 ? '99+' : unreadCounts[item.Phone]}
                                </Text>
                              </View>
                            )}
                            <View style={[styles.chevronContainer, { backgroundColor: colors.highlightCard }]}>
                              <Text style={[styles.chevronText, { color: colors.subText }]}>›</Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      </Animated.View>
                    )}
                    ListEmptyComponent={() => (
                      <View style={styles.emptyContainer}>
                        <View style={[styles.emptyIconCircle, { backgroundColor: colors.highlightCard }]}>
                          <AppIcons name="chat2" style={[styles.emptyIcon, { tintColor: colors.subText }]} />
                        </View>
                        <Text style={[styles.emptyText, { color: colors.text }]}>No conversations yet</Text>
                        <Text style={[styles.emptySubtext, { color: colors.subText }]}>
                          When you connect with tailors,{'\n'}your chats will appear here
                        </Text>
                      </View>
                    )}
                  />
                </View>
              </TouchableOpacity>
            </Animated.View>
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  // Tab Bar Styles - Ultra Modern
  tabBar: { 
    position: 'absolute',
    height: Platform.OS === 'ios' ? 88 : 68,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    paddingTop: 10,
    borderTopWidth: 0,
    elevation: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  tabBarLabel: { 
    fontSize: 11, 
    fontWeight: '700',
    marginTop: 6,
    letterSpacing: 0.3,
  },
  tabIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
  },
  tabIconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
  tabIcon: { 
    width: 28, 
    height: 28, 
    resizeMode: 'contain',
  },
  tailorIcon: {
    width: 45,
    height: 45,
    resizeMode: 'contain',
  },

  // Header Styles - Premium
  header: {
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  headerRightContainer: { 
    flexDirection: 'row', 
    alignItems: 'center',
    marginRight: 12,
    gap: 8,
  },
  headerIconButton: { 
    position: 'relative',
  },
  headerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  headerIcon: { 
    width: 22, 
    height: 22, 
    resizeMode: 'contain',
  },
  headerBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: 'red',
    borderRadius: 11,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  badgeText: { 
    color: '#FFFFFF', 
    fontSize: 10, 
    fontWeight: '800',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 44 : 24,
    maxHeight: '90%',
    minHeight: 450,
  },
  dragHandleContainer: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  modalTitle: { 
    fontSize: 32, 
    fontWeight: '800', 
    marginBottom: 2,
    letterSpacing: -0.5,
  },
  modalSubtitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  totalUnreadBadge: {
   backgroundColor: '#007bff',
    borderRadius: 16,
    minWidth: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  totalUnreadText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  listContainer: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  tailorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  tailorRowLast: {
    borderBottomWidth: 0,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 14,
  },
  avatarBorder: {
    padding: 2,
    borderRadius: 32,
    backgroundColor: 'transparent',
  },
  avatarBorderUnread: {
    backgroundColor: '#007bff',
  },
  tailorAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
  },
  onlineIndicatorInner: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#17BF63',
  },
  tailorInfo: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 12,
  },
  tailorName: { 
    fontSize: 17, 
    fontWeight: '700',
    marginBottom: 4,
    letterSpacing: 0.1,
  },
  tailorStatus: {
    fontSize: 14,
    fontWeight: '500',
  },
  tailorRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalBadge: {
    backgroundColor: '#007bff',
    borderRadius: 14,
    minWidth: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  modalBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  chevronContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chevronText: {
    fontSize: 24,
    fontWeight: '300',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyIcon: {
    width: 40,
    height: 40,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
});

export default CustomerTabNavigator;