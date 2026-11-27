# api-finder: setup instructions (macOS)

You will find below the instructions to set up your Mac so you can run **api-finder**: the tool that looks at a customer's website and finds where its product data comes from (an API endpoint, or the page HTML plus a Movable Ink `transform.js`).

You will **not** need to write code or use the terminal to run it. You will chat with Claude, and Claude runs the tool for you.

Please **read the steps carefully and do them in the following order**.

If you get stuck, don't hesitate to ask **<NAME OF YOUR CONTACT>** for help 🙋

Let's start 🚀

## Before you start

You need:

- A **paid Claude plan** (Pro, Max, Team or Enterprise) and the account login 🔑
- Your **Mac password** (the one you use to log in when you restart your Mac)
- **Access to the api-finder GitHub repository**: <GITHUB-URL>. If you get a "404 page not found" when you open the link, you have not been added yet: ask **<NAME OF YOUR CONTACT>**
- About **30 minutes** ⏱️ (most of it is waiting for downloads)

## A note about quitting apps on a Mac

Clicking the little red cross in the top left corner of an app window on a Mac **does not really quit it**, it just closes the window. To quit the app *for real*, press `Cmd + Q` while the app is active, or click `APP_NAME` -> `Quit` in the menu bar.

During this setup you will be asked to **quit and re-open** apps. Please make sure you do it properly 🙏

## Claude desktop app

Claude's desktop app includes everything you need to run Claude Code (a "Code" tab). You do not need to install anything else for Claude itself.

👉 Download the app from the Claude website's download page (the download links are also on [this Anthropic page](https://code.claude.com/docs/en/desktop-quickstart)), open the downloaded file and drag **Claude** into your Applications folder.

👉 Open **Claude** and **sign in** with your Claude account.

👉 Look at the top of the window: you should see three tabs, one of them called **Code**. Click on it.

✔️ If you can open the **Code** tab, all good 👍

❌ If there is no **Code** tab, make sure the app is **up to date** (look for "Check for Updates" in the Claude menu, or download the latest version again). If it is still missing, your plan or your company may not include Claude Code: ask **<NAME OF YOUR CONTACT>**.

## Node.js

[Node.js](https://nodejs.org/en/) is the engine that runs the api-finder scripts. The Claude app does not install it for you, so we do it now.

👉 Go to [nodejs.org](https://nodejs.org/en/download) and download the **LTS** version for macOS (the installer file ends with `.pkg`).

👉 Open the downloaded file and click **Continue** / **Install** until it is finished. When asked, type your **Mac password**.

⚠️ When you type your password, nothing shows up on the screen, **that's normal**. This is a security feature. Just type it and press `Enter`.

Now **quit Claude for real** (`Cmd + Q`) so that it notices the new software. We'll reopen it in a moment.

### Check that Node.js is installed

This is the only time we'll use the terminal, and it is only to read a number 👀

Open a terminal with Spotlight: press `Cmd + Space`, type `Terminal` and press `Enter`.

Copy-paste the following and press `Enter`:

```
node -v
```

✔️ If you see a version number starting with `v` (something like `v22.11.0`), you're good 👍

❌ If you see `command not found`, quit the terminal (`Cmd + Q`), open it again and retry. If it still fails, the installation did not finish: redo the step above, then ask **<NAME OF YOUR CONTACT>**.

You can quit the terminal now (`Cmd + Q`) 🙂

## Download api-finder

👉 Open the repository link: <GITHUB-URL>

👉 Click the green **Code** button, then **Download ZIP**.

👉 The file `api-finder-master.zip` lands in your **Downloads** folder. Double-click it to unzip it: you get a folder called `api-finder-master`.

👉 **Move that folder to your Documents folder** (drag and drop it).

✔️ You should now have the folder `Documents/api-finder-master`, with files like `capture.js` and `CLAUDE.md` inside 👍

💡 You do not need to open or understand these files. Claude reads them and knows what to do.

⚠️ If the repository gets updated later, download the ZIP again and replace the folder (your old folder can go to the trash).

## Open api-finder in Claude

👉 Open **Claude** again and click the **Code** tab.

👉 Choose to work on your **own computer** (a *local* session, not a cloud or remote session) and **select the folder** `Documents/api-finder-master`.

👉 If Claude asks whether you **trust this folder**, click on yes. You downloaded it from your team's repository, so this is fine.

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

⏱️ The browser download can take **a few minutes**. This is a one-time download.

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
| No **Code** tab in Claude | Update the app (or download the latest version again). Then ask your contact: your plan or company may not include Claude Code. |
| Claude says `node: command not found` | Node.js is missing or Claude was open during its installation. Quit Claude (`Cmd + Q`), open it again. If it persists, reinstall Node.js. |
| An error mentioning `Executable doesn't exist` or the Playwright browser | Send Claude: *"Run npx playwright install chromium again."* |
| A window asks to install **command line developer tools** | Click **Install** and wait. It is a normal Apple download. |
| The download is blocked or very slow | Your company network may block it. Ask your IT team or try another network. |
| The tool finds nothing, or the page looks like a security check | The site may block automated tools. Tell Claude what you see and ask your contact. Do not try to bypass the check. |
| Claude asks to do something you don't recognise | Say **no** and ask Claude to explain why. |

## Setup completed!

Your Mac is now ready to run api-finder 💪 👏

Next time, you only need three steps: open Claude -> **Code** tab -> pick the `api-finder-master` folder -> paste the website address 🚀
