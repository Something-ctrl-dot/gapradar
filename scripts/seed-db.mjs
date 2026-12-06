import fs from "node:fs";
import Papa from "papaparse";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function seed() {
  const csv = fs.readFileSync("public/data/sample-reviews.csv", "utf8");
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: true });
  
  const { error } = await supabase.from('reviews').upsert(parsed.data);

  if (error) console.error("Error seeding:", error);
  else console.log(`Successfully seeded ${parsed.data.length} reviews.`);
}

seed();
