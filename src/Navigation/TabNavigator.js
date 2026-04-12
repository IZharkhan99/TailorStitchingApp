import React, { useEffect, useState, useRef } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  View,
  Image,
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import AdminDashboard from '../screens/AdminDashboard';
import Profile from '../screens/Profile';
import PendingOrder from '../screens/PendingOrder';
import CompleteOrder from '../screens/CompleteOrder';
import AddOrder from '../screens/AddOrder';
import { supabase } from '../Supabase/supabaseClient';
import { getUserSession } from '../Components/getUserSession';
import AppIcons from '../Components/AppIcons';
import { useTheme } from '../ContextAPI/ThemeProvider';

const Tab = createBottomTabNavigator();

const TabNavigator = ({ navigation }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#14171A',
    subText: isDark ? '#8899A6' : '#657786',
    highlightCard: isDark ? '#1A2A3A' : '#E8F5FE',
    iconBg: isDark ? '#2C2C2C' : '#F7F9FA',
    headerIcon: isDark ? '#ffffff' : '#14171A',
    modalBg: isDark ? '#1E1E1E' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#F0F2F5',
    activeTint: '#007bff',
  };

  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationCount, setNotificationCount] = useState(0);
  const chatScaleAnim = useRef(new Animated.Value(1)).current;
  const notiScaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let chatChannel = null;
    let notifChannel = null;

    const init = async () => {
      const session = await getUserSession();
      const currentUserPhone = session?.phone;
      if (!currentUserPhone) return;

      // Fetch initial unread chat count
      const fetchUnread = async () => {
        const { count } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('receiver', currentUserPhone)
          .eq('seen', false);
        setUnreadCount(count || 0);
      };

      // Fetch initial unread notification count
      const fetchNotifications = async () => {
        const { count } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_phone', currentUserPhone)
          .eq('read', false);
        setNotificationCount(count || 0);
      };

      await fetchUnread();
      await fetchNotifications();

      // Subscribe to real-time message changes
      chatChannel = supabase
        .channel('tailor-chat-badges')
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'messages',
        }, () => {
          fetchUnread();
        })
        .subscribe();

      // Subscribe to real-time notification changes
      notifChannel = supabase
        .channel('tailor-notif-badges')
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'notifications',
        }, () => {
          fetchNotifications();
        })
        .subscribe();
    };

    init();

    return () => {
      if (chatChannel) supabase.removeChannel(chatChannel);
      if (notifChannel) supabase.removeChannel(notifChannel);
    };
  }, []);

  const handleChatPress = () => {
    Animated.sequence([
      Animated.timing(chatScaleAnim, {
        toValue: 0.85,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(chatScaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
    navigation.navigate('ChatListScreen');
  };

  const handleNotificationPress = () => {
    Animated.sequence([
      Animated.timing(notiScaleAnim, {
        toValue: 0.85,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(notiScaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
    navigation.navigate('Notification');
  };

  const renderBadge = count => {
    if (!count || count <= 0) return null;
    return (
      <View style={[styles.headerBadge, { borderColor: colors.card }]}>
        <Text style={styles.badgeText}>
          {count > 99 ? '99+' : count}
        </Text>
      </View>
    );
  };

  const renderHeaderRight = () => (
    <View style={styles.headerRightContainer}>
      <TouchableOpacity
        onPress={handleChatPress}
        style={styles.headerIconButton}
        activeOpacity={0.6}
      >
        <Animated.View
          style={[
            styles.headerIconCircle,
            {
              transform: [{ scale: chatScaleAnim }],
              backgroundColor: colors.iconBg
            }
          ]}
        >
          <AppIcons name="chat2" style={[styles.headerIcon, { tintColor: colors.headerIcon }]} />
          {renderBadge(unreadCount)}
        </Animated.View>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleNotificationPress}
        style={styles.headerIconButton}
        activeOpacity={0.6}
      >
        <Animated.View
          style={[
            styles.headerIconCircle,
            {
              transform: [{ scale: notiScaleAnim }],
              backgroundColor: colors.iconBg
            }
          ]}
        >
          <AppIcons name="noti" style={[styles.headerIcon, { tintColor: colors.headerIcon }]} />
          {renderBadge(notificationCount)}
        </Animated.View>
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
                {
                  translateY: bounceValue.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -3]
                  })
                }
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

  // Special animated icon for the "Add" button (center tab)
  const AnimatedAddIcon = ({ color, focused }) => {
    const scaleValue = useRef(new Animated.Value(1)).current;
    const rotateValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      if (focused) {
        Animated.parallel([
          Animated.spring(scaleValue, {
            toValue: 1.1,
            useNativeDriver: true,
            tension: 100,
            friction: 5,
          }),
          Animated.timing(rotateValue, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        Animated.parallel([
          Animated.spring(scaleValue, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 5,
          }),
          Animated.timing(rotateValue, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
        ]).start();
      }
    }, [focused]);

    const rotation = rotateValue.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '135deg']
    });

    return (
      <View style={styles.addButtonContainer}>
        <Animated.View
          style={[
            styles.addButton,
            focused && styles.addButtonActive,
            {
              transform: [
                { scale: scaleValue },
                { rotate: rotation }
              ],
              borderColor: colors.card
            }
          ]}
        >
          <AppIcons
            name="add"
            style={[styles.addIcon, { tintColor: '#FFFFFF' }]}
          />
        </Animated.View>
      </View>
    );
  };

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarStyle: [styles.tabBar, { backgroundColor: colors.card, borderTopColor: colors.border }],
        tabBarActiveTintColor: colors.activeTint,
        tabBarInactiveTintColor: colors.subText,
        headerStyle: [styles.header, { backgroundColor: colors.card, borderBottomColor: colors.divider }],
        headerTitleStyle: [styles.headerTitle, { color: colors.text }],
        tabBarShowLabel: true,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Tailor's Dashboard"
        component={AdminDashboard}
        options={{
          headerShown: true,
          tabBarLabel: 'Dashboard',
          headerRight: renderHeaderRight,
          title: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon name="home" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Pending"
        component={PendingOrder}
        options={{
          headerShown: true,
          tabBarLabel: 'Pending',
          headerRight: renderHeaderRight,
          title: 'Pending Orders',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon name="pend1" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Add"
        component={AddOrder}
        options={{
          headerShown: true,
          tabBarLabel: 'Add Order',
          title: 'New Order',
          tabBarStyle: { display: 'none' },
          tabBarIcon: ({ color, focused }) => (
            <AnimatedAddIcon color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Complete"
        component={CompleteOrder}
        options={{
          headerShown: true,
          tabBarLabel: 'Complete',
          headerRight: renderHeaderRight,
          title: 'Completed Orders',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon name="comp" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={Profile}
        options={{
          headerShown: false,
          tabBarLabel: 'Profile',
          tabBarStyle: { display: 'none' },
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon name="profFill" color={color} focused={focused} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  // Tab Bar Styles - Ultra Modern
  tabBar: {
    position: 'absolute',
    height: Platform.OS === 'ios' ? 88 : 68,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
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
  tabIconWrapperActive: {
    backgroundColor: '#E8F5FE',
  },
  tabIcon: {
    width: 28,
    height: 28,
    resizeMode: 'contain',
  },
  activeIndicatorDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#1DA1F2',
    marginTop: 4,
  },

  // Special Add Button (Floating Style)
  addButtonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    marginTop: -10,
  },
  addButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#007bff',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#1DA1F2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  addButtonActive: {
    backgroundColor: '#0C8BD9',
  },
  addIcon: {
    width: 28,
    height: 28,
    resizeMode: 'contain',
  },

  // Header Styles - Premium
  header: {
    backgroundColor: '#FFFFFF',
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#14171A',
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
    backgroundColor: '#F7F9FA',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  headerIcon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
    tintColor: '#14171A',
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
});

export default TabNavigator;