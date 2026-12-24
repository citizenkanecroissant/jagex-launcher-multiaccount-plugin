# How the Jagex Launcher handles accounts

What you need to know before changing `mca-picker.js` or the rules. Jagex does not document any of this, and can change it with
every launcher version.

## What the launcher keeps

| | |
|---|---|
| **Credentials file** | A list of accounts with their tokens, and one game session for all of them. The launcher itself only ever uses one account |
| **`jagexAccount`**, in the page's state | The active account: its id, tokens, name and game session |
| **Access token** | For fetching an account's name. Expires quickly |
| **Refresh token** | For getting new tokens. Each use returns a new one, and the old one stops working |
| **Game session** | For fetching characters and starting a game. Belongs to one account |

This plugin adds three things, in the page's local storage:

- `mca.sessions`: the game session of each account. It is also in the cookie `mca_sess` for `.launcher.jagex.com`.
- `mca.names`: the name of each account. Fetching one can fail.
- `mca.dead`: the accounts that must sign in again, with the expiry time of the tokens that failed. New tokens end it.

## What the launcher does

- **Starting:** it goes through the accounts, refreshes their tokens if they have expired and makes each one active. The
  rule `mca-bye` stops this at the first account that works. Without the rule `mca-startsession`, an expired game session makes every
  account fail, and then the launcher deletes them all.
- **Making an account active:** this keeps the game session and the name of the previous account. The new name is fetched after
  that. Until it arrives, or when that fails, the launcher shows the previous name, and after quick switches an older answer can
  arrive last. The same goes for characters.
- **A new game session:** a watcher sees it, saves the credentials and fetches the characters.
- **Play:** it refreshes the tokens and checks the game session. If one of them fails, it opens the login popup.
- **Login popup:** the user signs in on Jagex's site, which gives new tokens. The same popup then goes to a
  second page that creates the game session.
- **Requests to Jagex's servers:** many of them first refresh the active account's tokens, if they have expired. New tokens replace
  `jagexAccount`, and its name is fetched again.

## Rules for changes

- **Never refresh an account that the launcher can be refreshing:** the active one, and every one while it starts. So the plugin
  waits until there is an active account. When a refresh token is used twice, the server blocks all tokens of the account. Its game
  session still works, but its name cannot be fetched.
- **Save every refreshed token at once.** A lost one signs the account out.
- **Never create a game session with an old id token.** If that step fails, the launcher revokes the account's
  refresh token.
- **Clear the game session before making another account active,** unless you set the new one right after. The
  launcher keeps the old one otherwise, and shows the wrong characters.
- **Never use `TYe` to look up a name.** It stores the answer as the active account's name, also when it is for another account. If
  it fails for the active one, it can sign that account out and revoke its token. Use `IYe`.
- **Read and save the credentials file only with `M.change`.** The launcher first saves a new key and then the file. A read in between
  has the wrong key, and the launcher then deletes all accounts. `M.change` does one thing after the other, and reads the file again.
- **Do not log out or reload the page to switch.** Both can leave an empty window.

## Names in the bridge

The launcher's own function names are different in every version. The `names` in `patch-rules-mca.json` find them by the text
around them, and the rule `mca-bridge` puts them in `window.__mca`. The picker uses fixed short names for them:

| In `window.__mca` | In the ruleset | What it is |
|---|---|---|
| `dispatch`, `getState` | The same | The page's state (Redux) |
| `cz`, `LUe` | `loadCredentials`, `saveCredentials` | Read and save the credentials file. Only `change` uses them |
| `change`, `saved` | None: made by the bridge | See above; `saved` is what was last read or saved, for drawing the list |
| `HI` | `receiveCredentials` | Makes an account active |
| `iI` | `receivedSession` | Sets the active account's game session |
| `qB` | `refreshTokens` | Refreshes an account's tokens if they have expired |
| `FYe` | `checkSession` | Checks whether a game session still works |
| `IYe` | `fetchAccountName` | Fetches an account's name |
| `uG` | `updateCharacters` | Fetches the characters for a game session |
| `charCache` | `characterCache` | The launcher's 15-second memory of fetched characters |
| `Hb` | `startSignIn` | Opens the launcher's own login |
| `QBfn`, `QGe` | `signInUrl`, `sessionUrl` | Make the addresses of the first and second page of the login popup |
| `sI`, `I6e` | `signInStarted`, `waitForSession` | Register what the launcher checks the answers of those pages against |
| `ES`, `xS`, `_B` | `randomState`, `randomVerifier`, `randomNonce` | Make the random values for that |
| `C6e`, `WC` | `popupOpened`, `popupClosed` | Tell the launcher that the popup was opened or closed |
| `vB`, `Ch` | `signInStatus`, `signInStates` | The state of the login, and its possible values |
| `AM`, `LT` | `authMethod`, `loginType` | Two login settings, normally empty |
| `Xe` | `env` | The environment, such as production |
| `fJe`, `TYe` | `logout`, `updateAccountName` | Log out; fetch and store the active account's name. The picker only logs out to remove the last account, and does not use `TYe` |
