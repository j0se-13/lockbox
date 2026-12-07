# Lockbox

A clean, fast password manager for **KeePass (.kdbx)** vaults. Your passwords stay in one encrypted file that you own — Lockbox, KeePassXC, KeePassium (iPhone) and Strongbox all open the same file.

- Logins, credit cards, identities and secure notes, with folders and favorites
- Security questions with a random-answer generator
- Password generator (random, memorable, PIN) and strength meter
- 2FA codes (standard and Steam Guard), copied with one shortcut
- Watchtower: weak, reused, old and leaked passwords, ranked by what to fix first
- Clean text-only list; site logos can still be saved inside the vault for KeePassXC and KeePassium (via your own icon server, see `worker/`)
- Keyboard first: `Ctrl K` search, `Ctrl C` copy password, `Ctrl Shift C` username, `Ctrl Alt C` code, `?` for all shortcuts
- Saves straight to the file and merges changes made on your phone
- Works hand in hand with KeePassXC: the desktop app opens KeePassXC already unlocked (for browser autofill) and locks or closes it with Lockbox. KeePassXC passkeys, extra URLs and expiry dates show up in Lockbox and are kept on every edit

## Get it

**Desktop app:** download the installer from [Releases](../../releases).
**Browser version:** open `dist/Lockbox.html` in Chrome, Edge or Vivaldi.

## Build

```
npm ci
node build.mjs            # browser version -> dist/Lockbox.html
npx tauri build           # desktop app (needs Rust)
```

The desktop installers are built by GitHub Actions: Actions → **Build Lockbox** → Run workflow.

## Security

Encryption and the vault format run locally (kdbxweb + Argon2id). Nothing is uploaded. The only network calls are the optional breach check (Have I Been Pwned, k-anonymity: only 5 characters of a hash leave your computer) and the optional site-logo download.
