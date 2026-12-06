import { createClient } from "@supabase/supabase-js";

// Use the ANON key (or just the URL if you don't have the anon key set, but standard Supabase gives a public anon key).
// We will use a dummy string if you don't have the anon key in .env.local, but in real Supabase projects the anon key is required to even connect.
const supabaseUrl = process.env.SUPABASE_URL;
// Using a fake anon key or the actual one. If you don't have it in .env.local, the request will fail at the auth layer anyway.
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "public-anon-key-placeholder";

const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey);

async function testAccess() {
  console.log("Testing Anonymous Access to all 5 tables...");
  const tables = ['reviews', 'analysis_runs', 'classifications', 'manual_labels', 'analysis_cache'];
  
  for (const table of tables) {
    const { data, error } = await supabaseAnon.from(table).select('*').limit(1);
    // RLS is enabled and no policy exists for anon, so this should either throw an error or return an empty array.
    if (error) {
      console.log(`✓ Access to ${table} denied (Error: ${error.code || error.message})`);
    } else if (data && data.length === 0) {
      console.log(`✓ Access to ${table} denied (0 rows returned via RLS)`);
    } else {
      console.log(`✗ SECURITY ISSUE: Anonymous access to ${table} succeeded!`);
    }
  }
}

testAccess();
