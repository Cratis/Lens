# Rehearsals and Availability

A rehearsal is a stage inside the production deployment of a Cratis Arc application: its own configuration, its own
availability preset and its own data. The application declares its rehearsals; you choose one per browser, and
production is the default. Use Lens to switch a page into a rehearsal, to see at a glance that you are in one, and to
switch parts of the application on or off for your browser only.

## Where Lens reaches the application

Lens asks two questions when you open the popup on an Arc application:

1. `GET /.cratis/switching` on the page's origin. Only AuthProxy answers it, so an answer with `"proxy": true` means the
   page is **behind AuthProxy**. Lens then makes every switching request from inside the page, with the session
   cookie AuthProxy expects, and never sends a rehearsal, overrides or identity header: AuthProxy strips them all.
2. `GET /.cratis/me` on the application. Arc reports the current rehearsal and what you may switch: the tenant, the
   rehearsal and the user as `selectable`, `fixed` or `not-allowed`, and the availability override permission as
   `none`, `narrow` or `widen`.

Without an AuthProxy answer, the Arc host is **reached directly**. Lens then sends the rehearsal and the overrides
itself, as the `x-cratis-rehearsal` and `x-cratis-availability-overrides` headers, through the same browser rules that
carry the tenant and user (see [Headers](../Headers/index.md)). A Development host accepts them; any other host decides
per request through the application's switching policy, and refuses a rehearsal it does not allow with `403`.

## Switch into a rehearsal

1. Open Lens on the application and select **Context**.
2. Choose a rehearsal under **Rehearsal**. The list holds production and the rehearsals the application declares at
   `GET /.cratis/rehearsals`. Lens never lists or selects an application's branches.
3. Let the page reload into the rehearsal.

| Path | What happens |
| --- | --- |
| Behind AuthProxy | Lens posts `{ "rehearsal": "Staging" }` to `POST /.cratis/select-rehearsal` from the page. AuthProxy confirms the choice with the application, keeps it in its sealed cookie for your account, and Lens reloads the page. Choosing **Production** posts `{ "rehearsal": null }`. |
| Reached directly | Lens keeps the rehearsal for the page's origin and sends it as `x-cratis-rehearsal`. The service worker installs the rule, then reloads the application's tabs. The identity cookie stays: a rehearsal is not an identity. |

While a page runs in a rehearsal, Lens draws a semi-transparent watermark over it, reading **REHEARSAL · Staging**,
with a badge at the top and a red edge. The watermark lets every click, scroll and selection through. It disappears when
you go back to production. Behind AuthProxy, the page asks AuthProxy for the current rehearsal each time it loads, so an
expired or refused selection removes the watermark too.

A rehearsal chosen for one application is never sent to another: the selection belongs to the origin it was made on.
An application refuses a request in a rehearsal it does not declare with `403`, so this keeps a rehearsal from one
application from breaking the next one you open.

## Why a switch is unavailable

Lens shows only what you can switch, and says why when you cannot:

| Shown | Why |
| --- | --- |
| No user selector | The user is fixed: behind AuthProxy you are who you signed in as, and in production the user is never switched. |
| The tenant selector is disabled | The application does not allow switching tenants, or the page is behind AuthProxy, where its own tenant selection chooses the tenant. |
| The rehearsal selector is disabled | The operator has not enabled rehearsal selection in AuthProxy (`Rehearsals:Selection:Enabled`), the application does not allow you to switch (`AllowRehearsalSwitching` and its policy), the application declares no rehearsals, or it runs an Arc version without rehearsals. |

Leaving a rehearsal for production is always offered, even when switching is closed.

## Override availability for your browser

Open **Availability** to switch audiences, modules, features and slices on or off. The overrides apply to your browser
only, on top of the application's own gates, grants and the rehearsal's preset. They never change anything for anyone
else, and suspensions are never overridable.

What you may switch depends on the permission the application reports:

| Permission | What you may do |
| --- | --- |
| `widen` | Switch on and off. A Development host always grants it. |
| `narrow` | Switch off only. |
| `none` | Nothing; Lens says so and disables the switches. |

Lens encodes the overrides as the v1 bitset against the `manifestVersion` and `entries` that
`GET /.cratis/availability/model` reports: two bits per entry (`01` on, `10` off), sent as
`v1.<manifestVersion>.<base64url>`. Behind AuthProxy, Lens posts the value to `POST /.cratis/availability-overrides`,
and AuthProxy keeps it for your account; directly, Lens sends it as `x-cratis-availability-overrides`. **Reset** clears
the overrides. An application that changes its audiences or parts changes its manifest version, and drops overrides
encoded against the old one rather than failing the request: switch them again.

An application on an Arc version without per-request overrides reports no manifest, and Lens shows the switches without
letting you change them.
