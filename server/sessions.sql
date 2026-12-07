CREATE TABLE IF NOT EXISTS research_sessions (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS session_activity (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('retrieval', 'analysis')),
  passage_count integer NOT NULL CHECK (passage_count BETWEEN 0 AND 8),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_workspace_date ON research_sessions(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_session ON session_activity(session_id);
