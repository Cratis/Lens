# Rehearsals

A rehearsal is a stage inside the production deployment of a Cratis Arc application: its own configuration, its own
availability preset and its own data. The application declares its rehearsals; you choose one per browser, and
production is the default. Use Lens to switch a page into a rehearsal and to see at a glance that you are in one. To
switch parts of the application on or off for your browser, see [Availability](../Availability/index.md).

The application declares rehearsals with Arc (`WithRehearsal(...)`, with the audiences and policy that decide who may
select each), and decides who may switch in `Cratis:Arc:Switching`. See
[Rehearsals in the Arc documentation](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/rehearsals/index.md),
[declaring rehearsals](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/rehearsals/declaring.md) and
[selecting a rehearsal](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/rehearsals/selecting.md).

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
   `GET /.cratis/rehearsals`. A rehearsal you cannot select is listed but disabled, with the reason under its name (see
   [Why a rehearsal cannot be selected](#why-a-rehearsal-cannot-be-selected)). Lens never lists or selects an
   application's branches.
3. Let the page reload into the rehearsal.

![Lens Context tab with the Rehearsal list open: Production and Staging can be selected, Partners is disabled with the
reason Not available to you](images/lens-rehearsal-list.png)

Once selected, the Context tab shows the rehearsal beside the user and tenant:

![Lens Context tab with the active user Alice Developer, the active tenant ACME Corporation and the rehearsal
Staging](images/lens-context-in-rehearsal.png)

| Path | What happens |
| --- | --- |
| Behind AuthProxy | Lens posts `{ "rehearsal": "Staging" }` to `POST /.cratis/select-rehearsal` from the page. AuthProxy confirms the choice with the application, keeps it in its sealed cookie for your account, and Lens reloads the page. Choosing **Production** posts `{ "rehearsal": null }`. |
| Reached directly | Lens keeps the rehearsal for the page's origin and sends it as `x-cratis-rehearsal`. The service worker installs the rule, then reloads the application's tabs. The identity cookie stays: a rehearsal is not an identity. |

While a page runs in a rehearsal, Lens draws a semi-transparent watermark over it, reading **REHEARSAL · Staging**,
with a badge at the top and a red edge. The watermark lets every click, scroll and selection through. It disappears when
you go back to production.

![An application page in the Staging rehearsal, with the REHEARSAL · Staging watermark, a badge at the top and a red
edge](images/lens-rehearsal-watermark.png)
 Behind AuthProxy, the page asks AuthProxy for the current rehearsal each time it loads, so an
expired or refused selection removes the watermark too.

The selection belongs to the page origin where you made it. Lens's browser rules send the rehearsal and override
headers only to that application's Arc API origin (scheme, host, and port), including its corresponding WebSocket
connection. If Lens does not know the Arc API origin, it installs neither rule.

## Why a switch is unavailable

Lens shows only what you can switch, and says why when you cannot:

| Shown | Why |
| --- | --- |
| No user selector | The user is fixed: behind AuthProxy you are who you signed in as, and in production the user is never switched. |
| The tenant selector is disabled | The application does not allow switching tenants, or the page is behind AuthProxy, where its own tenant selection chooses the tenant. |
| The rehearsal selector is disabled | The application declares no rehearsals, or it runs an Arc version without rehearsals. |
| Every rehearsal is disabled | Rehearsal selection is closed for this environment: the operator has not opened it in AuthProxy (`Rehearsals:Selection:Enabled`). Or the application does not allow switching rehearsals (`AllowRehearsalSwitching`). |

Leaving a rehearsal for production is always offered, even when switching is closed.

## Why a rehearsal cannot be selected

Selecting a rehearsal is decided in two steps, like commands and queries: is it available to you, and are you
permitted? The application reports the answer for each rehearsal as `access` in `GET /.cratis/rehearsals`. Lens lists
every declared rehearsal and disables the ones you cannot select, with the reason. The reason tells you whom to ask:

| Shown | Reported as | Who can change it |
| --- | --- | --- |
| Not available to you - ask the operator | `not-available` | The operator, by granting you an audience the rehearsal is available for. |
| Not permitted - ask the application owner | `forbidden` | The application owner, whose authorization policy for the rehearsal you do not satisfy. |
| Rehearsal selection is closed for this environment | `operator-lock-closed` | The operator, by opening rehearsal selection in AuthProxy. |

![The Rehearsal list scrolled to the disabled rehearsals: Partners, Not available to you, and Pilot, Not permitted,
ask the application owner](images/lens-rehearsal-reasons.png)

The same reasons come back when a selection is refused. Behind AuthProxy, `POST /.cratis/select-rehearsal` answers `403`
with `{ "refusal": "..." }`: the application's reason, or `operator-lock-closed` for AuthProxy's own lock. On a host
reached directly, the application refuses every request in a rehearsal you may not run in with the same body. Lens then
shows the reason under the selector, asks the application what you may do in production, and keeps offering
**Production** so you can leave. Lens shows any other refusal the application or AuthProxy reports as it is.

An application on an Arc version that does not report `access` has every declared rehearsal listed as selectable, and
decides when you select one.

## Override availability for your browser

Outside Development, production always runs as declared, and availability overrides are possible only inside a rehearsal
that allows them for you (`AllowsOverrides`, with the permission `Narrow` or `Widen`). Open **Availability** to switch
audiences, modules, features and slices on or off for your browser. What you may switch, and how the switches reach the
application, is described in [Availability](../Availability/index.md).
