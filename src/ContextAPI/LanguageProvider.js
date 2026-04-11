import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { translations } from '../i18n/translations';
import { supabase } from '../Supabase/supabaseClient';
import NetInfo from '@react-native-community/netinfo';
// We don't have AuthProvider exports for user session easily, so we use AsyncStorage to get phone if needed.

const LanguageContext = createContext();

export const useLanguage = () => useContext(LanguageContext);

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    loadLanguage();
  }, []);

  const loadLanguage = async () => {
    try {
      const storedLang = await AsyncStorage.getItem('appLanguage');
      if (storedLang) {
        setLanguage(storedLang);
      }
    } catch (e) {
      console.error('Failed to load language', e);
    }
  };

  const toggleLanguage = async (newLang) => {
    const nextLang = newLang || (language === 'en' ? 'ur' : 'en');
    setLanguage(nextLang);
    try {
      await AsyncStorage.setItem('appLanguage', nextLang);
      
      const userData = await AsyncStorage.getItem('userData');
      if (userData) {
        const parsed = JSON.parse(userData);
        if (parsed?.Phone) {
          const net = await NetInfo.fetch();
          if (net.isConnected) {
            await supabase
              .from('profiles')
              .update({ language_preference: nextLang })
              .eq('phone', parsed.Phone);
          }
        }
      }
    } catch (e) {
      console.error('Failed to save language', e);
    }
  };

  const t = (key) => {
    return translations[language][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, t, toggleLanguage, isUrdu: language === 'ur' }}>
      {children}
    </LanguageContext.Provider>
  );
};
