# Network Builder

A classroom game. Each team shares one phone or laptop, designs a network for a coffee chain in six missions, then watches real journeys and a failure test it. A scoreboard page shows every team live.

- `index.html` is the game for teams.
- `board.html` is the scoreboard for the projector.

## Put it online with GitHub Pages

1. Create a **public** repository named `network-builder`.
2. Upload every file in this folder, keeping the `vendor` folder.
3. Open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**, and save.
4. The game opens at `https://YOUR-NAME.github.io/network-builder/` and the scoreboard at `.../network-builder/board.html`.

## Switch on live scores

The game works without this step. Teams then read out a score code, and you add it on the scoreboard.

1. Sign in at https://console.firebase.google.com with a personal Google account and create a project. The free Spark plan is enough. Analytics is not needed.
2. Open **Realtime Database**, choose **Create database**, pick **Singapore** and start in **locked mode**.
3. Open the **Rules** tab, replace everything with the contents of `database.rules.json` and publish.
4. Copy the database address at the top of the **Data** tab.
5. Paste it between the quotes after `databaseUrl` in `config.js`, then save the change to the repository.

The database address is not a password. The rules only accept a team name, a score from 0 to 35, a stage, a time and a finished mark. There is no login, so a determined student could send a false score. Compare a surprising score with the team's own screen.

## On the day

1. Open `board.html` on the projector and check that it says **Live**.
2. Teams scan the QR code, type a team name and start. Each team's 14 minutes begin when they press the button.
3. Press **Start** on the scoreboard for the class clock.
4. After the presentations, use **Presentation points** to add up to 5 points for each team.
5. Press **New room** before the next class.

**Undo** steps back one change at a time within a mission, and **Clear this mission** can itself be undone. Once an answer is locked the correct answers are shown, so it cannot be reopened.

If a phone refreshes or loses its signal, the game continues where it stopped and sends the score when it reconnects.

## Privacy

Only the team name and score leave the device. Player names stay on the phone. Old scores can be deleted from the Firebase console.

## Credits

QR codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase, MIT licence.
