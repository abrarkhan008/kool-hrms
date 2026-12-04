import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://hiprabicefbhwcwpajoo.supabase.co";

const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhpcHJhYmljZWZiaHdjd3Bham9vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDE5MzAsImV4cCI6MjExMTcxNzkzMH0.mZ2MiSLnKwfEuW4CfwJ9p_cAkZv_abOcg1NEttK09AE";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
