import React, { createContext, useState, useEffect, useRef } from 'react';
import Geolocation from '@react-native-community/geolocation';
import { Platform, PermissionsAndroid } from 'react-native';
import { supabase } from '../Supabase/supabaseClient';
import { getUserSession } from '../Components/getUserSession';
import formatDateTime from '../Components/formateDateTime';

export const LocationContext = createContext({
  location: null,
  locationReady: false,
  refreshLocation: async () => { },
});

export const LocationProvider = ({ children }) => {
  console.log("--- LocationProvider ---");
  const [location, setLocation] = useState(null);
  const [locationReady, setLocationReady] = useState(false);
  const watchIdRef = useRef(null);

  const ensureLocationPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const has = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        if (has) return true;
        const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
          title: 'Location Permission',
          message: 'This app needs location access.',
          buttonPositive: 'Allow',
        });
        return res === PermissionsAndroid.RESULTS.GRANTED;
      } catch (e) {
        console.warn('ensureLocationPermission error', e);
        return false;
      }
    }
    return true; // iOS handled via Info.plist and user prompt
  };

  const saveLocationToSupabase = async pos => {
    try {
      if (!pos) return;
      const user = await getUserSession();
      if (!user?.phone) return;
      
      const locationData = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        timestamp: formatDateTime(pos.timestamp),
      };

      await supabase
        .from('profiles')
        .update({ location: locationData })
        .eq('phone', user.phone);
    } catch (e) {
      console.warn('saveLocationToSupabase error', e);
    }
  };

  const fetchLocationOnce = async () => {
    const ok = await ensureLocationPermission();
    if (!ok) {
      setLocationReady(true);
      return;
    }
    Geolocation.getCurrentPosition(
      pos => {
        const payload = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          timestamp: pos.timestamp,
        };
        setLocation(payload);
        saveLocationToSupabase(pos);
        setLocationReady(true);
      },
      err => {
        console.warn('fetchLocationOnce error', err);
        setLocationReady(true);
      },
      {
        enableHighAccuracy: false,
        timeout: 7000,
        maximumAge: 60000
      }
    );
  };

  const startWatch = async () => {
    const ok = await ensureLocationPermission();
    if (!ok) return;

    watchIdRef.current = Geolocation.watchPosition(
      pos => {
        const payload = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          timestamp: pos.timestamp,
        };
        setLocation(payload);
        saveLocationToSupabase(pos);
      },
      err => console.warn('watchPosition error', err),
      { enableHighAccuracy: true, distanceFilter: 10, interval: 10000, fastestInterval: 5000 }
    );
  };

  useEffect(() => {
    fetchLocationOnce().then(() => startWatch());
    return () => {
      if (watchIdRef.current != null) Geolocation.clearWatch(watchIdRef.current);
    };
  }, []);

  return (
    <LocationContext.Provider value={{ location, locationReady, refreshLocation: fetchLocationOnce }}>
      {children}
    </LocationContext.Provider>
  );
};