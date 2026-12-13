-- Ephemeral PostgreSQL integration test for tenant isolation and relational integrity.
-- Run only against a disposable database after 0001_initial.sql.

BEGIN;

CREATE ROLE app_runtime NOLOGIN;
GRANT USAGE ON SCHEMA public TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;

INSERT INTO tenants (id, legal_name, tax_id) VALUES
  ('00000000-0000-4000-8000-000000000001', 'Tenant A', '30123456781'),
  ('00000000-0000-4000-8000-000000000002', 'Tenant B', '30712345679');

INSERT INTO memberships (tenant_id, auth_subject, role) VALUES
  ('00000000-0000-4000-8000-000000000001', 'subject-a', 'owner'),
  ('00000000-0000-4000-8000-000000000002', 'subject-b', 'owner');

INSERT INTO clients (id, tenant_id, legal_name, tax_id) VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Client A1', '30123456781'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Client A2', '30712345679'),
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'Client B1', '30555555556');

INSERT INTO tax_periods (id, tenant_id, client_id, period) VALUES
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '202611'),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '202611'),
  ('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '202611');

SET LOCAL ROLE app_runtime;
SELECT set_config('app.auth_subject', 'subject-a', true);

DO $$
BEGIN
  IF (SELECT count(*) FROM tenants) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: authenticated subject can see another tenant';
  END IF;
  IF (SELECT count(*) FROM memberships) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: membership lookup returned an unexpected tenant set';
  END IF;
END
$$;

SELECT set_config('app.tenant_id', '00000000-0000-4000-8000-000000000001', true);

DO $$
BEGIN
  IF (SELECT count(*) FROM clients) <> 2 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see exactly its two clients';
  END IF;
  IF (SELECT count(*) FROM tax_periods) <> 2 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see exactly its two periods';
  END IF;

  BEGIN
    INSERT INTO clients (tenant_id, legal_name, tax_id)
    VALUES ('00000000-0000-4000-8000-000000000002', 'Cross-tenant write', '30666666665');
    RAISE EXCEPTION 'RLS failure: cross-tenant insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO imports (tenant_id, client_id, tax_period_id, source_name, source_type, sha256)
    VALUES (
      '00000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002',
      'cross-client.csv',
      'csv',
      repeat('a', 64)
    );
    RAISE EXCEPTION 'Integrity failure: import linked to another client period';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO invoices (
      tenant_id, client_id, tax_period_id, issuer_cuit, document_type,
      point_of_sale, document_number, issued_on, net_amount, vat_amount, total_amount
    ) VALUES (
      '00000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002',
      '30123456781', 'Factura A', 1, 1, DATE '2026-11-10', 100, 21, 121
    );
    RAISE EXCEPTION 'Integrity failure: invoice linked to another client period';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$$;

ROLLBACK;
