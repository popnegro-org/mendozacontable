-- PMV 02: document checklist foundation.
-- Apply only through the reviewed migration process; never run against production from this branch.
-- The API must set app.tenant_id transaction-locally after verifying identity and membership.

CREATE TABLE document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text CHECK (description IS NULL OR length(description) <= 500),
  work_type text NOT NULL CHECK (length(btrim(work_type)) BETWEEN 1 AND 80),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  active boolean NOT NULL DEFAULT true,
  created_by text NOT NULL CHECK (length(btrim(created_by)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, id, version),
  UNIQUE (tenant_id, work_type, name, version)
);

CREATE TABLE document_template_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  template_id uuid NOT NULL,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 160),
  category text CHECK (category IS NULL OR length(category) <= 80),
  position integer NOT NULL CHECK (position >= 0),
  required boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, template_id, id),
  UNIQUE (tenant_id, template_id, position),
  FOREIGN KEY (tenant_id, template_id)
    REFERENCES document_templates(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE client_document_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  client_id uuid NOT NULL,
  tax_period_id uuid NOT NULL,
  template_id uuid NOT NULL,
  template_version integer NOT NULL CHECK (template_version > 0),
  created_by text NOT NULL CHECK (length(btrim(created_by)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, id, template_id),
  UNIQUE (tenant_id, client_id, tax_period_id, template_id, template_version),
  FOREIGN KEY (tenant_id, client_id)
    REFERENCES clients(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, tax_period_id, client_id)
    REFERENCES tax_periods(tenant_id, id, client_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, template_id, template_version)
    REFERENCES document_templates(tenant_id, id, version) ON DELETE RESTRICT
);

CREATE TABLE client_document_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  checklist_id uuid NOT NULL,
  template_id uuid NOT NULL,
  template_item_id uuid,
  label_snapshot text NOT NULL CHECK (length(btrim(label_snapshot)) BETWEEN 1 AND 160),
  category_snapshot text CHECK (category_snapshot IS NULL OR length(category_snapshot) <= 80),
  required boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'received', 'observed', 'not_applicable')),
  note text CHECK (note IS NULL OR length(note) <= 500),
  updated_by text NOT NULL CHECK (length(btrim(updated_by)) BETWEEN 1 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, checklist_id, template_id)
    REFERENCES client_document_checklists(tenant_id, id, template_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, template_id, template_item_id)
    REFERENCES document_template_items(tenant_id, template_id, id) ON DELETE RESTRICT,
  CHECK (status <> 'observed' OR length(btrim(coalesce(note, ''))) > 0),
  CHECK (status <> 'not_applicable' OR length(btrim(coalesce(note, ''))) > 0)
);

CREATE INDEX document_templates_active_idx
  ON document_templates(tenant_id, active, work_type, name);
CREATE INDEX document_checklists_period_idx
  ON client_document_checklists(tenant_id, tax_period_id, client_id);
CREATE INDEX document_items_checklist_status_idx
  ON client_document_items(tenant_id, checklist_id, status);

ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_template_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_document_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_document_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE document_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE document_template_items FORCE ROW LEVEL SECURITY;
ALTER TABLE client_document_checklists FORCE ROW LEVEL SECURITY;
ALTER TABLE client_document_items FORCE ROW LEVEL SECURITY;

CREATE POLICY document_templates_tenant_isolation ON document_templates
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY document_template_items_tenant_isolation ON document_template_items
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY client_document_checklists_tenant_isolation ON client_document_checklists
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY client_document_items_tenant_isolation ON client_document_items
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
