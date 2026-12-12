BEGIN;

CREATE OR REPLACE FUNCTION public.save_analysis_batch(
    p_reviews jsonb,
    p_results jsonb,
    p_provider text,
    p_model text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    n integer;
    matched integer;
    inserted integer;
    new_run_id uuid;
BEGIN
    IF p_reviews IS NULL
       OR p_results IS NULL
       OR jsonb_typeof(p_reviews) <> 'array'
       OR jsonb_typeof(p_results) <> 'array'
    THEN
        RAISE EXCEPTION 'Invalid batch arrays';
    END IF;

    n := jsonb_array_length(p_reviews);

    IF n < 1 OR n > 5
       OR jsonb_array_length(p_results) <> n
    THEN
        RAISE EXCEPTION 'Invalid batch size';
    END IF;

    IF (SELECT count(DISTINCT x->>'review_id')
        FROM jsonb_array_elements(p_reviews) x) <> n
       OR
       (SELECT count(DISTINCT x->>'review_id')
        FROM jsonb_array_elements(p_results) x) <> n
    THEN
        RAISE EXCEPTION 'Duplicate or missing review IDs';
    END IF;

    PERFORM r.review_id
    FROM public.reviews r
    JOIN jsonb_to_recordset(p_reviews)
         AS s(review_id text, text text, language text)
      ON r.review_id = s.review_id
     AND r.review_text = s.text
     AND r.language = s.language
    ORDER BY r.review_id
    FOR SHARE OF r;

    GET DIAGNOSTICS matched = ROW_COUNT;

    IF matched <> n THEN
        RAISE EXCEPTION 'Source identity mismatch';
    END IF;

    SELECT count(*) INTO matched
    FROM jsonb_to_recordset(p_results)
         AS c(review_id text, evidence_quote text)
    JOIN jsonb_to_recordset(p_reviews)
         AS s(review_id text, text text)
      ON c.review_id = s.review_id
    WHERE length(btrim(c.evidence_quote)) > 0
      AND strpos(s.text, btrim(c.evidence_quote)) > 0;

    IF matched <> n THEN
        RAISE EXCEPTION 'Invalid classification evidence';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_to_recordset(p_results) AS c(
            sentiment text,
            type text,
            theme text,
            severity text,
            confidence double precision,
            rationale text,
            provider text,
            model text
        )
        WHERE sentiment IS NULL
           OR sentiment NOT IN (
               'positive','negative','neutral','mixed'
           )
           OR type IS NULL
           OR type NOT IN (
               'complaint','wish','praise','question'
           )
           OR theme IS NULL
           OR theme NOT IN (
               'taste','price','quantity','packaging',
               'freshness','nutrition','ingredients',
               'availability','texture','convenience','other'
           )
           OR (
               type IN ('complaint','wish')
               AND (
                   severity IS NULL
                   OR severity NOT IN (
                       'mild','moderate','severe'
                   )
               )
           )
           OR (
               type IN ('praise','question')
               AND severity IS NOT NULL
           )
           OR confidence IS NULL
           OR NOT (confidence BETWEEN 0 AND 1)
           OR rationale IS NULL
           OR provider IS NULL
           OR length(btrim(provider)) = 0
           OR model IS NULL
           OR length(btrim(model)) = 0
    ) THEN
        RAISE EXCEPTION 'Invalid classification fields';
    END IF;

    INSERT INTO public.analysis_runs (
        provider,
        model,
        status,
        total_reviews,
        completed_reviews
    )
    VALUES (
        p_provider,
        p_model,
        'pending',
        n,
        0
    )
    RETURNING id INTO new_run_id;

    INSERT INTO public.classifications (
        review_id,
        run_id,
        sentiment,
        type,
        theme,
        severity,
        confidence,
        evidence_quote,
        rationale,
        provider,
        model
    )
    SELECT
        c.review_id,
        new_run_id,
        c.sentiment,
        c.type,
        c.theme,
        c.severity,
        c.confidence,
        c.evidence_quote,
        c.rationale,
        c.provider,
        c.model
    FROM jsonb_to_recordset(p_results) AS c(
        review_id text,
        sentiment text,
        type text,
        theme text,
        severity text,
        confidence double precision,
        evidence_quote text,
        rationale text,
        provider text,
        model text
    );

    GET DIAGNOSTICS inserted = ROW_COUNT;

    IF inserted <> n THEN
        RAISE EXCEPTION 'Classification count mismatch';
    END IF;

    UPDATE public.analysis_runs
    SET status = 'completed',
        completed_reviews = inserted
    WHERE id = new_run_id;

    RETURN new_run_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_analysis_batch(
    jsonb, jsonb, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.save_analysis_batch(
    jsonb, jsonb, text, text
) TO service_role;

COMMIT;
