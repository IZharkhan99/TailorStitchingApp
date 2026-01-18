import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { useAuth } from '../ContextAPI/AuthProvider';
import { navigationRef } from './RootNavigation'; // ✅ import this

// Sub-navigators
import AuthStack from './AuthStack';
import TailorNavigator from './TailorNavigator';
import CustomerNavigator from './CustomerNavigator';
import Notification from '../screens/Notification'; // ✅ make sure Notification.js is imported

const Stack = createStackNavigator();

export default function Navigation() {
  const { user } = useAuth();
  console.log(user, "--------userssssssss");
  return (
    // ✅ attach navigationRef here
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthStack} />
        ) : user.role === 'Tailor' ? (
          <Stack.Screen name="TailorApp" component={TailorNavigator} />
        ) : (
          <Stack.Screen name="CustomerApp" component={CustomerNavigator} />
        )}

        {/* ✅ Add Notification screen at root level */}
        <Stack.Screen name="Notification" component={Notification} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
