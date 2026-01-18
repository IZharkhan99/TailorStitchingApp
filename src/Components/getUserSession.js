// Components/getUserSession.js
import AsyncStorage from '@react-native-async-storage/async-storage';

export const getUserSession = async () => {
  try {
    const session = await AsyncStorage.getItem('userSession');
    if (session) {
      const parsedSession = JSON.parse(session);
      return parsedSession;
    }
    return null;
  } catch (error) {
    console.error('Error reading session:', error);
    return null;
  }
};
