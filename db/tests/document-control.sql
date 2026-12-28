-- Run after 0001_initial.sql and 0002_document_control.sql as the schema owner.
\set ON_ERROR_STOP on

DO $$
DECLARE
  v_tenant_id uuid;
  v_client_id uuid;
  v_period_id uuid;
  v_template_id uuid;
  v_checklist_id uuid;
BEGIN
  INSERT INTO tenants (legal_name, tax_id)
  VALUES ('QA Mendoza Contable Documentos', '30123456789')
  RETURNING id INTO v_tenant_id;

  INSERT INTO clients (tenant_id, legal_name, tax_id)
  VALUES (v_tenant_id, 'Cliente QA Documentos', '30987654321')
  RETURNING id INTO v_client_id;

  INSERT INTO tax_periods (tenant_id, client_id, period)
  VALUES (v_tenant_id, v_client_id, '202612')
  RETURNING id INTO v_period_id;

  INSERT INTO document_templates (tenant_id, name, work_type, created_by)
  VALUES (v_tenant_id, 'Plantilla QA', 'monthly_accounting', 'qa|synthetic')
  RETURNING id INTO v_template_id;

  INSERT INTO document_template_items (tenant_id, template_id, label, position)
  VALUES (v_tenant_id, v_template_id, 'Libro IVA ventas', 0);

  INSERT INTO client_document_checklists
    (tenant_id, client_id, tax_period_id, template_id, template_version, created_by)
  VALUES (v_tenant_id, v_client_id, v_period_id, v_template_id, 1, 'qa|synthetic')
  RETURNING id INTO v_checklist_id;

  INSERT INTO client_document_items
    (tenant_id, checklist_id, template_id, label_snapshot, updated_by, status, note)
  VALUES (v_tenant_id, v_checklist_id, v_template_id, 'Libro IVA ventas', 'qa|synthetic', 'observed', 'Revisar período');

  IF (SELECT count(*) FROM client_document_items
      WHERE tenant_id = v_tenant_id AND checklist_id = v_checklist_id) <> 1 THEN
    RAISE EXCEPTION 'document checklist item fixture was not persisted';
  END IF;

  BEGIN
    INSERT INTO client_document_items
      (tenant_id, checklist_id, template_id, label_snapshot, updated_by, status)
    VALUES (v_tenant_id, v_checklist_id, v_template_id, 'Estado inválido', 'qa|synthetic', 'observed');
    RAISE EXCEPTION 'observed item without note should fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO client_document_items
      (tenant_id, checklist_id, template_id, label_snapshot, updated_by, status, note)
    VALUES (v_tenant_id, v_checklist_id, v_template_id, 'Nota vacía', 'qa|synthetic', 'observed', '   ');
    RAISE EXCEPTION 'observed item with whitespace-only note should fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO client_document_items
      (tenant_id, checklist_id, template_id, label_snapshot, updated_by, status, note)
    VALUES (v_tenant_id, v_checklist_id, v_template_id, 'Motivo vacío', 'qa|synthetic', 'not_applicable', '   ');
    RAISE EXCEPTION 'not-applicable item with whitespace-only reason should fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO client_document_checklists
      (tenant_id, client_id, tax_period_id, template_id, template_version, created_by)
    VALUES (v_tenant_id, v_client_id, v_period_id, v_template_id, 1, 'qa|synthetic');
    RAISE EXCEPTION 'duplicate checklist should fail';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END $$;
