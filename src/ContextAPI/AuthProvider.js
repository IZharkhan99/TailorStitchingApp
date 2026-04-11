import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserSession } from '../Components/getUserSession';
import { fullSync, startSyncListener } from '../Services/syncService';
import { subscribeToNotifications } from '../Services/dataService';
import { getDB, insertLocal } from '../Database/database';
import { v4 as uuidv4 } from 'uuid';
import { Alert } from 'react-native';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSession();
  }, []);

  const loadSession = async () => {
    try {
      const session = await getUserSession();
      if (session?.phone && session?.role) {
        setUser({ phone: session.phone, role: session.role });
        console.log('✅ Valid session found. Auto-login user.');
        fullSync(session.phone);
        startSyncListener(session.phone);
        setupNotificationListener(session.phone);
      } else {
        setUser(null);
        console.log('ℹ️ No session found');
      }
    } catch (error) {
      console.error('Error loading session:', error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (userData) => {
    setUser(userData);
    await AsyncStorage.setItem('userSession', JSON.stringify(userData));
    if (userData?.phone) {
      fullSync(userData.phone);
      startSyncListener(userData.phone);
      setupNotificationListener(userData.phone);
    }
  };

  const logout = async () => {
    await AsyncStorage.removeItem('userSession');
    setUser(null);
  };

  const setupNotificationListener = (phone) => {
    const sub = subscribeToNotifications(phone, async (notif) => {
      console.log('🔔 New real-time notification received:', notif);
      const db = await getDB();
      await insertLocal(db, 'notifications', {
        ...notif,
        id: notif.id || uuidv4(),
        synced: 1 // Already from server
      });
      
      // Optional: Show an in-app alert or custom UI banner
      // Alert.alert(notif.title, notif.body);
    });
    return () => sub.unsubscribe();
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);