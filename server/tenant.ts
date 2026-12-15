import postgres, { type TransactionSql } from 'postgres'

export interface TenantMembership {
  tenant_id: string
  legal_name: string
  tax_id: string | null
  role: 'owner' | 'accountant' | 'operator' | 'viewer'
}

export class TenantAccessError extends Error {
  constructor() {
    super('tenant_access_denied')
    this.name = 'TenantAccessError'
  }
}

export class TenantPermissionError extends Error {
  constructor() {
    super('tenant_permission_denied')
    this.name = 'TenantPermissionError'
  }
}

function createDatabase(databaseUrl: string) {
  return postgres(databaseUrl, { max: 1, connect_timeout: 5, idle_timeout: 5 })
}

export async function listTenantMemberships(databaseUrl: string, subject: string): Promise<TenantMembership[]> {
  const sql = createDatabase(databaseUrl)
  try {
    return await sql.begin(async (tx) => {
      await tx`select set_config('app.auth_subject', ${subject}, true)`
      return tx<TenantMembership[]> `
        select m.tenant_id, t.legal_name, t.tax_id, m.role
        from memberships m
        inner join tenants t on t.id = m.tenant_id
        where m.auth_subject = ${subject}
        order by t.legal_name
      `
    })
  } finally {
    await sql.end({ timeout: 1 })
  }
}

export async function withTenantContext<T>(
  databaseUrl: string,
  subject: string,
  tenantId: string,
  operation: (tx: TransactionSql, role: TenantMembership['role']) => Promise<T>,
): Promise<T> {
  const sql = createDatabase(databaseUrl)
  try {
    return await sql.begin(async (tx) => {
      await tx`select set_config('app.auth_subject', ${subject}, true)`
      const [membership] = await tx<{ role: TenantMembership['role'] }[]> `
        select role
        from memberships
        where tenant_id = ${tenantId}::uuid and auth_subject = ${subject}
        limit 1
      `
      if (!membership) throw new TenantAccessError()

      // The tenant ID is accepted only after a membership lookup using the verified JWT subject.
      // SET LOCAL semantics are provided by set_config(..., true) inside this transaction.
      await tx`select set_config('app.tenant_id', ${tenantId}, true)`
      return operation(tx, membership.role)
    }) as unknown as T
  } finally {
    await sql.end({ timeout: 1 })
  }
}
