// Navigation/stacks/CustomerNavigator.js
import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import CustomerTabNavigator from './CustomerTabNavigator';
import EditProfile from '../screens/EditProfile';
import ChatScreen from '../screens/ChatScreen';
import CustomerNotification from '../screens/CustomerNotification';

const Stack = createStackNavigator();

export default function CustomerNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name='CustomerTabNavigator' component={CustomerTabNavigator}/>
      <Stack.Screen name='EditProfile' component={EditProfile}/>
      <Stack.Screen name='ChatScreen' component={ChatScreen}/>
      <Stack.Screen name='CustomerNotification' component={CustomerNotification}/>
    </Stack.Navigator>
  );
}
