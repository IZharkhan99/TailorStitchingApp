import React from 'react';

const AppInitializer = ({ children, loading, permissionDenied }) => {

  // If loading or denied, return null or your splash screen component
  if (loading || permissionDenied) {
      // In a real app, you would replace 'null' with your <SplashScreen/> or <LoadingIndicator/>
      return null; 
  }

  return children;
};

export default AppInitializer;