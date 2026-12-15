import postgres from 'postgres'
import { isValidCuit } from './client-validation.js'

function requiredValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

async function provisionTenant() {
  const databaseUrl = requiredValue('PROVISIONING_DATABASE_URL')
  const legalName = requiredValue('TENANT_LEGAL_NAME')
  const subject = requiredValue('TENANT_AUTH_SUBJECT')
  const rawTaxId = process.env.TENANT_TAX_ID?.trim() ?? ''
  const taxId = rawTaxId ? rawTaxId.replace(/\D/g, '') : null

  if (legalName.length > 200) throw new Error('TENANT_LEGAL_NAME must be 200 characters or fewer.')
  if (subject.length > 255) throw new Error('TENANT_AUTH_SUBJECT must be 255 characters or fewer.')
  if (taxId && !isValidCuit(taxId)) throw new Error('TENANT_TAX_ID must be a valid CUIT.')

  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 5, idle_timeout: 5 })
  try {
    const [role] = await sql<{ rolsuper: boolean; rolbypassrls: boolean }[]> `
      select r.rolsuper, r.rolbypassrls
      from pg_roles r
      where r.rolname = current_user
    `
    if (!role || (!role.rolsuper && !role.rolbypassrls)) {
      throw new Error('Provisioning requires a controlled database role with BYPASSRLS; never use app_runtime.')
    }

    const [existing] = await sql<{ id: string }[]> `
      select t.id
      from memberships m
      inner join tenants t on t.id = m.tenant_id
      where m.auth_subject = ${subject}
        and t.legal_name = ${legalName}
        and t.tax_id is not distinct from ${taxId}
      limit 1
    `
    if (existing) {
      console.info(`Tenant already provisioned: ${existing.id}`)
      return
    }

    const tenant = await sql.begin(async (tx) => {
      const [created] = await tx<{ id: string }[]> `
        insert into tenants (legal_name, tax_id)
        values (${legalName}, ${taxId})
        returning id
      `
      await tx`
        insert into memberships (tenant_id, auth_subject, role)
        values (${created.id}::uuid, ${subject}, 'owner')
      `
      await tx`
        insert into audit_events (tenant_id, actor_subject, action, resource_type, resource_id)
        values (${created.id}::uuid, ${subject}, 'tenant.provisioned', 'tenant', ${created.id}::uuid)
      `
      return created
    })

    console.info(`Tenant provisioned: ${tenant.id}`)
  } finally {
    await sql.end({ timeout: 1 })
  }
}

void provisionTenant().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown provisioning error'
  console.error(message)
  process.exitCode = 1
})
