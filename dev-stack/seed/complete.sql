-- complete.sql: the part of the seed that Honcho's write API cannot set, written the way Honcho's
-- deriver, summarizer and dreamer store it: conclusion levels, premises and cited messages, session
-- summaries and dream runs. scripts/seed.py runs it after its API writes, passing the rows as JSON
-- in :'doc', with the workspace and user peer's names in :'workspace' and :'user'.

BEGIN;

CREATE TEMP TABLE seed ON COMMIT DROP AS
SELECT :'doc'::jsonb AS doc, tenant_id AS tenant FROM workspaces WHERE name = :'workspace';

UPDATE workspaces SET created_at = (SELECT (doc->>'first')::timestamptz FROM seed)
WHERE name = :'workspace';
UPDATE peers SET created_at = (SELECT (doc->>'first')::timestamptz FROM seed)
WHERE workspace_name = :'workspace';

-- Each summary covers the session up to its last message, as Honcho's summarizer writes it.
UPDATE sessions s
SET created_at = r.created_at,
    internal_metadata = s.internal_metadata || jsonb_build_object('summaries', (
      SELECT jsonb_object_agg(kind, jsonb_build_object(
        'content', tier.value #>> '{}',
        'summary_type', kind,
        'message_id', last.id,
        'message_public_id', last.public_id,
        'created_at', last.created_at + interval '1 minute',
        'token_count', cardinality(regexp_split_to_array(tier.value #>> '{}', '\s+')) * 4 / 3))
      FROM jsonb_each(r.summaries) AS tier, concat('honcho_chat_summary_', tier.key) AS kind))
FROM seed,
  jsonb_to_recordset(seed.doc->'sessions') AS r(name text, created_at timestamptz, summaries jsonb),
  LATERAL (
    SELECT m.id, m.public_id, m.created_at FROM messages m
    WHERE m.workspace_name = :'workspace' AND m.session_name = r.name
    ORDER BY m.seq_in_session DESC LIMIT 1) AS last
WHERE s.workspace_name = :'workspace' AND s.name = r.name;

UPDATE documents d
SET level = r.level, times_derived = r.times_derived, created_at = r.created_at
FROM seed, jsonb_to_recordset(seed.doc->'conclusions')
  AS r(id text, level text, times_derived int, created_at timestamptz)
WHERE d.id = r.id;

INSERT INTO document_sources (tenant_id, workspace_name, derived_id, source_id, position)
SELECT seed.tenant, :'workspace', r.*
FROM seed, jsonb_to_recordset(seed.doc->'premises') AS r(derived_id text, source_id text, position int);

INSERT INTO conclusion_source_messages (tenant_id, workspace_name, conclusion_id, message_id, position)
SELECT seed.tenant, :'workspace', r.*
FROM seed, jsonb_to_recordset(seed.doc->'cited') AS r(conclusion_id text, message_id text, position int);

INSERT INTO dream_runs (
  tenant_id, workspace_name, observed, dream_type, id, observer, trigger_reason, status, started_at,
  finished_at)
SELECT seed.tenant, :'workspace', :'user', 'omni', r.id, r.observer, r.trigger_reason, r.status,
  r.started_at, r.started_at + r.minutes * interval '1 minute'
FROM seed, jsonb_to_recordset(seed.doc->'runs') AS r(
  id text, observer text, trigger_reason text, status text, started_at timestamptz, minutes int);

INSERT INTO dream_run_changes (
  tenant_id, workspace_name, run_id, kind, created_at, specialist, conclusion_id, level, content,
  session_name, source_ids, replaced_by, peer_card_before, peer_card_after)
SELECT seed.tenant, :'workspace', r.*
FROM seed, jsonb_to_recordset(seed.doc->'changes') AS r(
  run_id text, kind text, created_at timestamptz, specialist text, conclusion_id text, level text,
  content text, session_name text, source_ids jsonb, replaced_by text, peer_card_before jsonb,
  peer_card_after jsonb);

-- A run's counts follow its changes, as Honcho bumps them with each change it records.
UPDATE dream_runs d
SET created_count = (SELECT count(*) FROM dream_run_changes c WHERE c.run_id = d.id AND c.kind = 'created'),
    removed_count = (SELECT count(*) FROM dream_run_changes c WHERE c.run_id = d.id AND c.kind = 'removed'),
    peer_card_updated = EXISTS (SELECT FROM dream_run_changes c WHERE c.run_id = d.id AND c.kind = 'peer_card')
WHERE d.workspace_name = :'workspace';

-- No deriver runs in the stack: drop the work the API writes queued, so the dump holds none.
DELETE FROM queue;
DELETE FROM active_queue_sessions;

COMMIT;
