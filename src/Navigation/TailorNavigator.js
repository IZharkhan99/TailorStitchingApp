// Navigation/stacks/TailorNavigator.js
import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import TabNavigator from '../Navigation/TabNavigator';
import EditProfile from '../screens/EditProfile';
import Notification from '../screens/Notification';
import Customer from '../screens/Customer';
import AddCustomer from '../screens/AddCustomer';
import CreateTemplates from '../screens/CreateTemplates';
import ShopExpenses from '../screens/ShopExpenses';
import CustomerHistory from '../screens/CustomerHistory';
import ChatListScreen from '../screens/ChatListScreen';
import ChatScreen from '../screens/ChatScreen';
import { useTheme } from '../ContextAPI/ThemeProvider';
import FabricInventory from '../screens/FabricInventory';
import ReportProblem from '../screens/ReportProblem';

const Stack = createStackNavigator();

export default function TailorNavigator() {
  const { theme, toggleTheme } = useTheme();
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
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.card,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          color: colors.text,
        },
      }}
    >
      <Stack.Screen name="Main" component={TabNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="EditProfile" component={EditProfile} />
      <Stack.Screen name="Notification" component={Notification} />
      <Stack.Screen name="Customer" component={Customer} />
      <Stack.Screen name="AddCustomer" component={AddCustomer} />
      <Stack.Screen name="CreateTemplates" component={CreateTemplates} options={{ headerShown: true }} />
      <Stack.Screen name="ShopExpenses" component={ShopExpenses} />
      <Stack.Screen name="CustomerHistory" component={CustomerHistory} />
      <Stack.Screen name="ChatListScreen" component={ChatListScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ChatScreen" component={ChatScreen} options={{ headerShown: false }} />
      <Stack.Screen name="FabricInventory" component={FabricInventory} />
      <Stack.Screen name="ReportProblem" component={ReportProblem} />
    </Stack.Navigator>
  );
}