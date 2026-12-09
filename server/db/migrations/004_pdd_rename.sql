DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='cases' AND column_name='tdd_status') THEN
    ALTER TABLE cases RENAME COLUMN tdd_status TO pdd_status;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='cases' AND column_name='tdd_date') THEN
    ALTER TABLE cases RENAME COLUMN tdd_date TO pdd_date;
  END IF;
END $$;
