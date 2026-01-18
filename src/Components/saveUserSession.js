import AsyncStorage from '@react-native-async-storage/async-storage';

export const saveUserSession = async ({ phone, role }) => {
  try {
    await AsyncStorage.setItem('userSession', JSON.stringify({
      phone,     
      role
    }));
  } catch (error) {
    console.error('Error saving session:', error);
  }
};
