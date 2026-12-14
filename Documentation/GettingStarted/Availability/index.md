# Availability

Availability decides whether a command, query or part of a Cratis Arc application is there for the caller at all, before
authorization asks whether the caller is allowed. Lens lets you switch audiences, modules, features and slices on or off
for your browser only, and watch the page follow, without a deploy and without touching anyone else's session.

The application declares availability with Arc: audiences, gates, and the modules, features and slices the parts belong to
(see [Availability in the Arc documentation](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/availability.md)).
Lens reads that declaration and sends your switches along with your requests.

![Lens Availability tab: the audiences Beta, switched on, and Rehearsers, and a tree of the modules and features of the
application, with Routes switched off](images/lens-availability.png)

## What Lens reads

Open **Availability** on an Arc application. Lens asks the application for two things:

| Route | What it holds |
| --- | --- |
| `GET /.cratis/structure` | The shape of the application: modules, features, sub-features and slices, each with a `path` of its names joined by `/`, and the parts (commands, queries, read models) of each slice. |
| `GET /.cratis/availability/model` | The audiences the application declares, its gates, the `manifestVersion` and `entries` that overrides are encoded against, and the overrides the request carries. |

Both are discovery routes. They follow the [discovery access rules](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/introspection/index.md#production-access):
open on a Development host, authenticated elsewhere. Where the application does not use availability, or the routes are
not served, Lens says the application offers no availability tools instead of showing an empty page.

## Switch audiences and parts

Each audience and each module, feature and slice has an **Auto**, **On** and **Off** switch:

| Switch | Meaning |
| --- | --- |
| **Auto** | Leave it to the application: its own gates, audiences and grants decide. |
| **On** | Treat it as available. For an audience, every caller belongs to it. |
| **Off** | Treat it as not available. For an audience, no caller belongs to it. |

A switch on a module or feature covers everything beneath it, and **Off** wins over **On**, as it does on the server. A
slice beneath a path you switched off shows `from <path>` and a struck-through name, so you can see why it went away.
The number beside a slice is how many parts (commands, queries, read models) it holds; hover it for their names.

**Reset** clears every switch and shows how many are set. **Refresh** reads the application again, which you need after
the application's own declarations change.

Suspensions are never overridable: a part the application has suspended stays unavailable whatever you switch.

## What you may switch

Lens only offers what the application lets you do. The permission comes from `/.cratis/me` (see
[Where Lens reaches the application](../Rehearsals/index.md#where-lens-reaches-the-application)):

| Permission | What you may do |
| --- | --- |
| `widen` | Switch on and off. A Development host always grants it. |
| `narrow` | Switch off only. |
| `none` | Nothing. Lens hides the switches and says why. |

Outside Development, production always runs as declared. Overrides are possible only inside a
[rehearsal](../Rehearsals/index.md) that allows them for you, so Lens offers the switches only there, and otherwise says
that production runs as declared. Arc describes who gets which permission under
[who may override availability](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/rehearsals/selecting.md#who-may-override-availability).

## How the switches reach the application

Lens encodes what you set as the v1 bitset against the `manifestVersion` and `entries` the application reports: two bits
per entry (`01` on, `10` off), sent as `v1.<manifestVersion>.<base64url>`. The encoding is the one Arc documents under
[the override encoding](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/availability.md#the-override-encoding).

| Where the page runs | How the value travels |
| --- | --- |
| Reached directly | Lens sends it as the `x-cratis-availability-overrides` header, with the same browser rules that carry the tenant, the user and your [headers](../Headers/index.md). Lens does not reload the page: requests made from then on carry the new value. |
| Behind AuthProxy | Lens posts it to `POST /.cratis/availability-overrides`, and AuthProxy keeps it for your account and confirms the permission with the application. |

The overrides apply to your browser only, on top of the application's own gates, grants and the rehearsal's preset. An
application that changes its audiences or parts changes its manifest version, and an override encoded against the old
version is dropped rather than failing the request: switch it again after a refresh.

An application on an Arc version without per-request overrides reports no manifest. Lens then shows the switches without
letting you change them.

## Try it

1. Open Lens on a Development Arc application that declares an audience and a few features.
2. Open **Availability** and switch the audience **On**, or a feature **Off**.
3. Repeat a query the feature owns and check that the response follows the switch. A page that decided what to show
   before you switched, such as a menu built at load, shows the change after you reload it. The application's
   [availability query](https://github.com/Cratis/Arc/blob/main/Documentation/backend/csharp/availability.md) reports what is
   not available to the current context.
4. Press **Reset** to return to what the application declares.
