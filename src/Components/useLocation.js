// src/Components/useLocation.js
import { useContext } from 'react';
import { LocationContext } from '../ContextAPI/LocationProvider';

// returns { location, locationReady, refreshLocation }
export const useLocation = () => useContext(LocationContext);
