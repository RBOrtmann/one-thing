# Going online

> **Status:** done once, on the real services. The app is online and works from an iPhone's Home Screen. Some of it was set up through Cloudflare's API and a test page, so not every command below has been tried as written.

This puts the app on Cloudflare, keeps its files in Dropbox, and installs it on an iPhone. It needs a Cloudflare account and a Dropbox account. Nothing personal goes into the repository: the settings live in Cloudflare as secrets.

```mermaid
flowchart LR
    A[Dropbox app] --> B[First deployment]
    B --> C[Sign-in rule]
    C --> D[Settings]
    D --> E[Install on the iPhone]
```

Until the sign-in rule and the settings are in place, the API refuses every request and creates no data.

## 1. Dropbox

1. In the [Dropbox App Console](https://www.dropbox.com/developers/apps), create an app with **Scoped access** and **App folder**. The app can then see only its own folder.
2. On the **Permissions** tab, turn on `files.content.write` and `files.content.read`, then submit.
3. Copy the **App key** from the **Settings** tab. Leave the app secret where it is.
4. Make up a random text of 43 to 128 letters and numbers, such as with `openssl rand -hex 32`. Open this address with both filled in, allow access, and copy the code Dropbox shows:

   ```text
   https://www.dropbox.com/oauth2/authorize?client_id=APP_KEY&response_type=code&token_access_type=offline&code_challenge_method=plain&code_challenge=RANDOM_TEXT
   ```

5. Trade the code for a refresh token. It is the `refresh_token` in the answer. Keep it private, because it opens the app's folder.

   ```sh
   curl https://api.dropboxapi.com/oauth2/token \
     -d grant_type=authorization_code -d code=CODE -d client_id=APP_KEY -d code_verifier=RANDOM_TEXT
   ```

## 2. First deployment

```sh
npm install
npx wrangler login
npx wrangler deploy
```

This builds the app, creates its database, and prints its address. Wrangler may write the database's ID into `wrangler.jsonc`. Undo that change, because Cloudflare remembers it.

## 3. Sign-in

1. In the Cloudflare dashboard, open the Worker and turn on **Cloudflare Access** for all of its traffic.
2. Allow only your own email address.
3. Set the session to one month, so the phone rarely asks.
4. Copy the application's **Audience (AUD) tag**.

In the Dropbox app's **Settings** tab, add the app's address, without `https://`, under **Chooser / Saver / Embedder domains**. Dropbox's file picker opens only for the addresses listed there.

## 4. Settings

Run `npx wrangler secret put NAME` for each one, and paste its value when asked:

| Name | Value |
| --- | --- |
| `ACCESS_TEAM` | Your Cloudflare team's address, such as `https://example.cloudflareaccess.com`, with no slash at the end |
| `ACCESS_AUDIENCE` | The Audience tag from step 3 |
| `OWNER_EMAIL` | The address you sign in with |
| `DROPBOX_APP_KEY` | The App key from step 1 |
| `DROPBOX_REFRESH_TOKEN` | The refresh token from step 1 |
| `TIME_ZONE` | Your time zone, such as `America/New_York`. It decides when a week starts |

## 5. Check it

- Open the address in a private window. It has to ask you to sign in.
- Sign in. This week's menu appears.
- `curl -i ADDRESS/api/this-week` has to answer with a redirect to the sign-in page or a refusal, never with data.
- Upload a short sound on the Mac, complete something with it, then play it on the iPhone and skip to the middle.
- Pick a file from Dropbox, on the Mac and in the iPhone's Home Screen app. On December 24, 2026, it opened in a browser tab inside the app on an iPhone and handed the file over, though it once [didn't work in Home Screen apps](https://community.dropbox.com/en/discussion/128428/chooser-unable-to-communicate-with-parent-window-when-website-run-as-ios-desktop-shortcut). If it doesn't hand the file over there, use Upload files, which can open Dropbox through the Files app.

## 6. Install it on the iPhone

Do [section 8](#8-let-friends-open-shared-links) first. It also opens the path that the app's icon is under.

1. Open the address in Safari and sign in.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the Home Screen. It may ask you to sign in once more, because iOS keeps this separate from Safari.

On the Mac, open the address in Safari and choose **File**, then **Add to Dock**.

Each device keeps the icon from the day you added the app. The icon is under `/share/`, which needs no sign-in. When it needed one, an iPhone showed the letter O instead, most likely because it asks for the icon without your sign-in and got the sign-in page. After the icon changes, remove the app from the Home Screen or the Dock and add it again. Your weeks, roadmap and proof are online, so removing it doesn't delete them.

## 7. Connect Claude

> **Status:** done for the online version, and Claude can read the week. Steps 1 to 3 were done through Cloudflare's API with the same settings, so the dashboard's wording wasn't checked.

The [Claude connector](claude-connector.md) is off until it has a sign-in rule of its own.

1. In Cloudflare's **Zero Trust** dashboard, under **Access controls** and **Applications**, add a self-hosted application for the app's address with the path `mcp`. Allow only your own email address.
2. In its **Advanced settings**, turn on **Managed OAuth**, and allow the redirect address `https://claude.ai/api/mcp/auth_callback`. Set the grant session duration to two weeks, which is how long Claude stays signed in. Leave the application for the rest of the app as it is.
3. Copy the new application's Audience tag, and save it with `npx wrangler secret put CONNECTOR_AUDIENCE`. It has to differ from `ACCESS_AUDIENCE`.
4. In Claude's settings, add a custom connector with the app's address followed by `/mcp`. Choose OAuth with automatic registration, and sign in.

To disconnect Claude, delete that application or the `CONNECTOR_AUDIENCE` secret.

## 8. Let friends open shared links

> **Status:** done for the online version. Without a sign-in, the app's icon loads from this path, and the app's own address asks for one. No shared link has been tried on a real iPhone yet.

Until this is done, a shared link asks for a sign-in, and so does the app's icon.

1. In Cloudflare's **Zero Trust** dashboard, under **Access controls** and **Applications**, edit the application for the whole app.
2. Under **Destinations**, manage the public paths, and add `/share/*`. Add nothing else.
3. Save the application, then check it in a private window. A shared link opens, and the app's address and `ADDRESS/api/this-week` still ask for a sign-in.

To stop all sharing at once, remove that path. Devices that add the app after that get a letter instead of its icon. To stop one link, open **Shared** under its objective and turn it off.

## 9. Turn on notifications

> **Status:** the online version has its key. No device has been signed up yet, so no notification has been seen.

Without this, resting songs are listed and the week shows as usual, but nothing is sent.

1. Make a key and save it as a secret, in one go, so it is never on the screen:

   ```sh
   node -e 'console.log(JSON.stringify(crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" })))' \
     | npx wrangler secret put PUSH_KEY
   ```

2. On each device, open the app, choose **Turn on notifications** below the menu, and allow them. On an iPhone, open it from the Home Screen.

Keep the same key. With a new one, a device gets nothing until the app is opened on it again. To stop all notifications, delete the `PUSH_KEY` secret.

## Deploying changes

Once this is connected, every merge to `main` goes online by itself. Protect `main` first, as [Workflow](workflow.md#enforcement) describes. GitHub does this for a public repository, or for a private one on a paid plan.

1. On the Worker's **Settings** page, under **Builds**, choose **Connect** and pick the repository.
2. Keep `main` as the branch and `npx wrangler deploy` as the deploy command. Leave the build command empty, because deploying already builds the app.
3. Under **Previews Base**, turn off **Builds for Preview branches**. They start turned on. This app has no preview addresses, so those builds would only use up build time.

Connecting doesn't deploy anything by itself. The next change to `main` does.

## Moving data from one computer

There is no command for this yet. It was done by hand once. The online version uses the same tables and file names as the version on one computer, so nothing has to be converted. The data has to be copied before the app is used online, because the two don't stay in step afterward.
