import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  ragRequestSchema,
  ragResultSchema
} from "../src/lib/rag/contracts.ts";

const snapshot = JSON.parse(
  fs.readFileSync("src/data/demo-snapshot.json", "utf8")
);

const sourceMap = new Map(
  snapshot.reviews.map(r => [r.review_id, r])
);

const examples = [
  {
    title: "English freshness search",
    query: "Snacks lose their crunch after opening",
    theme: "freshness"
  },
  {
    title: "Hindi freshness search",
    query: "पैकेट खोलने के बाद कुरकुरापन चला जाता है",
    theme: "freshness"
  },
  {
    title: "Hinglish freshness search",
    query: "Packet kholne ke baad crunch nahi rehta",
    theme: "freshness"
  },
  {
    title: "Packaging problems",
    query: "Packaging seal breaks or fails after opening",
    theme: "packaging"
  },
  {
    title: "Product availability",
    query: "Difficulty finding snacks in nearby shops",
    theme: "availability"
  }
];

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function normalize(text) {
  return text.normalize("NFKC")
    .trim().toLowerCase().replace(/\s+/g, " ");
}

async function main() {
  ensure(
    snapshot.syntheticData === true &&
    sourceMap.size === 180,
    "Unexpected source dataset"
  );

  const searches = [];

  for (const example of examples) {
    console.log("Retrieving:", example.title);

    const request = ragRequestSchema.parse({
      query: example.query,
      theme: example.theme,
      feedback: "unmet",
      brand: null,
      language: null,
      limit: 5
    });

    const response = await fetch(
      "http://localhost:3000/api/rag",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(120000)
      }
    );

    ensure(
      response.ok,
      `Retrieval failed: HTTP ${response.status}`
    );

    const retrieved = ragResultSchema.parse(
      await response.json()
    );

    ensure(
      retrieved.results.length <= request.limit,
      "Unexpected number of results"
    );

    const seen = new Set();

    const results = retrieved.results.map((hit, i) => {
      const source = sourceMap.get(hit.review_id);

      ensure(
        source &&
        source.review_text === hit.review_text &&
        source.brand === hit.brand &&
        source.language === hit.language,
        `Source mismatch: ${hit.review_id}`
      );

      ensure(
        !seen.has(hit.review_id),
        "Duplicate retrieval identifier"
      );

      seen.add(hit.review_id);

      const expectedDuplicates = snapshot.reviews
        .filter(r =>
          r.review_id !== hit.review_id &&
          normalize(r.review_text) ===
            normalize(hit.review_text)
        )
        .map(r => r.review_id)
        .sort();

      ensure(
        JSON.stringify(
          [...hit.duplicate_review_ids].sort()
        ) === JSON.stringify(expectedDuplicates),
        `Duplicate metadata mismatch: ${hit.review_id}`
      );

      const eligible =
        source.validationStatus === "validated" &&
        source.classification?.theme === request.theme &&
        ["complaint", "wish"].includes(
          source.classification?.type
        );

      return {
        originalRank: i + 1,
        ...hit,
        validationStatus: source.validationStatus,
        publicEligible: eligible,
        evidenceQuote: eligible
          ? source.classification.evidence_quote
          : null
      };
    });

    searches.push({
      title: example.title,
      request,
      model: retrieved.model,
      dataset: retrieved.dataset,
      results
    });

    console.log(JSON.stringify({
      retrieved: results.length,
      publicEligible: results.filter(
        r => r.publicEligible
      ).length,
      reviewIds: results.map(r => r.review_id)
    }));
  }

  const output = {
    mode: "recorded-rag-demo-candidate",
    syntheticData: true,
    sourceRun: snapshot.sourceRun.id,
    recordedAt: new Date().toISOString(),
    searches,
    limitations: [
      "Recorded semantic retrieval, not live public search.",
      "Similarity measures relevance, not factual accuracy.",
      "Historical rankings are preserved.",
      "Stricter validation may exclude some retrieved records.",
      "No replacement results are invented.",
      "Repeated or translated reviews may not be independent.",
      "Selected queries are examples, not a comprehensive retrieval benchmark."
    ]
  };

  const destination = path.join(
    os.homedir(),
    "Downloads",
    "GapRadar_RAG_Demo_Candidate.json"
  );

  fs.writeFileSync(
    destination,
    JSON.stringify(output, null, 2),
    { mode: 0o600 }
  );

  console.log("PASS: Recorded RAG demonstration exported");

  console.log(JSON.stringify({
    searches: searches.length,
    retrievedRecords: searches.reduce(
      (n,s) => n + s.results.length, 0
    ),
    publicEligibleRecords: searches.reduce(
      (n,s) => n + s.results.filter(
        r => r.publicEligible
      ).length, 0
    )
  }, null, 2));

  console.log("File:", destination);
  console.log("Generative AI calls: 0");
}

main().catch(e => {
  console.error("STOP:", e.message);
  process.exitCode = 1;
});
