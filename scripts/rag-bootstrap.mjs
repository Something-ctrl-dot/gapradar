import { pipeline, env } from "@huggingface/transformers";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
const REVISION = "2c4055b";
const MODEL_ID = `${MODEL}@${REVISION}:q8:mean:v1`;
const DIMENSIONS = 384;

const RUN_ID = "ad944430-722d-48ec-8868-c57e9b4e58ac";

const url =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL;

const key = process.env.SUPABASE_SECRET_KEY;

if (!url || !key) {
  throw new Error("Supabase credentials missing");
}

if (process.env.VERCEL ||
    process.env.NODE_ENV === "production") {
  throw new Error("Local execution only");
}

const db = createClient(url, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

env.cacheDir = path.resolve(
  ".gapradar_runtime/model-cache"
);

let extractor;

function hash(text) {
  return createHash("sha256")
    .update(text, "utf8")
    .digest("hex");
}

async function embed(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Empty embedding input");
  }

  if (!extractor) {
    console.log("Loading local embedding model...");
    extractor = await pipeline(
      "feature-extraction",
      MODEL,
      {
        revision: REVISION,
        dtype: "q8",
        device: "cpu"
      }
    );
  }

  const output = await extractor(text, {
    pooling: "mean",
    normalize: true
  });

  const vector = Array.from(output.data);

  if (
    vector.length !== DIMENSIONS ||
    !vector.every(Number.isFinite)
  ) {
    throw new Error("Invalid embedding vector");
  }

  const norm = Math.sqrt(
    vector.reduce((sum, n) => sum + n * n, 0)
  );

  if (Math.abs(norm - 1) > 0.01) {
    throw new Error("Embedding is not normalized");
  }

  return vector;
}

async function loadReviews() {
  const { data: classifications, error } = await db
    .from("classifications")
    .select("review_id")
    .eq("run_id", RUN_ID);

  if (error) throw error;

  const ids = [...new Set(
    classifications.map(c => c.review_id)
  )];

  if (ids.length !== 180) {
    throw new Error(
      `Expected 180 sample review IDs, found ${ids.length}`
    );
  }

  const reviews = [];

  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db
      .from("reviews")
      .select("review_id,brand,language,review_text")
      .in("review_id", ids.slice(i, i + 50));

    if (error) throw error;

    reviews.push(...data);
  }

  if (reviews.length !== 180) {
    throw new Error("Incomplete review dataset");
  }

  // Only index the known synthetic sample dataset.
  const raw = JSON.parse(
    readFileSync("src/data/sample-reviews.json", "utf8")
  );

  const sample = Array.isArray(raw) ? raw : raw.reviews;

  if (!Array.isArray(sample)) {
    throw new Error("Unexpected sample dataset format");
  }

  const sampleMap = new Map(
    sample.map(r => [r.review_id, r.review_text])
  );

  for (const review of reviews) {
    if (
      sampleMap.get(review.review_id) !== review.review_text
    ) {
      throw new Error(
        `Sample evidence mismatch: ${review.review_id}`
      );
    }
  }

  return reviews;
}

async function indexReviews() {
  const reviews = await loadReviews();

  const { data: existing, error } = await db
    .from("review_embeddings")
    .select("review_id,source_hash")
    .eq("model_id", MODEL_ID);

  if (error) throw error;

  const existingMap = new Map(
    existing.map(r => [r.review_id, r.source_hash])
  );

  let generated = 0;
  let reused = 0;

  for (const review of reviews) {
    const sourceHash = hash(review.review_text);

    if (existingMap.get(review.review_id) === sourceHash) {
      reused++;
      continue;
    }

    const vector = await embed(review.review_text);

    const { error } = await db
      .from("review_embeddings")
      .upsert({
        review_id: review.review_id,
        model_id: MODEL_ID,
        source_hash: sourceHash,
        embedding: vector
      }, {
        onConflict: "review_id,model_id"
      });

    if (error) throw error;

    generated++;

    if (generated % 20 === 0) {
      console.log(`Generated ${generated} embeddings`);
    }
  }

  console.log(JSON.stringify({
    total_reviews: reviews.length,
    generated,
    reused,
    dimensions: DIMENSIONS,
    model: MODEL_ID,
    paid_api_calls: 0
  }, null, 2));
}

