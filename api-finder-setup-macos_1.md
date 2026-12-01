# api-finder: setup instructions (macOS)

You will find below the instructions to set up a **brand-new Mac** (nothing installed, nothing configured) so you can run **api-finder**: the tool that looks at a customer's website and finds where its product data comes from (an API endpoint, or the page HTML plus a Movable Ink `transform.js`).

You will **not** need to write code or use the terminal to run it. You chat with Claude, and Claude runs the tool for you.

Please **read the steps carefully and do them in the following order**.

If you get stuck, don't hesitate to ask **<NAME OF YOUR CONTACT>** for help 🙋

Let's start 🚀

## What you will install

Only **two things**, plus one download that Claude does for you:

| What | Why | How |
|---|---|---|
| **Claude desktop app** | It contains Claude Code, which runs the tool for you | You, in this guide |
| **Node.js** | The engine that runs the api-finder scripts | You, in this guide |
| **A small browser for the tool** (called Chromium) | The tool opens pages with it, invisibly | Claude does it for you in the first run |

You do **not** need VS Code, Homebrew, Git, Python, Chrome or any other developer tool.

## Before you start

You need:

- A **paid Claude plan** (Pro, Max, Team or Enterprise) and your Claude login 🔑
- Your **Mac password**, the one you use to log in when you restart your Mac
- **Administrator rights** on your Mac: installing software needs them. On a company Mac you request them yourself, in the very first step below
- A **GitHub account** (next section) and **access to the api-finder repository**
- A Mac with **at least 2 GB of free space** and an internet connection
- About **30 minutes** ⏱️ (most of it is waiting for downloads)

💡 Is your Mac up to date? Click the Apple menu  -> **System Settings** -> **General** -> **Software Update**. If an update is available, install it first. It avoids most problems later.

## Request administrator rights

Installing software on your Mac needs **administrator rights**. On a company Mac you get them by request, for a limited time. **Do this first, before any other step**, and again whenever the rights run out.

👉 Look at the **top of your screen** (the menu bar, next to the clock and the Wi-Fi icon) and click the **padlock icon** 🔒.

👉 Click **Request privileges**.

👉 If you are asked for a **reason**, type something like: `Installing Claude and Node.js for api-finder`. If you are asked for your **Mac password** or your fingerprint (Touch ID), give it.

✔️ If the padlock icon changes and its menu now shows that your administrator rights are **active**, you're good 👍

❌ If you do **not see a padlock icon** at the top of your screen, or the request is refused, ask **<NAME OF YOUR CONTACT>** or your IT team. Do not continue without administrator rights: the installers will fail or keep asking for a password.

⚠️ Your administrator rights may **expire after some time** (this is set by your company). Do the installations in one go. If a step suddenly asks for a password you can't get, or an installer says you don't have permission, click the padlock and **request privileges again**.

## GitHub account

api-finder lives on GitHub, so you need a GitHub account to download it.

