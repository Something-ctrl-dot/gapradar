BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS manual_labels_review_labeler_uidx ON public.manual_labels (review_id, labeler_id);
COMMIT;
