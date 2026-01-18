import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = "https://vhglyipkvvdmggexiquc.supabase.co";
const SUPABASE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZoZ2x5aXBrdnZkbWdnZXhpcXVjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI5Nzk5NDAsImV4cCI6MjA3ODU1NTk0MH0.3O9i-qE4iO7j3SUoSrXbRNu2r0EH80vUsd0d_GRNhu4";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);


