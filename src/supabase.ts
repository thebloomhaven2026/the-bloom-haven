import { createClient } from '@supabase/supabase-js';

// These are public client settings. Row-level security protects each user's data.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://wfjifvojmjkvsijhvtxc.supabase.co';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_0l1SJ5Kf1S1079nCRzJT4Q_12lek4nD';

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export const PRODUCT_IMAGE_BUCKET = 'product-images';

