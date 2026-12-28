-- Ephemeral PostgreSQL integration test for tenant isolation and relational integrity.
-- Run only against a disposable database after 0001_initial.sql and 0002_document_control.sql.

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

INSERT INTO imports (id, tenant_id, client_id, tax_period_id, source_name, source_type, sha256, row_count) VALUES
  ('41000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   'iva-tenant-a.csv', 'csv', repeat('a', 64), 1),
  ('42000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
   'iva-tenant-b.csv', 'csv', repeat('b', 64), 1);

INSERT INTO invoices (
  id, tenant_id, client_id, tax_period_id, import_id, issuer_cuit, document_type,
  point_of_sale, document_number, issued_on, net_amount, vat_amount, total_amount,
  fiscal_component, computable
) VALUES
  ('43000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   '41000000-0000-4000-8000-000000000001', '30123456781', 'Factura A', 1, 1001,
   DATE '2026-11-10', 1000.00, 210.00, 1210.00, 'credit', true),
  ('44000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
   '42000000-0000-4000-8000-000000000002', '30712345679', 'Factura A', 1, 2001,
   DATE '2026-11-11', 2000.00, 420.00, 2420.00, 'debit', true);

INSERT INTO document_templates (id, tenant_id, name, work_type, created_by) VALUES
  ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Template A', 'monthly_accounting', 'subject-a'),
  ('60000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'Template B', 'monthly_accounting', 'subject-b');

INSERT INTO document_template_items (id, tenant_id, template_id, label, position) VALUES
  ('70000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Requirement A', 0),
  ('80000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'Requirement B', 0);

INSERT INTO client_document_checklists
  (id, tenant_id, client_id, tax_period_id, template_id, template_version, created_by)
VALUES
  ('90000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   '50000000-0000-4000-8000-000000000001', 1, 'subject-a');

INSERT INTO client_document_items
  (id, tenant_id, checklist_id, template_id, template_item_id, label_snapshot, updated_by)
VALUES
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000001', 'Requirement A', 'subject-a');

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
  IF (SELECT count(*) FROM imports) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its own IVA import';
  END IF;
  IF (SELECT count(*) FROM invoices) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its own IVA invoices';
  END IF;
  IF (SELECT count(*) FROM document_templates) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its document template';
  END IF;
  IF (SELECT count(*) FROM document_template_items) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its template item';
  END IF;
  IF (SELECT count(*) FROM client_document_checklists) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its document checklist';
  END IF;
  IF (SELECT count(*) FROM client_document_items) <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A should see only its checklist items';
  END IF;

  BEGIN
    INSERT INTO document_templates (tenant_id, name, work_type, created_by)
    VALUES ('00000000-0000-4000-8000-000000000002', 'Cross-tenant template', 'monthly_accounting', 'subject-a');
    RAISE EXCEPTION 'RLS failure: cross-tenant document template insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO client_document_checklists
      (tenant_id, client_id, tax_period_id, template_id, template_version, created_by)
    VALUES (
      '00000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001',
      1,
      'subject-a'
    );
    RAISE EXCEPTION 'Integrity failure: checklist linked to another tenant template';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO clients (tenant_id, legal_name, tax_id)
    VALUES ('00000000-0000-4000-8000-000000000002', 'Cross-tenant write', '30666666665');
    RAISE EXCEPTION 'RLS failure: cross-tenant client insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO invoices (
      tenant_id, client_id, tax_period_id, issuer_cuit, document_type,
      point_of_sale, document_number, issued_on, net_amount, vat_amount, total_amount
    ) VALUES (
      '00000000-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000001',
      '30712345679', 'Factura A', 1, 9999, DATE '2026-11-12', 100, 21, 121
    );
    RAISE EXCEPTION 'RLS failure: cross-tenant invoice insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO invoices (
      tenant_id, client_id, tax_period_id, issuer_cuit, document_type,
      point_of_sale, document_number, issued_on, net_amount, vat_amount, total_amount
    ) VALUES (
      '00000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '30123456781', 'Factura A', 1, 1001, DATE '2026-11-10', 1000, 210, 1210
    );
    RAISE EXCEPTION 'Integrity failure: duplicate IVA invoice should be rejected across imports';
  EXCEPTION WHEN unique_violation THEN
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
