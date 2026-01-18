// src/Utils/OneSignalHelper.js
import { OneSignal } from 'react-native-onesignal';

const APP_ID = 'ca3441c2-9869-44af-a38f-85584e722199'; // your OneSignal App ID

let oneSignalData = {
  oneSignalId: null,
  pushToken: null,
};

/**
 * Initialize and register OneSignal for a user (by phone/external_id)
 * Keeps retrying until both oneSignalId & pushToken are available
 */
export const initOneSignalUser = async (phone) => {
  try {
    console.log('🚀 Initializing OneSignal for:', phone);
    if (!phone) {
      console.warn('❌ No phone number provided for OneSignal initialization.');
      return {};
    }

    // Initialize & request permission
    OneSignal.initialize(APP_ID);
    await OneSignal.Notifications.requestPermission(true);
    await OneSignal.login(phone);

    // Retry up to 6 times (2s interval)
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const oneSignalId = await OneSignal.User.getOnesignalId();
      const pushToken = await OneSignal.User.pushSubscription.getIdAsync();

      if (oneSignalId && pushToken) {
        oneSignalData = { oneSignalId, pushToken };
        return oneSignalData;
      } else {
        console.log(`⏳ Waiting for OneSignal IDs... attempt ${i + 1}`);
      }
    }

    console.warn('⚠️ OneSignal not fully ready yet.');
    return oneSignalData;
  } catch (err) {
    console.error('❌ OneSignal init failed:', err);
    return {};
  }
};

/**
 * Get latest OneSignal IDs anytime without re-initializing
 */
export const getOneSignalData = () => {
  return oneSignalData;
};
