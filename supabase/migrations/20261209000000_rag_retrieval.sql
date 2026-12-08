BEGIN;

CREATE EXTENSION IF NOT EXISTS vector
WITH SCHEMA extensions;

SET LOCAL search_path = pg_catalog, public, extensions;

CREATE TABLE IF NOT EXISTS public.review_embeddings (
    review_id TEXT NOT NULL
        REFERENCES public.reviews(review_id)
        ON DELETE CASCADE,
    model_id TEXT NOT NULL,
    source_hash TEXT NOT NULL,
    embedding vector(384) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (review_id, model_id)
);

ALTER TABLE public.review_embeddings
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.review_embeddings
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.review_embeddings TO service_role;

CREATE OR REPLACE FUNCTION public.match_rag_reviews_filtered(
    p_run_id UUID,
    p_embedding vector(384),
    p_model_id TEXT,
    p_limit INTEGER DEFAULT 5,
    p_brand TEXT DEFAULT NULL,
    p_language TEXT DEFAULT NULL,
    p_theme TEXT DEFAULT NULL,
    p_feedback TEXT DEFAULT 'all'
)
RETURNS TABLE (
    review_id TEXT,
    brand TEXT,
    language TEXT,
    review_text TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public, extensions
AS $$
    SELECT
        r.review_id::TEXT,
        r.brand::TEXT,
        r.language::TEXT,
        r.review_text::TEXT,
        1 - (e.embedding <=> p_embedding)
    FROM public.review_embeddings e
    JOIN public.reviews r
        ON r.review_id = e.review_id
    WHERE e.model_id = p_model_id
      AND e.source_hash = encode(
          sha256(convert_to(r.review_text, 'UTF8')),
          'hex'
      )
      AND (p_brand IS NULL OR r.brand = p_brand)
      AND (p_language IS NULL OR r.language = p_language)
      AND EXISTS (
          SELECT 1
          FROM public.classifications c
          WHERE c.review_id = r.review_id
            AND c.run_id = p_run_id
            AND (
                p_theme IS NULL
                OR c.theme::TEXT = p_theme
            )
            AND (
                p_feedback = 'all'
                OR (
                    p_feedback = 'unmet'
                    AND c.type::TEXT IN ('complaint', 'wish')
                    AND c.severity::TEXT IN (
                        'mild', 'moderate', 'severe'
                    )
                )
                OR (
                    p_feedback = 'praise'
                    AND c.type::TEXT = 'praise'
                    AND c.severity IS NULL
                )
            )
      )
    ORDER BY e.embedding <=> p_embedding, r.review_id
    LIMIT greatest(1, least(coalesce(p_limit, 5), 20));
$$;

REVOKE ALL ON FUNCTION public.match_rag_reviews_filtered(
    UUID, vector, TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.match_rag_reviews_filtered(
    UUID, vector, TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT
) TO service_role;

CREATE OR REPLACE FUNCTION public.match_rag_reviews(
    p_run_id UUID,
    p_embedding vector(384),
    p_model_id TEXT,
    p_limit INTEGER DEFAULT 8,
    p_brand TEXT DEFAULT NULL,
    p_language TEXT DEFAULT NULL
)
RETURNS TABLE (
    review_id TEXT,
    brand TEXT,
    language TEXT,
    review_text TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public, extensions
AS $$
    SELECT *
    FROM public.match_rag_reviews_filtered(
        p_run_id, p_embedding, p_model_id,
        p_limit, p_brand, p_language, NULL, 'all'
    );
$$;

REVOKE ALL ON FUNCTION public.match_rag_reviews(
    UUID, vector, TEXT, INTEGER, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.match_rag_reviews(
    UUID, vector, TEXT, INTEGER, TEXT, TEXT
) TO service_role;

COMMIT;
