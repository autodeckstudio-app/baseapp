// The one place the backend names the tenant. Everything else imports TENANT_ID,
// so a future rename changes FIRST_TENANT_ID in @autodeck/core and nothing else.
import { FIRST_TENANT_ID } from "@autodeck/core";
export const TENANT_ID: string = FIRST_TENANT_ID;
