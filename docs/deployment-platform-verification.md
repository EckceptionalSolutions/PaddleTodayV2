# Azure deployment perimeter verification

Status: required platform-side release evidence

Hosting update, November 5, 2026: Cloudflare now serves the frontend and proxies the unchanged App Service API; the Azure Static Web App was retired. Public HTTPS, www redirects, authenticated requests and mobile associations passed verification. See the [current hosting evidence](audits/frontend-production-rollout-2026-11-05.md). Older Azure/SWA observations below are historical; this cost-saving rollout did not change App Service or SCM network restrictions.

The application and deployment package are ready for verification, but these controls depend on the Azure subscription and are not provable from the repository alone. The platform owner should run the checks below against the production resource group and attach the redacted output to the deployment run record.

## App Service origin and TLS

1. Identify the intended public ingress for the deployed revision. The production web and API path runs through Cloudflare. Record any separately approved direct-origin path before assessing App Service restrictions.
2. Confirm App Service access restrictions allow the intended ingress addresses/service tag and deny direct Internet access. Record the rule priority, action, and source service tag/IP range.
3. Confirm the production hostname has a valid certificate, TLS 1.2 or newer, and HTTP-to-HTTPS redirect. Record the certificate hostname and expiry without exporting private material.
4. Request `/api/health/ready` through the public origin and the direct App Service hostname. The direct request must be denied or otherwise inaccessible when the architecture requires a private origin.
5. Run `DEPLOYMENT_BASE_URL=https://paddletoday.com npm run deployment:smoke` and record the HSTS header (`max-age=31536000; includeSubDomains`) from the public response.

Useful read-only commands (fill in the named resource values):

```sh
az webapp config access-restriction show --resource-group <rg> --name <api-app>
az webapp config appsettings list --resource-group <rg> --name <api-app> --query "[?name=='WEBSITE_HTTPLOGGING_ENABLED']"
az webapp config ssl show --resource-group <rg> --name <api-app>
az webapp config ssl binding list --resource-group <rg> --name <api-app>
```

## Storage IAM and SAS scope

- The API and snapshot worker identities must have only the blob data permissions required for their containers and operations.
- SAS tokens must be short-lived, HTTPS-only, scoped to the required container/blob paths, and limited to the required permissions. Do not place account keys or unrestricted SAS tokens in application settings or logs.
- Record the role assignment principal, scope, expiry, protocol, permissions, and the container/path covered by each production credential. Redact token values.

Useful read-only commands:

```sh
az role assignment list --scope <storage-resource-id> --include-inherited --all
az storage container show-permission --account-name <account> --name <container> --auth-mode login
az storage account show --resource-group <rg> --name <account> --query "{httpsOnly:enableHttpsTrafficOnly,minTlsVersion:minTlsVersion,allowSharedKeyAccess:allowSharedKeyAccess}"
```

Record any exception with an owner, reason, expiry, and compensating control. Re-run this verification after changing ingress, identity, storage, or certificate configuration.

## Running the platform preflight

`npm run deployment:azure:verify` checks App Service and storage settings and still queries the former Static Web App backend and hostname. A failure for the retired resource does not establish the current public hostname’s status. Use the App Service and storage checks above, then verify the public domain through Cloudflare. [Preflight source](../scripts/azure-platform-preflight.mjs) · [September verification record](audits/azure-perimeter-2026-09-04.md)

Before restricting SCM or changing storage authorization, verify how the deployment workflow authenticates and how the API, worker and maintenance jobs access each container. Test replacement access before retiring credentials or changing network rules.
