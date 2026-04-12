import React, { useEffect, useState } from 'react';
import { Linking, Platform, View, Text, Alert } from 'react-native';
import { AuthProvider } from './src/ContextAPI/AuthProvider';
import Navigation from './src/Navigation/Navigation';
import { ThemeProvider } from './src/ContextAPI/ThemeProvider';
import { LanguageProvider } from './src/ContextAPI/LanguageProvider';
import AppInitializer from './src/Components/AppInitializer';
import { LocationProvider } from './src/ContextAPI/LocationProvider';
import { navigationRef } from './src/Navigation/RootNavigation';
function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AppInitializer>
            <LocationProvider>
              <Navigation ref={navigationRef} />
            </LocationProvider>
          </AppInitializer>
        </LanguageProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;