async function search(query, filters = {}, quiet = false) {
  const vector = await embed(query);

  const { data, error } = await db.rpc(
    "match_rag_reviews_filtered",
    {
      p_run_id: RUN_ID,
      p_embedding: vector,
      p_model_id: MODEL_ID,
      p_limit: filters.limit ?? 5,
      p_theme: filters.theme ?? null,
      p_feedback: filters.feedback ?? "all",
      p_brand: filters.brand ?? null,
      p_language: filters.language ?? null
    }
  );

  if (error) throw error;

  if (!data?.length && !quiet) {
    throw new Error("No matching indexed reviews");
  }

  if (!quiet) {
    console.log("\nQUERY:", query);

    for (const row of data ?? []) {
      console.log(JSON.stringify(row));
    }
  }

  return data ?? [];
}

const command = process.argv[2];

if (command === "index") {
  await indexReviews();
} else if (command === "search") {
  await search(process.argv.slice(3).join(" "));
} else if (command === "smoke") {
  await search("Snacks become stale after opening");
  await search("पैकेट खोलने के बाद नमकीन नरम हो जाता है");
  await search("Packet kholne ke baad crunch nahi rehta");
} else if (command === "smoke-filtered") {
  const filters = {
    theme: "freshness",
    feedback: "unmet"
  };

  await search(
    "Snacks become stale after opening",
    filters
  );

  await search(
    "पैकेट खोलने के बाद नमकीन नरम हो जाता है",
    filters
  );

  await search(
    "Packet kholne ke baad crunch nahi rehta",
    filters
  );

} else if (command === "counter-evidence") {
  await search("Fresh and crispy snacks", {
    theme: "freshness",
    feedback: "praise"
  });

} else if (command === "search-json") {
  const request = JSON.parse(process.argv[3]);
  const reviews = await loadReviews();

  const sourceMap = new Map(
    reviews.map(r => [r.review_id, r])
  );

  const normalize = text => text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  const groups = new Map();

  for (const r of reviews) {
    const key = normalize(r.review_text);

    if (!groups.has(key)) groups.set(key, []);

    groups.get(key).push(r.review_id);
  }

  const rows = await search(
    request.query,
    request,
    true
  );

  const results = rows.map(row => {
    const source = sourceMap.get(row.review_id);

    if (
      !source ||
      source.review_text !== row.review_text ||
      source.brand !== row.brand ||
      source.language !== row.language
    ) {
      throw new Error("Retrieved source mismatch");
    }

    return {
      ...row,
      duplicate_review_ids:
        groups.get(normalize(row.review_text))
          .filter(id => id !== row.review_id)
    };
  });

  console.log("RAG_RESULT:" + JSON.stringify({
    results,
    model: MODEL_ID,
    dataset: "Synthetic sample reviews"
  }));

} else if (command === "audit") {
  const reviews = await loadReviews();
  const groups = new Map();

  for (const r of reviews) {
    const key = r.review_text
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

    if (!groups.has(key)) groups.set(key, []);

    groups.get(key).push({
      review_id: r.review_id,
      brand: r.brand
    });
  }

  const duplicates = [...groups.values()]
    .filter(group => group.length > 1);

  console.log(JSON.stringify({
    total_reviews: reviews.length,
    unique_normalized_texts: groups.size,
    duplicate_groups: duplicates.length,
    excess_duplicate_records:
      reviews.length - groups.size,
    duplicates
  }, null, 2));

} else {
  throw new Error("Unknown RAG command");
}
