# Headers

Lens sends the selected tenant and user to your app as HTTP headers. Which headers, and what else your app needs
beside them, is the app's business, so the backend describes it and Lens follows. You can still add headers of your own
and override what the backend suggests.

## What Lens sends

| Header | When |
| --- | --- |
| The tenant header (`x-cratis-tenant-id` unless the backend names another) | A tenant is selected |
| `X-MS-CLIENT-PRINCIPAL`, `-ID` and `-NAME` | A user is selected, unless the backend replaces them |
| Each additional header | Its value can be filled for the selected user and tenant |
| `x-cratis-rehearsal` | A rehearsal is selected on a host reached directly (see [Rehearsals and Availability](../Rehearsals/index.md)) |
| `x-cratis-availability-overrides` | Availability is overridden on a host reached directly, as the v1 bitset |

Behind AuthProxy, Lens sends none of these: AuthProxy strips them, along with the identity headers, and writes the
rehearsal and overrides itself from what you selected through it.

Headers are added to XHR and WebSocket requests to the app, and to the navigation to its own pages (the origin of the page you are on), as before (see the [project README](../../../README.md)).

## What the backend describes: `GET /.cratis/context`

When the popup opens on an Arc application, Lens reads `GET /.cratis/context`, next to `/.cratis/users` and
`/.cratis/tenants`. The response is the same for every Arc implementation:

```json
{
  "tenantHeader": "x-cratis-tenant-id",
  "replaceIdentityHeaders": false,
  "headers": [
    { "name": "x-client-id", "value": "{user.id}", "description": "The subject the gateway authenticated" },
    { "name": "x-org-id", "value": "{user.claims.org_id}", "description": "The organisation of the user" }
  ]
}
```

| Property | Meaning |
| --- | --- |
| `tenantHeader` | The header that selects the tenant. `null` when the backend does not select the tenant by a header (a subdomain, say): Lens then sends no tenant header. |
| `replaceIdentityHeaders` | `true` when the backend's own identity headers are in `headers`, and Lens should leave out the Microsoft ones. Use it for an identity provider that does not read `x-ms-client-principal*`. |
| `headers` | Headers to add, each with a name, a value that may use variables, and a description. |

A backend without the route (404) is an older Arc: Lens keeps its defaults. Lens never trusts the response for more than
header names and values, and the route follows the same exposure as the user and tenant routes (development, by default).

## Variables

A value is text with `{variable}` placeholders, filled when Lens builds the request:

| Variable | Value |
| --- | --- |
| `{user.id}`, `{user.name}`, `{user.displayName}` | The selected user |
| `{user.roles}` | The roles, comma separated |
| `{user.identityProvider}` | The identity provider |
| `{user.claims.<type>}` | The value of the claim of that type |
| `{user.details.<key>}` | A property of the user's identity details |
| `{user.clientPrincipal}` | The Microsoft client principal (base64 JSON) |
| `{tenant.id}`, `{tenant.name}` | The selected tenant |

A header whose value uses a variable Lens cannot fill (no user selected, a claim the user does not have) is **left out**
of the request, rather than sent empty.

## Overriding and adding

Open **Settings → Headers**.

- A header from the backend shows an `Arc` badge and the backend's value. Edit the value to override it; it then shows
  `Overridden`, and the reset button returns the backend's value. A refresh keeps your override, and takes a new default
  for a header you did not change.
- Add your own header with a name and a value. It is a `Custom` header: it survives every refresh, and you remove it with
  the trash button.
- Everything is stored in the extension's local storage, per browser profile.

## Example

An app behind a gateway that reads `x-client-id`, `x-user-id`, `x-user-name` and `x-org-id` describes them once, and
selecting a user in Lens sets all four. Selecting a user with the claim `org_id` of `org-7` sends `x-org-id: org-7`; a user
without it sends no `x-org-id` at all.

Language guides: [C#](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/identity/development-and-topologies.md),
[Kotlin and Java](https://github.com/Cratis/Arc.Kotlin/blob/main/Documentation/guides/development-users-and-tenants.md),
[Python](https://github.com/Cratis/Arc.Python), [TypeScript](https://github.com/Cratis/Arc.TypeScript),
[Elixir](https://github.com/Cratis/Arc.Elixir/blob/main/Documentation/tenancy.md).
