// ContextAPI/AuthProvider.js
import React, { createContext, useContext, useEffect, useState } from 'react';
import { getUserSession } from '../Components/getUserSession';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
      } else {
        console.log('ℹ️ No session found');
        setUser(null);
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
  };

  const logout = async () => {
    await AsyncStorage.removeItem('userSession');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
