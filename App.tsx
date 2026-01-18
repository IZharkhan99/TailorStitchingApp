import './src/Firebase/FirebaseConfig';
import React, { useEffect, useState } from 'react';
// NEW IMPORT: Alert
import { Linking, Platform, View, Text, Alert } from 'react-native';
import { AuthProvider } from './src/ContextAPI/AuthProvider';
import Navigation from './src/Navigation/Navigation';
import { ThemeProvider } from './src/ContextAPI/ThemeProvider';
import AppInitializer from './src/Components/AppInitializer';
import { LocationProvider } from './src/ContextAPI/LocationProvider';
import firestore from '@react-native-firebase/firestore';
import { OneSignal } from 'react-native-onesignal';
import { navigationRef } from './src/Navigation/RootNavigation';
import { getUserSession } from './src/Components/getUserSession';

const APP_ID = 'ca3441c2-9869-44af-a38f-85584e722199';

const NOTIFICATION_STATUS = {
  PENDING: 'pending',
  GRANTED: 'granted',
  DENIED: 'denied',
};

// ----------------------------------------------------
// Custom Alert for Mandatory Permission
// ----------------------------------------------------
const showPermissionAlert = () => {
  Alert.alert(
    'Notification Permission Required 🔔',
    'To receive new order and message updates, please enable notifications in your device settings.',
    [
      {
        text: 'Not Now',
        style: 'cancel',
        // User stays on the empty screen/splash
      },
      {
        text: 'Go to Settings',
        onPress: () => {
          Linking.openSettings();
        },
      },
    ],
    { cancelable: false }
  );
};
// ----------------------------------------------------


function App() {
  const [notificationStatus, setNotificationStatus] = useState(NOTIFICATION_STATUS.PENDING);

  useEffect(() => {
    // 1. Initial Setup

    OneSignal.initialize(APP_ID);

    // 2. Notification Permission Request (The Gatekeeper)
    const requestNotificationPermission = async () => {
      const granted = await OneSignal.Notifications.requestPermission(true);

      if (granted) {
        // Add a small delay to prevent UI race conditions with native dialogs
        setTimeout(() => {
          setNotificationStatus(NOTIFICATION_STATUS.GRANTED);
        }, 500);
      } else {
        // DENIED: Set status to DENIED, the conditional render handles the alert
        setNotificationStatus(NOTIFICATION_STATUS.DENIED);
      }
    };

    requestNotificationPermission();

    // 3. OneSignal Listeners (Your existing logic)
    OneSignal.Notifications.addEventListener('foregroundWillDisplay', async (event) => {
      // ... (Existing logic for saving notifications to Firestore)
      const notification = event.notification;
      const additionalData = notification.additionalData;

      if (!additionalData) return;

      const type = additionalData.type;

      if (type === 'order') {
        const orderDetails = JSON.parse(additionalData.orderDetails || '{}');
        const sessionData = await getUserSession();
        const tailorPhone = sessionData?.phone;

        if (!tailorPhone) return;

        await firestore()
          .collection('UsersData')
          .doc(tailorPhone)
          .collection('Notifications')
          .doc(orderDetails.uniqueId)
          .set({
            title: notification.title,
            body: notification.body,
            type: 'order',
            orderDetails,
            read: false,
            createdAt: new Date().toISOString(),
          });

      } else if (type === 'message') {
        const sessionData = await getUserSession();
        const tailorPhone = sessionData?.phone;

        if (!tailorPhone) return;

        await firestore()
          .collection('UsersData')
          .doc(tailorPhone)
          .collection('Notifications')
          .doc(notification.notificationId)
          .set({
            title: notification.title,
            body: notification.body,
            type: 'message',
            senderPhone: additionalData.senderPhone,
            senderName: additionalData.senderName,
            read: false,
            createdAt: new Date().toISOString(),
          });
      }
    });

    OneSignal.Notifications.addEventListener('click', async (event) => {
      try {
        const notification = event?.notification;
        const additionalData = notification?.additionalData;
        console.log('📌 Notification clicked:', additionalData);
      } catch (e) {
        console.error('❌ Error on notification click:', e);
      }
    });

    return () => {
      OneSignal.Notifications.removeEventListener('foregroundWillDisplay');
      OneSignal.Notifications.removeEventListener('click');
    };
  }, []); // Empty dependency array means this runs once on mount

  // ----------------------------------------------------
  // Conditional Rendering Flow
  // ----------------------------------------------------

  // 1. PENDING: Show loading screen (AppInitializer without children)
  if (notificationStatus === NOTIFICATION_STATUS.PENDING) {
    return <AppInitializer loading />;
  }

  // 2. DENIED: Show the Alert once, and then stop rendering the app
  if (notificationStatus === NOTIFICATION_STATUS.DENIED) {
    // Use a nested useEffect to ensure the Alert only fires after the component mounts
    useEffect(() => {
      showPermissionAlert();
    }, []);
    // Render an empty initializer component (splash/loading screen) to block app content
    return <AppInitializer permissionDenied />;
  }

  // 3. GRANTED: Proceed to Location Provider and the rest of the app
  return (
    <AuthProvider>
      <ThemeProvider>
        <AppInitializer>
          {/* LocationProvider now executes its logic (Location Alert) */}
          <LocationProvider>
            <Navigation ref={navigationRef} />
            {/* <View><Text>fshdfsdfsdfsdfsdfsdfsdfsdfsdf</Text></View> */}
          </LocationProvider>
        </AppInitializer>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;