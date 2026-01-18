// FirebaseConfig.js
import { initializeApp, getApp, getApps } from "firebase/app";
import { initializeFirestore, persistentLocalCache } from "firebase/firestore";
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import { getDatabase } from "firebase/database";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ✅ Firebase Config (from your console)
const firebaseConfig = {
  apiKey: "AIzaSyBGCMBqpDvxC1hmtwjFRd5_7AX-n2uYRlM",
  authDomain: "tailorstitchingapp-9b03d.firebaseapp.com",
  projectId: "tailorstitchingapp-9b03d",
  storageBucket: "tailorstitchingapp-9b03d.firebasestorage.app",
  messagingSenderId: "524572009968",
  appId: "1:524572009968:android:b2a3d27cc285a399b36935",
  databaseURL:
    "https://tailorstitchingapp-9b03d-default-rtdb.asia-southeast1.firebasedatabase.app/",
};

// ✅ Initialize app once
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// ✅ Auth with persistence
let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (e) {
  // prevent re-initialization crash in dev
  auth = app.auth;
}

// ✅ Firestore with offline persistence + RN fixes
const db = initializeFirestore(app, {
  localCache: persistentLocalCache(),
  experimentalForceLongPolling: true,
  useFetchStreams: false, // 👈 helps on Android devices
});

// ✅ Realtime Database
const rtdb = getDatabase(app);

export { app, auth, db, rtdb };
