# Dream journal: setup

You need two free accounts. GitHub shows the app at a web address. Supabase keeps your dreams matching between your phone and desktop. Websites move their buttons around, so if a name below is slightly different, look for the closest match.

## 1. Make the storage (Supabase)

1. Go to https://supabase.com, sign up, and make a new project on the **Free** plan. It asks for a database password. Save it somewhere safe, though the app never needs it.
2. Open **SQL Editor**, paste in everything from `setup.sql`, and press **Run**.
3. Open **Authentication**, then **Users**, then **Add user**, then **Create new user**. Enter an email and a new password, and leave **Auto confirm** ticked. This is your sign-in for the journal.
4. In **Authentication**, find **Sign In / Providers** and turn off **Allow new users to sign up**. Now nobody else can make an account.
5. Find these two values:
   - **Project URL**: press **Connect** at the top, or look in **Project Settings**, then **Data API**.
   - **Publishable key** (older projects call it **anon public**): **Project Settings**, then **API Keys**.
6. Open `config.js` in Notepad, paste each value between its quotes, and save. **Never use the key marked secret or service_role.**

## 2. Put the app online (GitHub)

1. Go to https://github.com, sign up, and make a **New repository** called `dream-journal`. Choose **Public** (free web hosting needs this). The app's code will be public. Your dreams are not in it.
2. Press **uploading an existing file**, drag in every file from this folder, and press **Commit changes**. Never upload a backup file here.
3. Open **Settings**, then **Pages**. Under **Branch** choose `main`, then **Save**.
4. After a few minutes, that page shows your address, like `https://yourname.github.io/dream-journal/`.

## 3. Use it on both devices

1. Open the address, then **Settings and backup**, and sign in with the email and password from step 1.3. Do this on each device.
2. Put it on your home screen **before** you start using it on your phone:
   - iPhone: in Safari, **Share**, then **Add to Home Screen**. Open it from the new icon and sign in there.
   - Android: in Chrome, the three-dot menu, then **Add to Home screen** or **Install app**.
3. Make your first recording on Wi-Fi. It downloads the speech tool (about 80 MB) once per device.

## Good to know

- **Pausing.** Supabase pauses free projects after about a week with little use. Dreams still save on your device. To switch syncing back on, sign in to Supabase and press **Resume project**. Do it within a year.
- **Backups.** Every month or so, press **Download a backup** in Settings and keep the file somewhere safe. Clearing your browser's data removes the copy on that device.
- **Privacy.** Dreams are stored in your Supabase project. Only your sign-in can open them through the app, but they are not end-to-end encrypted, so Supabase could technically access them. Speech becomes text on your own device.
- **Leaving.** The backup is a plain file you can read anywhere. The app is ordinary web files, so any web host can run it.

## Changing the app

- Colors: the top of `style.css`
- Words on the screen: `index.html`
- What buttons do: `app.js`

On GitHub, open a file, press the pencil, make the change, and **Commit changes**. It goes live in a few minutes.
