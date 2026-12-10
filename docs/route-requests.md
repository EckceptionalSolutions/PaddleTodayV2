# Route Requests Storage

Route requests are written by `/api/river-request` and `/api/route-request`, then read by the admin page at `/admin/`.

## App Service Settings

Set these on the Node API App Service:

- `ROUTE_REQUESTS_CONTAINER_SAS_URL`
- `ROUTE_REQUESTS_BLOB_PREFIX=route-requests`
- `ACS_EMAIL_CONNECTION_STRING`
- `ROUTE_REPLIES_FROM_EMAIL`
- `ROUTE_REPLIES_REPLY_TO_EMAIL`

The SAS must be container-scoped and include at least read, create, write, and list permissions. Use `racwdl` so the admin page can list requests and reply metadata can be written back to the request blob.

`ROUTE_REPLIES_FROM_EMAIL` must use a sender username configured on the Azure Communication Services Email domain. The current Paddle Today email domain has `DoNotReply@paddletoday.com`, `jeff@paddletoday.com`, and `route-requests@paddletoday.com` configured.

Use `route-requests@paddletoday.com` for both `ROUTE_REPLIES_FROM_EMAIL` and `ROUTE_REPLIES_REPLY_TO_EMAIL`. Azure Communication Services handles outbound email only, so configure `route-requests@paddletoday.com` as a mailbox, alias, or forwarder with the domain email provider if inbound replies should reach Paddle Today.

If `ROUTE_REQUESTS_CONTAINER_SAS_URL` is not set, the app falls back to local storage under `.local/route-requests`.

## Provisioning

If Azure CLI is authenticated, provision the container and print the needed App Service settings with:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\provision-route-requests.ps1 -StorageAccount <storage-account-name>
```

## Feedback and moderation settings

- `FEEDBACK_CONTAINER_SAS_URL` (optional; falls back to `ROUTE_REQUESTS_CONTAINER_SAS_URL`)
- `FEEDBACK_BLOB_PREFIX` (optional; defaults to `app-feedback`)
- `FEEDBACK_TO_EMAIL` (optional; defaults to `hello@paddletoday.com`)
- `FEEDBACK_FROM_EMAIL` (optional; falls back to an existing configured ACS sender)
- `FEEDBACK_EMAIL_PROVIDER` (optional, `azure`, `log`, or `disabled`)
- `ROUTE_CONTRIBUTIONS_CONTAINER_SAS_URL`
- `ROUTE_CONTRIBUTIONS_BLOB_PREFIX`
- `PADDLETODAY_ADMIN_PASSWORD`
- `PADDLETODAY_ADMIN_SESSION_SECRET`
- `TRUSTED_PROXY_IPS` (optional; comma-separated proxy addresses allowed to supply `X-Forwarded-For`)
- `ROUTE_REPLIES_EMAIL_PROVIDER` (optional, `azure` or `log`)