👉 Have you signed up to GitHub? If not, [do it right away](https://github.com/join).

👉 Send your **GitHub username** to **<NAME OF YOUR CONTACT>** so you get added to the repository.

👉 You will receive an **invitation by email** from GitHub. Open it and click **Accept invitation**.

👉 Now open the repository: <GITHUB-URL>

✔️ If you see the list of files (with names like `capture.js` and `CLAUDE.md`), you have access 👍

❌ If you see a **"404 page not found"**, you are either not signed in to GitHub (sign in, then reload the page) or you have not accepted the invitation yet. If it still fails, ask **<NAME OF YOUR CONTACT>**.

## A note about quitting apps on a Mac

Clicking the little red cross in the top left corner of an app window on a Mac **does not really quit it**, it just closes the window. To quit the app *for real*, press `Cmd + Q` while the app is active, or click `APP_NAME` -> `Quit` in the menu bar.

During this setup you will be asked to **quit and re-open** apps. Please make sure you do it properly 🙏

## A note about Mac security pop-ups

While installing, your Mac may show some messages. Here is what they mean:

- **"... is an app downloaded from the Internet. Are you sure you want to open it?"** -> click **Open**. This is normal for apps you download.
- **"... would like to access files in your ... folder"** -> click **OK** / **Allow** (only for Claude).
- **"Enter your password"** -> type your Mac password and press `Enter`. If it says you don't have permission, request administrator rights again (padlock icon).

⚠️ When you type your password, nothing shows up on the screen, **that's normal**. This is a security feature. Just type it and press `Enter`.

❌ If you see a message you don't understand that asks you to install or allow something **other than Claude or Node.js**, stop and ask **<NAME OF YOUR CONTACT>**.

## Claude desktop app

Claude's desktop app includes everything you need to run Claude Code (a "Code" tab). You do not need to install anything else for Claude itself.

⚠️ Before you start: click the padlock 🔒 at the top of your screen and check that your **administrator rights are active** (see "Request administrator rights").

👉 Download the app from the Claude website's download page (the download links are also on [this Anthropic page](https://code.claude.com/docs/en/desktop-quickstart)). Open the downloaded file and drag **Claude** into your **Applications** folder.

👉 Open **Claude** from your Applications folder (click **Open** if your Mac asks) and **sign in** with your Claude account.

👉 Look at the top of the window: you should see three tabs, one of them called **Code**. Click on it.

✔️ If you can open the **Code** tab, all good 👍

❌ If there is no **Code** tab, make sure the app is **up to date** (look for "Check for Updates" in the Claude menu, or download the latest version again). If it is still missing, your plan or your company may not include Claude Code: ask **<NAME OF YOUR CONTACT>**.

❌ If the installer says your macOS is too old, update your Mac (see "Before you start") and download the app again.

## Node.js

[Node.js](https://nodejs.org/en/) is the engine that runs the api-finder scripts. The Claude app does not install it for you, so we do it now.

⚠️ Before you start: click the padlock 🔒 at the top of your screen and check that your **administrator rights are still active**. If not, **request privileges** again. The installer needs them.

👉 Go to [nodejs.org](https://nodejs.org/en/download) and download the **LTS** version for macOS (the installer file ends with `.pkg`).

👉 Open the downloaded file and click **Continue** / **Install** until it is finished. When asked, type your **Mac password**.

💡 If you already have Node.js, the installer simply updates it. That's fine.

Now **quit Claude for real** (`Cmd + Q`) so that it notices the new software. We'll reopen it in a moment.

### Check that Node.js is installed

This is the only time we'll use the terminal, and it is only to read a number 👀

Open a terminal with Spotlight: press `Cmd + Space`, type `Terminal` and press `Enter`.

Copy-paste the following and press `Enter`:

```
node -v
```

✔️ If you see a version number starting with `v` (something like `v22.11.0`), you're good 👍

❌ If a window asks you to install **command line developer tools**, click **Install** and wait until it is done (it is a normal Apple download), then run the command again.

❌ If you see `command not found`, quit the terminal (`Cmd + Q`), open it again and retry. If it still fails, the installation did not finish: redo the step above, then ask **<NAME OF YOUR CONTACT>**.

You can quit the terminal now (`Cmd + Q`) 🙂

## Download api-finder

👉 Open the repository link (and make sure you are signed in to GitHub): <GITHUB-URL>

👉 Click the green **Code** button, then **Download ZIP**.

👉 Open **Finder** (the blue smiley icon at the left of your Dock) and click **Downloads** in the left sidebar.

- If you use **Safari**, the ZIP is usually unzipped for you: you will see a folder called **`api-finder-master`**.
- If you use **Chrome** or another browser, you will see a file called `api-finder-master.zip`. **Double-click it**: a folder called **`api-finder-master`** appears next to it.

👉 **Move the folder `api-finder-master` to your home folder**: drag it onto the item in the Finder sidebar that has **your name** (it has a little house icon).

💡 Why the home folder and not Documents or Desktop? Many Macs sync Documents and Desktop with iCloud, and this folder contains thousands of small files, which can slow things down or cause errors.

✔️ Click your name in the Finder sidebar: you should see the folder `api-finder-master`, and inside it files like `capture.js` and `CLAUDE.md` 👍

💡 You do not need to open or understand these files. Claude reads them and knows what to do.

⚠️ If the repository is updated later, download the ZIP again and replace the folder (the old one can go to the trash).

## Open api-finder in Claude

👉 Open **Claude** again and click the **Code** tab.

👉 Choose to work on your **own computer** (a *local* session, not a cloud or remote session) and **select the folder** `api-finder-master` in your home folder.

👉 If macOS asks whether Claude may access files in that folder, click **OK**. If Claude asks whether you **trust this folder**, click on yes. You downloaded it from your team's repository, so this is fine.

💡 Menu names can differ slightly between versions of the app. If you do not find an option, ask **<NAME OF YOUR CONTACT>**.

By default, the Code tab asks for your approval before Claude does something (like running a command). You will see a few approval questions during the setup: this is normal, and we'll reduce them in the [Fewer approvals](#fewer-approvals) section.

## First run: install and test

Now Claude will install what api-finder needs and run a first test.

👉 Copy-paste this message into the Code tab and send it:

```
Please set up this project so I can use it:
1. Run npm install.
2. Install the Playwright Chromium browser (npx playwright install chromium).
3. Test it by running: node capture.js "https://horze.de/collections/halfter-fur-pferde" test-capture.json --scroll
Then tell me in plain English whether everything worked, and which endpoint ranks first.
```

👉 Claude will ask for approval for each of these commands. Approve them.

⏱️ The browser download can take **a few minutes**. This is a one-time download: be patient and keep Claude open.

✔️ If Claude tells you that everything worked and that the top candidate is a call to **Algolia** (a web address containing `algolia.net`), then api-finder works 👍

❌ If Claude reports an error, send this to Claude: *"Please fix this and run the test again."* If it still fails after two attempts, copy the error text and send it to **<NAME OF YOUR CONTACT>**.

## Fewer approvals

Every time Claude wants to run a command, it asks you first. For a tool you use often, you can allow the usual commands once.

👉 When Claude asks to run `node capture.js ...`, look at the answer choices. If there is a choice like **always allow** (or **allow for this project / this session**), pick it. Do the same for `node analyze.js ...`.

⚠️ Only choose "always allow" for the commands of this project (`node capture.js`, `node analyze.js`, `npm install`, `npx playwright install`). If Claude ever asks to run something you don't recognise (deleting files, sending data somewhere, installing other software), **say no** and ask Claude to explain.

💡 Your contact can also add a ready-made permissions file to the repository (`.claude/settings.json`), which pre-approves exactly these commands for everyone.

## Run your first real analysis

You are ready 🎉 For every new website, start a **new chat** in the Code tab (with the same folder) and send a message like this one, with the website's address:

```
Use this project to find where the product data on this page comes from:
https://www.example.com/category/shoes

1. Capture the page with --scroll and analyze the result.
2. Tell me which endpoint powers the product list: method, full URL, all required headers and the request body (if any).
3. If there is no usable API, check whether the data is in the page HTML and, if so, write a Movable Ink transform.js (follow CLAUDE.md).
4. Tell me what you are not sure about.
```

Tips 💡

- Give a **category or listing page** (for example "all running shoes"), not only the homepage.
- Claude writes its results as **files in your folder** (for example a `.json` capture and a `transform.js`). Ask: *"Show me the transform.js here"* if you want to read or copy it.
- Always test the endpoint or transform in Movable Ink's preview before using it in a demo.
- This tool answers **"where does the product data come from?"**. For **"which third-party partners does the site use?"**, use the **Look Under The Hood** skill in a normal Claude chat.

⚠️ Only analyze **public pages**. Do not log in to a customer's site. If a site blocks the tool (a security check or a captcha), tell Claude and **do not try to get around it**: ask **<NAME OF YOUR CONTACT>** instead. Customer sites' terms may restrict automated access, so use this for demos and discovery, and ask the customer for an official feed or API for anything in production.

## Check-up

Let's check that everything is in place. In a **new chat** in the Code tab, send:

```
Run "node -v" and "npx playwright --version" and tell me the results in one sentence.
```

✔️ If Claude gives you two version numbers, you're good 👍

❌ If not, **contact <NAME OF YOUR CONTACT>**.

## If something goes wrong

| You see | What to do |
|---|---|
| The GitHub page says **404** | Sign in to GitHub and accept the email invitation. Still stuck: ask your contact. |
| No **Code** tab in Claude | Update the app (or download the latest version again). Then ask your contact: your plan or company may not include Claude Code. |
| The Mac asks for an **administrator** password you don't have, or an installer says you don't have permission | Click the padlock 🔒 at the top of your screen and **request privileges**, then try again. Rights may have expired. Still stuck, or no padlock icon: ask IT. |
| Claude says `node: command not found` | Node.js is missing, or Claude was open during its installation. Quit Claude (`Cmd + Q`), open it again. If it persists, reinstall Node.js. |
| An error mentioning `Executable doesn't exist` or the Playwright browser | Send Claude: *"Run npx playwright install chromium again."* |
| A window asks to install **command line developer tools** | Click **Install** and wait. It is a normal Apple download. |
| macOS says it **cannot open** an app or installer | Right-click it, choose **Open**, then click **Open** again. If it still refuses, ask your contact. |
| The download is blocked or very slow | Your company network may block it. Ask your IT team or try another network. |
| Claude can't see or open the folder | In **System Settings -> Privacy & Security -> Files and Folders** (or **Full Disk Access**), allow Claude. Or move the folder to your home folder. |
| The tool finds nothing, or the page looks like a security check | The site may block automated tools. Tell Claude what you see and ask your contact. Do not try to bypass the check. |
| Claude asks to do something you don't recognise | Say **no** and ask Claude to explain why. |

## Setup completed!

Your Mac is now ready to run api-finder 💪 👏

Next time, you only need these steps: open Claude -> **Code** tab -> pick the `api-finder-master` folder -> paste the website address 🚀
