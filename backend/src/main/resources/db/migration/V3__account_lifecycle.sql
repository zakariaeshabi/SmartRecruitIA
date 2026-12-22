-- The application retains the candidate's history even after the recruiter leaves.
ALTER TABLE job_applications ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN archived_at TIMESTAMP,
                  ADD COLUMN row_version BIGINT NOT NULL DEFAULT 0;

-- Only committed closures can be delivered. Never store credentials or codes here.
CREATE TABLE closure_receipts (
  id BIGSERIAL PRIMARY KEY,
  recipient VARCHAR(255) NOT NULL,
  action VARCHAR(12) NOT NULL CHECK (action IN ('DELETE', 'ARCHIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts INTEGER NOT NULL DEFAULT 0
);
