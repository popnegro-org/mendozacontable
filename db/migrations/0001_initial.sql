-- Mendoza Contable PMV: tenant-scoped persistence baseline.
-- Apply with a migration owner; the runtime role must not own these tables.
-- Every request must set app.tenant_id transaction-locally before querying.

CREATE TABLE IF NOT EXISTS tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL,
  tax_id varchar(11),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenants_tax_id_format CHECK (tax_id IS NULL OR tax_id ~ '^[0-9]{11}$')
);

CREATE TABLE IF NOT EXISTS memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  auth_subject text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'accountant', 'operator', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, auth_subject),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_name text NOT NULL,
  tax_id varchar(11) NOT NULL,
  email text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, tax_id),
  CONSTRAINT clients_tax_id_format CHECK (tax_id ~ '^[0-9]{11}$')
);

CREATE TABLE IF NOT EXISTS tax_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL,
  tax_type text NOT NULL DEFAULT 'IVA' CHECK (tax_type IN ('IVA')),
  period char(6) NOT NULL CHECK (period ~ '^[0-9]{4}(0[1-9]|1[0-2])$'),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'processing', 'review', 'approved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, id, client_id),
  UNIQUE (tenant_id, client_id, tax_type, period),
  FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL,
  tax_period_id uuid NOT NULL,
  source_name text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('csv', 'xlsx', 'arca')),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'validated', 'rejected', 'processed')),
  row_count integer NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, client_id, sha256),
  UNIQUE (tenant_id, id, client_id, tax_period_id),
  FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, tax_period_id, client_id) REFERENCES tax_periods(tenant_id, id, client_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL,
  tax_period_id uuid NOT NULL,
  import_id uuid,
  issuer_cuit varchar(11) NOT NULL CHECK (issuer_cuit ~ '^[0-9]{11}$'),
  document_type text NOT NULL,
  point_of_sale integer NOT NULL CHECK (point_of_sale > 0),
  document_number bigint NOT NULL CHECK (document_number > 0),
  issued_on date NOT NULL,
  net_amount numeric(18,2) NOT NULL CHECK (net_amount >= 0),
  vat_amount numeric(18,2) NOT NULL CHECK (vat_amount >= 0),
  total_amount numeric(18,2) NOT NULL CHECK (total_amount >= 0),
  fiscal_component text CHECK (fiscal_component IN ('debit', 'credit')),
  computable boolean NOT NULL DEFAULT false,
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, client_id, issuer_cuit, document_type, point_of_sale, document_number),
  FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, tax_period_id, client_id) REFERENCES tax_periods(tenant_id, id, client_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, import_id, client_id, tax_period_id) REFERENCES imports(tenant_id, id, client_id, tax_period_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  actor_subject text NOT NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS memberships_subject_idx ON memberships(auth_subject);
CREATE INDEX IF NOT EXISTS clients_tenant_active_idx ON clients(tenant_id, active);
CREATE INDEX IF NOT EXISTS tax_periods_client_period_idx ON tax_periods(tenant_id, client_id, period);
CREATE INDEX IF NOT EXISTS imports_period_created_idx ON imports(tenant_id, tax_period_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_period_date_idx ON invoices(tenant_id, tax_period_id, issued_on);
CREATE INDEX IF NOT EXISTS audit_events_tenant_created_idx ON audit_events(tenant_id, created_at DESC);

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE clients FORCE ROW LEVEL SECURITY;
ALTER TABLE tax_periods FORCE ROW LEVEL SECURITY;
ALTER TABLE imports FORCE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;

CREATE POLICY tenants_member_read ON tenants
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.tenant_id = tenants.id
      AND m.auth_subject = nullif(current_setting('app.auth_subject', true), '')
  ));

-- The API sets app.auth_subject from a verified identity token, reads memberships,
-- then sets app.tenant_id inside the same transaction after tenant selection.
CREATE POLICY memberships_identity_lookup ON memberships
  FOR SELECT
  USING (auth_subject = nullif(current_setting('app.auth_subject', true), ''));
CREATE POLICY memberships_tenant_isolation ON memberships
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY clients_tenant_isolation ON clients
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY tax_periods_tenant_isolation ON tax_periods
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY imports_tenant_isolation ON imports
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY invoices_tenant_isolation ON invoices
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY audit_events_tenant_isolation ON audit_events
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
