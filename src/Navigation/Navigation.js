import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { useAuth } from '../ContextAPI/AuthProvider';
import { navigationRef } from './RootNavigation';

// Sub-navigators
import AuthStack from './AuthStack';
import TailorNavigator from './TailorNavigator';
import CustomerNavigator from './CustomerNavigator';
import Notification from '../screens/Notification';
import { useEffect } from 'react';
import SplashScreen from 'react-native-splash-screen';
const Stack = createStackNavigator();

export default function Navigation() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading) {
      SplashScreen.hide(); // ✅ hide splash when JS is ready
    }
  }, [loading]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthStack} />
        ) : user.role === 'Tailor' ? (
          <Stack.Screen name="TailorApp" component={TailorNavigator} />
        ) : (
          <Stack.Screen name="CustomerApp" component={CustomerNavigator} />
        )}

        <Stack.Screen name="Notification" component={Notification} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}