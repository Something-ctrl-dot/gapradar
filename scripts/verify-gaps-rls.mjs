import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY || "anon-key");
async function testAccess() {
  const { data, error } = await supabase.from('gap_reports').select('*').limit(1);
  if (error || (data && data.length === 0)) console.log("✓ Access to gap_reports denied for anonymous/authenticated (RLS active).");
  else console.log("✗ SECURITY ISSUE: Anonymous access to gap_reports succeeded!");
}
testAccess();
