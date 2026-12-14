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
| `x-cratis-rehearsal` | A rehearsal is selected on a host reached directly (see [Rehearsals](../Rehearsals/index.md)) |
| `x-cratis-availability-overrides` | Availability is overridden on a host reached directly, as the v1 bitset (see [Availability](../Availability/index.md)) |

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

## Declare the headers in your Arc application

You declare the headers once, in the application, with the Arc development context. Every Lens user of the application
then gets them, with no setup in the browser. In C#:

```csharp
builder.AddCratisArc(options =>
{
    options.DevelopmentContext.Headers.Add(new DevelopmentHeader
    {
        Name = "x-client-id",
        Value = "{user.id}",
        Description = "The subject the gateway authenticated"
    });
    options.DevelopmentContext.Headers.Add(new DevelopmentHeader { Name = "x-org-id", Value = "{user.claims.org_id}" });
});
```

The same declaration in configuration, under `Cratis:Arc`:

```json
{
  "Cratis": {
    "Arc": {
      "DevelopmentContext": {
        "ReplaceIdentityHeaders": false,
        "Headers": [
          { "Name": "x-client-id", "Value": "{user.id}", "Description": "The subject the gateway authenticated" }
        ]
      }
    }
  }
}
```

| Arc setting | Shows up in Lens as |
| --- | --- |
| `DevelopmentContext.Headers` | The `headers` list: one `Arc` header each, with its description and default value |
| `DevelopmentContext.ReplaceIdentityHeaders` | `replaceIdentityHeaders`: Lens leaves out the Microsoft `x-ms-client-principal*` headers |
| `Tenancy.HttpHeader`, when the tenant resolver is the header resolver | `tenantHeader`: the header that carries the tenant. Any other resolver reports `null` and Lens sends no tenant header |

The route is served with the other discovery routes, so it follows the same
[exposure settings](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/introspection/index.md#production-access).
See [Development context](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/identity/development-and-topologies.md#development-context)
and the [configuration reference](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/configuration/index.md)
for the setting names, and [tenancy resolvers](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/tenancy/resolvers.md)
for the tenant header.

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
- Add your own header with a name and a value. It carries no `Arc` badge: it survives every refresh, and you remove it with
  the trash button.
- Everything is stored in the extension's local storage, per browser profile.

![Lens Settings, Headers tab: x-client-id with the Arc badge, x-org-id overridden to a tenant variable with the Arc and
Overridden badges and a reset button, and the custom header x-debug](images/lens-settings-headers.png)

![Lens Settings, Headers tab scrolled down: the overridden x-org-id, the custom x-debug header with its delete button
and the fields for adding a header, above the Variables list](images/lens-settings-headers-add.png)

## Example

An app behind a gateway that reads `x-client-id`, `x-user-id`, `x-user-name` and `x-org-id` describes them once, and
selecting a user in Lens sets all four. Selecting a user with the claim `org_id` of `org-7` sends `x-org-id: org-7`; a user
without it sends no `x-org-id` at all.

Language guides: [C#](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/identity/development-and-topologies.md),
[Kotlin and Java](https://github.com/Cratis/Arc.Kotlin/blob/main/Documentation/guides/development-users-and-tenants.md),
[Python](https://github.com/Cratis/Arc.Python), [TypeScript](https://github.com/Cratis/Arc.TypeScript),
[Elixir](https://github.com/Cratis/Arc.Elixir/blob/main/Documentation/tenancy.md).
