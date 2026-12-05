// Working alongside KeePassXC: find it, open it already unlocked, and lock or close it.
// The master password is handed to KeePassXC through a pipe (stdin), never on the command line.
use serde::Serialize;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread::sleep;
use std::time::Duration;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const NO_WINDOW: u32 = 0x0800_0000;

fn cmd(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    c.creation_flags(NO_WINDOW);
    c
}

#[derive(Serialize)]
pub struct KpxcInfo {
    path: String,
    version: String,
    minimized: bool,
}

fn candidates() -> Vec<PathBuf> {
    let mut v = Vec::new();
    #[cfg(windows)]
    {
        for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] {
            if let Ok(p) = std::env::var(var) {
                v.push(PathBuf::from(p).join("KeePassXC").join("KeePassXC.exe"));
            }
        }
        if let Ok(p) = std::env::var("LOCALAPPDATA") {
            v.push(PathBuf::from(p).join("Programs").join("KeePassXC").join("KeePassXC.exe"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        v.push(PathBuf::from("/Applications/KeePassXC.app/Contents/MacOS/KeePassXC"));
        if let Ok(h) = std::env::var("HOME") {
            v.push(PathBuf::from(h).join("Applications/KeePassXC.app/Contents/MacOS/KeePassXC"));
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        for p in ["/usr/bin/keepassxc", "/usr/local/bin/keepassxc", "/snap/bin/keepassxc", "/var/lib/flatpak/exports/bin/org.keepassxc.KeePassXC"] {
            v.push(PathBuf::from(p));
        }
    }
    v
}

/// "2.8.0" from keepassxc-cli next to the app (the GUI app shows a dialog for --version on Windows).
fn version_of(exe: &Path) -> String {
    let dir = exe.parent().unwrap_or(Path::new("."));
    let cli = if cfg!(windows) { dir.join("keepassxc-cli.exe") } else { dir.join("keepassxc-cli") };
    cmd(&cli)
        .arg("--version")
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_default()
}

fn at_least(version: &str, major: u32, minor: u32) -> bool {
    let mut it = version.split(|c: char| !c.is_ascii_digit()).filter(|s| !s.is_empty()).map(|s| s.parse::<u32>().unwrap_or(0));
    let (a, b) = (it.next().unwrap_or(0), it.next().unwrap_or(0));
    a > major || (a == major && b >= minor)
}

#[tauri::command]
pub fn kpxc_find(custom: Option<String>) -> Option<KpxcInfo> {
    let mut list = Vec::new();
    if let Some(c) = custom.filter(|c| !c.is_empty()) {
        list.push(PathBuf::from(c));
    }
    list.extend(candidates());
    let exe = list.into_iter().find(|p| p.is_file())?;
    let version = version_of(&exe);
    Some(KpxcInfo {
        path: exe.to_string_lossy().to_string(),
        minimized: at_least(&version, 2, 8),
        version,
    })
}

#[tauri::command]
pub fn kpxc_running() -> bool {
    #[cfg(windows)]
    {
        return cmd("tasklist")
            .args(["/FI", "IMAGENAME eq KeePassXC.exe", "/NH"])
            .output()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("keepassxc.exe"))
            .unwrap_or(false);
    }
    #[cfg(not(windows))]
    {
        let name = if cfg!(target_os = "macos") { "KeePassXC" } else { "keepassxc" };
        cmd("pgrep").args(["-x", name]).output().map(|o| o.status.success()).unwrap_or(false)
    }
}

/// Asks KeePassXC to quit normally (it saves first, and asks if something is unsaved).
fn request_quit() {
    #[cfg(windows)]
    {
        let _ = cmd("taskkill").args(["/IM", "KeePassXC.exe"]).output();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = cmd("osascript").args(["-e", "tell application \"KeePassXC\" to quit"]).output();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = cmd("pkill").args(["-TERM", "-x", "keepassxc"]).output();
    }
}

fn wait_closed(ms: u64) -> bool {
    let mut waited = 0;
    while waited < ms {
        if !kpxc_running() {
            return true;
        }
        sleep(Duration::from_millis(250));
        waited += 250;
    }
    !kpxc_running()
}

/// Opens the vault in KeePassXC, unlocked. If KeePassXC is already running it is asked to
/// quit first (it can't take a password once started); if it won't close, nothing happens.
#[tauri::command]
pub fn kpxc_open(exe: String, db: String, password: String, keyfile: Option<String>, minimized: bool) -> Result<String, String> {
    if kpxc_running() {
        request_quit();
        if !wait_closed(4000) {
            return Ok("busy".into());
        }
        sleep(Duration::from_millis(300));
    }
    let mut c = cmd(&exe);
    c.arg("--pw-stdin");
    if let Some(k) = keyfile.filter(|k| !k.is_empty()) {
        c.args(["--keyfile", &k]);
    }
    if minimized {
        c.arg("--minimized");
    }
    c.arg(&db).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
    let mut child = c.spawn().map_err(|e| format!("Couldn't start KeePassXC: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(password.as_bytes()).map_err(|e| e.to_string())?;
        stdin.write_all(b"\n").map_err(|e| e.to_string())?;
        // dropping stdin closes the pipe
    }
    // let it run on its own; reap it in the background so it doesn't linger as a zombie
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok("opened".into())
}

#[tauri::command]
pub fn kpxc_lock(exe: String) {
    if kpxc_running() {
        let _ = cmd(&exe).arg("--lock").stdout(Stdio::null()).stderr(Stdio::null()).output();
    }
}

#[tauri::command]
pub fn kpxc_close() {
    if kpxc_running() {
        request_quit();
    }
}
