---
title: "Cratis Lens: inspect Arc commands and queries"
description: Cratis Lens is a Chrome extension that lists the commands and queries a running Arc application exposes, so you can inspect them while developing.
---

Cratis Lens is a browser extension for exploring the commands and queries exposed by a running Cratis Arc application during development.

Follow [Getting Started](GettingStarted/index.md), starting with [Local Development](GettingStarted/LocalDevelopment/index.md), to build and load Lens in Chrome, then open its popup on your application's page. You need a running Arc application; the local-development guide covers the build prerequisites.

Lens recognizes an Arc application by the Arc context of its React frontend or, without one, by the `/.cratis/commands` and `/.cratis/queries` routes on the page's origin. When Lens recognizes the active tab as an Arc application, the Commands and Queries views become available. If they remain disabled, check that your application's page is active and click the popup's Arc detection status to retry.

Beyond the explorers, Lens switches who and where you are while you develop: the [user and tenant](GettingStarted/TenantsAndUsers/index.md), the [headers](GettingStarted/Headers/index.md) your application declares with Arc, the [rehearsal](GettingStarted/Rehearsals/index.md) a page runs in, and the [availability](GettingStarted/Availability/index.md) of audiences, features and slices for your browser only.
