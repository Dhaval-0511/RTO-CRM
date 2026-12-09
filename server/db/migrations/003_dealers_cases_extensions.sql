ALTER TABLE rto_agents ADD COLUMN IF NOT EXISTS city TEXT;

CREATE TABLE IF NOT EXISTS dealers (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone      TEXT,
  city       TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_dealer_name_phone ON dealers (lower(name), COALESCE(phone,''));
CREATE INDEX IF NOT EXISTS trgm_dealer_name ON dealers USING gin (name gin_trgm_ops);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_dealers_updated') THEN
    CREATE TRIGGER trg_dealers_updated BEFORE UPDATE ON dealers
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

ALTER TABLE cases ADD COLUMN IF NOT EXISTS dealer_id BIGINT REFERENCES dealers(id) ON DELETE RESTRICT;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS tdd_status TEXT NOT NULL DEFAULT 'pending' CHECK (tdd_status IN ('ok', 'pending'));
ALTER TABLE cases ADD COLUMN IF NOT EXISTS tdd_date DATE;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS insurance_type TEXT NOT NULL DEFAULT 'old' CHECK (insurance_type IN ('old', 'new', 'transfer'));
ALTER TABLE cases ADD COLUMN IF NOT EXISTS insurance_transfer_status TEXT CHECK (insurance_transfer_status IN ('done', 'pending', 'hp', 'na'));

CREATE INDEX IF NOT EXISTS idx_cases_dealer ON cases (dealer_id);
CREATE INDEX IF NOT EXISTS idx_cases_tdd ON cases (tdd_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases (created_at DESC) WHERE deleted_at IS NULL;
