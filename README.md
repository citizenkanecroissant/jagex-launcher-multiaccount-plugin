# Jagex Launcher Multi-Account

A plugin that lets the Jagex Launcher keep several Jagex accounts and switch between them. It adds:

- a **Jagex account** list above **Game client**, to switch to another account or remove one;
- **Add Jagex account** in the account menu, which signs in to another account and keeps the current one.

![At the left the account menu with Add Jagex account, at the right the open Jagex account list](docs/images/accounts.png)

Accounts stay signed in, and switching loads the characters of the chosen account.

> Not made or approved by Jagex. It changes the Jagex Launcher on your PC, so using it is at your own risk.

| Repository | What it is |
|---|---|
| [`jagex-launcher-patching-engine`](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine) | The engine, which changes the launcher. This plugin needs it |
| **This one** | The plugin for several accounts |
| [`jagex-launcher-custom-client-plugin`](https://github.com/citizenkanecroissant/jagex-launcher-custom-client-plugin) | Another plugin, which adds a client of your own. Not needed here |

- [For players](#for-players)
- [Quick start](#quick-start)
- [How it works with the engine](#how-it-works-with-the-engine)
- [What it changes](#what-it-changes)
- [Developer tasks](#developer-tasks)
- [Project layout](#project-layout)
- [When the Jagex Launcher updates](#when-the-jagex-launcher-updates)
- [Git, builds and releases](#git-builds-and-releases)
- [Report a problem](#report-a-problem)

## For players

Download [the installer](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine/releases/latest/download/BetterJagexLauncherSetup.exe),
close the launcher, run the installer and tick **Multi-account**. The engine's README has
[all steps](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine#for-players).

## Quick start

This is for developers. You need Windows, JDK 21 or newer for the engine (this plugin itself needs 11), the Jagex Launcher, and
`jagex-launcher-patching-engine` checked out next to this repo. The Maven wrapper downloads Maven itself. The tests also need
Node.js; GitHub runs them with version 24.

1. Install the engine into your local Maven repository. Repeat this whenever the engine changes: the build uses the newest version that is there.

   ```powershell
   cd ..\jagex-launcher-patching-engine
   .\mvnw.cmd clean install
   ```

2. Back in this repo, build the plugin:

   ```powershell
   .\mvnw.cmd clean package
   ```

3. Put `target\multiaccount-plugin-<version>.jar` in a folder `plugins` next to the engine's installer, run the installer and tick
   the plugin. **This changes your installed launcher.** The engine's README has
   [all steps](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine#try-plugins-on-your-own-pc).

To remove it, run the installer again and untick it.

## How it works with the engine

The launcher's window is a web page, stored encrypted inside `JagexLauncher.exe`. This plugin has the changes to
that page; the engine knows how to make them:

| | Knows | Does |
|---|---|---|
| **Engine** (`jagex-launcher-patching-engine`) | How to change a launcher. Nothing about accounts | Decrypts the page, applies rules, encrypts it again, keeps a stock copy, undoes it all on removal |
| **This plugin** | What to change to support several accounts | Supplies the rules and the code to insert |

The plugin is a **component**: `McaComponentProvider` implements the engine's `ComponentProvider`, and is named in
`META-INF/services`, so the engine finds it when both jars are on the classpath.

| The engine asks for | The plugin answers with |
|---|---|
| `id()` | `mca`, the name used to add and remove it |
| `rulesetJson()` | `patch-rules-mca.json`: what to find in the page and what to insert |
| `updateUrl()`, `updateKey()` | Where new versions of this plugin and its rules are, from `mca.properties` |
| `vars()` | The menu item's text and id, from `mca.properties` |
| `postApply()` | The fix for the sign-in pages, which the rules do not cover |

It works together with other plugins for the engine, and without them. They can be added and removed in any order. More plugins
are possible: the engine's README explains [how to write one](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine#writing-a-plugin).

The engine keeps its records, and a copy of this plugin's jar, in `%LOCALAPPDATA%\Jagex Launcher\components`.

## What it changes

| Rule | What it does |
|---|---|
| `switch-jagex-item` | Adds the menu item |
| `mca-bridge` | Finds the launcher's own functions and makes them available to the picker |
| `mca-picker` | Inserts the account list and the code that switches (`mca-picker.js`) |
| `mca8` | Saves an account next to the others instead of over them |
| `mca-logout-prune` | Logging out removes only that account, and its game session |
| `mca-watcher` | Keeps the saved accounts when the page has no active account or game session; the launcher would delete them |
| `mca-loader` | Accepts saved accounts without a game session |
| `mca-startsession` | Starts with the account's own game session. Keeps all accounts when that has expired; the launcher would delete them |
| `mca-bye` | Stops after the first account that works when the launcher starts |
| `mca12` | Remembers each account's game session, and continues starting a game after signing in |
| `mca-charguard`, `mca-charcache` | Prevent the previous account's characters from showing |
| `mca-name` | Remembers each account's name, and ignores the name of an account that is no longer active |
| `mca-guard` | Ignores an invalid message from a sign-in page instead of showing a network error |

`InteropPagePatcher` also changes the three pages that end a sign-in: they send nothing when someone cancels. The launcher would
answer their incomplete message with a network error.

The plugin saves account names, game sessions and which accounts must sign in again in the launcher's local storage, and the
sessions also in a cookie for `.launcher.jagex.com`. It sends nothing to anyone but Jagex. In the launcher's log it writes only the
first four characters of session, account and character ids. The launcher itself can write whole ids there.

[`docs/LAUNCHER_ACCOUNTS.md`](docs/LAUNCHER_ACCOUNTS.md) explains how the launcher handles accounts. **Read it before
changing the picker:** some mistakes sign accounts out.

## Developer tasks

Run these from the repo root. The tests use the newest launcher, which is downloaded from Jagex's update server if it is not
on the PC yet. `verifyMca`, `installMca` and `patchLauncher` use the launcher on this PC. For another one, add
`"-Dexe=C:\path\to\JagexLauncher.exe"`. The tests and `verifyMca` also take a name such as `-Dexe=production-last`; the engine's
README has [all of them](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine#developer-tasks).

| `.\mvnw.cmd ...` | What it does |
|---|---|
| `verify` | Builds the plugin, then runs the next eight. `-DskipLauncherTests`: only the build |
| `compile exec:exec@dumpLauncher` | Decrypts the launcher's files into `target\datastore`. `-DdatastoreDir=<dir>` |
| `test-compile exec:exec@buildPatchedBundle` | Applies the rules twice to the page in there and writes `target\mcatest\index-patched.js`. The second time must change nothing |
| `exec:exec@nodeCheck` | Checks the syntax of the whole patched page |
| `exec:exec@nodeTest` | Runs every `test-*.js` on it |
| `exec:exec@renamePage` | Copies the page with other short names, as a new launcher version can have |
| `test-compile exec:exec@buildRenamedBundle` | Applies the rules to that copy; every rule must fit |
| `exec:exec@checkRenamedNames` | Checks that the rules only use names that exist in that copy |
| `test-compile exec:exec@changePages` | Changes one text or field name at a time and tries the rules; at most three changes may break them |
| `compile exec:exec@verifyMca` | Reports which changes the launcher has |
| `compile exec:exec@installMca` | **Changes the launcher** directly, unless it was done before |
| `compile exec:exec@patchLauncher` | **Changes the launcher** directly, without that check |

**Use `installMca` and `patchLauncher` only on a copy**, with `"-Dexe=<exe>"`. They keep no stock copy and no records, so the
engine cannot remove those changes again. For your own launcher, use the installer; see [Quick start](#quick-start).

To try other rules without building, set the environment variable `BETTERJAGEXLAUNCHER_RULES_DIR` to a folder with an edited
`patch-rules-mca.json`. All tasks that apply the rules use it.

## Project layout

```
src/main/java/better/jagexlauncher/mca/
  McaComponentProvider   what the engine uses
  InteropPagePatcher     the fix for the sign-in pages
  McaConfig              reads mca.properties
  McaPatcher             the program behind the developer tasks
src/main/resources/
  patch-rules-mca.json   the rules
  mca.properties         the menu item's text, and the address of new versions
  spa/                   the code that the rules insert
  META-INF/services/     tells the engine about McaComponentProvider
src/test/java/
  McaHarness             applies the rules for the Node tests
  ChangedPages           tries the rules on changed pages
src/test/resources/js/   the Node tests
.github/workflows/       what GitHub builds, tests and releases
docs/                    how the launcher handles accounts
pom.xml                  the build and the developer tasks
```

Everything that is generated goes to `target`.

## When the Jagex Launcher updates

An update replaces the exe. The engine adds this plugin to the new launcher while the update screen shows; the player does
nothing. The engine's [`UPDATE_FLOW.md`](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine/blob/main/docs/UPDATE_FLOW.md)
describes all of it.

When a rule does not fit the new launcher:

- Without `switch-jagex-item`, `mca-guard` or `mca-name`, only that feature is missing. `mca-loader` may be missing too.
- When any other rule does not fit, the launcher starts without the plugin, and a notification tells the player.

`verify` names all rules that do not fit. Fix them in `patch-rules-mca.json` and raise its `rulesetVersion`. The engine's
[`RULESET_RELEASE.md`](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine/blob/main/docs/RULESET_RELEASE.md)
explains how, and how to write rules that last.

The engine also downloads newer versions of this plugin and its rules, from `update.url` in
[`mca.properties`](src/main/resources/mca.properties). It only accepts them with a signature that fits `update.key`. While that key
is empty, nothing is downloaded.

## Git, builds and releases

A change goes to a branch, then to a pull request, and then to `main`. The engine's
[`CONTRIBUTING.md`](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine/blob/main/CONTRIBUTING.md) describes this.

| Workflow | When | What it does |
|---|---|---|
| `build.yml` | Pull requests and `main`, unless only texts (`.md`) changed; any branch by hand | Builds the plugin and runs all tests, with the engine branch of the same name if there is one, else its `main` |
| `new-launcher.yml` | Every 15 minutes (every six hours in a private repository), by hand, or when this workflow changes | Looks for a new launcher and runs all tests on it |
| `release.yml` | By hand | Makes a signed draft release of the plugin, tested on the current and the previous launcher |
| `release-ruleset.yml` | By hand | The same with only the ruleset |

Raise the version before a release; see
[Make a release](https://github.com/citizenkanecroissant/jagex-launcher-patching-engine/blob/main/docs/RULESET_RELEASE.md#4-make-a-release).

The workflows use the engine's repository of the same owner, so a fork needs a fork of the engine too. If that one is private, they
need the Actions secret `ENGINE_READ_TOKEN`; see the start of `build.yml`.

## Report a problem

Open an issue on GitHub. Say which launcher version you have and what you did, and add the lines of the log that are about it.
**Never post session values (`JX_...`), account ids, or screenshots and logs that show them:** they give access to an account.

## Licence

The [Unlicense](LICENSE): do with it what you want. It does not cover what is not ours:

- `mvnw` and `mvnw.cmd` come from Apache Maven, under the Apache License 2.0.
- The Jagex Launcher belongs to Jagex, also the short pieces of it that the rules, tests and `InteropPagePatcher` quote, and the
  arrow and styles that `mca-picker.js` has in common with its page.
