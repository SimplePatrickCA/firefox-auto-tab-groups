# Local Tab Groups

A Firefox extension that sorts tabs into Firefox's own colour-coded tab groups. It works with horizontal and vertical tabs, and runs entirely on your computer.

![Horizontal tabs sorted into Development, Shopping, Travel & maps and Local network groups](docs/images/horizontal-tabs.png)

| Vertical tabs | Toolbar button |
| :---: | :---: |
| <img src="docs/images/vertical-tabs.png" width="243" alt="Vertical tabs, with a coloured label and line for each group"> | <img src="docs/images/popup.png" width="322" alt="The popup: the current site's group, a menu to change it, and buttons to sort this window, sort all windows or ungroup"> |

The settings page, with a group of your own at the top left:

![The settings page, with group names, colours and sites on the left and options on the right](docs/images/settings.png)

The pictures use sample pages.

Needs Firefox 142 or later on desktop. Tested on Firefox 162.0.2 and ESR 153.9.0 (Linux).

## How a tab gets its group

The first match wins:

1. **Your rules.** Sites you added to any group, or to "Never group". The most specific address wins.
2. **Built-in groups.** 17 groups with about 600 known sites, plus private addresses for "Local network".
3. **A guess.** Words in the address and page title are compared with a built-in word list (English, with a few Czech words).
4. **The site itself.** Several tabs of one site get their own group.

Groups 1 to 3 appear with their first tab. A group for a single site needs two, so stray tabs don't each get a group. You can raise the number of tabs needed in the settings. Sites you added yourself never wait.

## What it leaves alone

- Pinned tabs.
- Groups you made by hand. If a group has the same name as one of the extension's groups, it counts as the extension's.
- Tabs you drag into or out of a group. They stay put until they open another site, or until you sort.
- Tabs that were already open when you installed it, until you sort or open a tab that belongs with them.
- Your layout after a restart.

## Sorting by hand

Click the toolbar button for **Sort this window**, **Sort all windows** or **Ungroup this window**. `Alt+Shift+G` sorts the current window, and so does the tab right-click menu.

Ungrouping can't restore the order tabs had before sorting.

## Installing

First, make the zip (or use one you already have):

```sh
npm run package   # writes dist/local-tab-groups.zip, needs the zip command
```

### Try it (any Firefox, removed when Firefox closes)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and pick the zip.

### Keep it in regular Firefox

Regular Firefox only keeps extensions signed by Mozilla. Signing is free, and the extension doesn't have to be listed publicly.

1. Sign in at <https://addons.mozilla.org/developers/> and click **Submit a New Add-on**.
2. Choose **On your own**, then upload the zip. If you're asked about platforms, choose Firefox and leave Firefox for Android out: tab groups are for desktop.
3. When asked about source code, answer **No**. Nothing here is minified or generated.
4. Mozilla emails you when it's signed. Open the version's page, right-click the file link, and choose **Save Link As…**.
5. In Firefox, open `about:addons`, click the gear, choose **Install Add-on From File…**, and pick the `.xpi`.

Mozilla receives the extension's code, not your tabs or settings. Each new upload needs a higher `version` in `src/manifest.json`.

### Keep it without Mozilla signing it

This works in Firefox ESR, Developer Edition and Nightly.

1. In `about:config`, set `xpinstall.signatures.required` to `false`. This lets any unsigned extension be installed, so only install ones you trust.
2. In `about:addons`, click the gear, choose **Install Add-on From File…**, and pick the zip.

## Privacy

- No host permissions, no content scripts, no sync storage, no remote code, no dependencies.
- The content security policy in `manifest.json` sets `default-src 'none'` and `connect-src 'none'`, so Firefox itself blocks network requests from the extension's pages.
- Settings are in `storage.local`. Which tabs you moved by hand is in `storage.session`, which is memory only.

| Permission | Why |
| --- | --- |
| `tabs` | Read tab addresses and titles |
| `tabGroups` | Name, colour and collapse groups |
| `storage` | Save your settings on this computer |
| `menus` | The tab right-click menu |
| `publicSuffix` | Firefox's offline list of domain endings. Older versions ignore it and use a short built-in list |

## Files

- `src/lib/groups.js`: built-in groups, sites and guess words. Edit this to change the defaults.
- `src/lib/match.js`: which group an address belongs to.
- `src/lib/plan.js`: which tabs should move.
- `src/lib/settings.js`: loading, checking and saving settings.
- `src/background.js`: watches tabs and applies the plan.
- `src/options.*`, `src/popup.*`: the interface.
- `tests/`: run with `npm test` (Node 22 or later, nothing to install).

## License

[MIT](LICENSE)
