CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE user_role   AS ENUM ('admin','staff');
CREATE TYPE work_status AS ENUM ('pending','in_progress','done','not_applicable');

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT NOT NULL,
  email         CITEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'staff',
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE finance_companies (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone      TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_finance_name ON finance_companies (lower(name));

CREATE TABLE rto_agents (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone      TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_agent_name_phone ON rto_agents (lower(name), COALESCE(phone,''));

CREATE TABLE customers (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE cases (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id        BIGINT NOT NULL REFERENCES customers(id)         ON DELETE RESTRICT,
  car_number         TEXT   NOT NULL CHECK (car_number ~ '^[A-Z0-9]{4,12}$'),
  finance_company_id BIGINT REFERENCES finance_companies(id)          ON DELETE RESTRICT,
  rto_agent_id       BIGINT REFERENCES rto_agents(id)                 ON DELETE RESTRICT,

  finance_noc_status     work_status NOT NULL DEFAULT 'pending',
  finance_noc_date       DATE,
  hp_cancel_status       work_status NOT NULL DEFAULT 'pending',
  hp_cancel_date         DATE,
  hp_transfer_status     work_status NOT NULL DEFAULT 'pending',
  hp_transfer_date       DATE,
  hp_enter_status        work_status NOT NULL DEFAULT 'pending',
  hp_enter_date          DATE,
  permit_fitness_status  work_status NOT NULL DEFAULT 'pending',
  permit_fitness_date    DATE,
  dealer_roc_status      work_status NOT NULL DEFAULT 'pending',
  dealer_roc_date        DATE,

  notes       TEXT,
  created_by  BIGINT REFERENCES users(id),
  updated_by  BIGINT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_cases_car_active ON cases (car_number) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_customer ON cases (customer_id);
CREATE INDEX idx_cases_finance  ON cases (finance_company_id);
CREATE INDEX idx_cases_agent    ON cases (rto_agent_id);
CREATE INDEX idx_cases_updated  ON cases (updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_pending_hp_cancel ON cases (hp_cancel_status) WHERE deleted_at IS NULL;

CREATE INDEX trgm_customer_name ON customers         USING gin (name gin_trgm_ops);
CREATE INDEX trgm_car_number    ON cases             USING gin (car_number gin_trgm_ops);
CREATE INDEX trgm_finance_name  ON finance_companies USING gin (name gin_trgm_ops);
CREATE INDEX trgm_agent_name    ON rto_agents        USING gin (name gin_trgm_ops);

CREATE TABLE audit_logs (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id),
  entity      TEXT NOT NULL,
  entity_id   BIGINT NOT NULL,
  action      TEXT NOT NULL CHECK (action IN ('create','update','delete')),
  changes     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_logs (entity, entity_id, created_at DESC);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['users','finance_companies','rto_agents','customers','cases'] LOOP
    EXECUTE format('CREATE TRIGGER trg_%I_updated BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP; END $$;
