// Lockbox desktop: a thin native shell around the Lockbox web app.
// The app itself (encryption, vault format) runs in the window; Rust only reads/writes
// the vault file, shows the tray, and registers the quick-open shortcut.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod kpxc;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::Serialize;
use std::{fs, path::PathBuf, time::UNIX_EPOCH};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Serialize)]
struct FileData {
    data: String,
    mtime: f64,
}

fn mtime_ms(p: &PathBuf) -> Result<f64, String> {
    let m = fs::metadata(p).map_err(|e| e.to_string())?;
    let t = m.modified().map_err(|e| e.to_string())?;
    Ok(t.duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis() as f64)
}

fn is_vault(path: &str) -> bool {
    !path.is_empty()
}

#[tauri::command]
fn read_file(path: String) -> Result<FileData, String> {
    let p = PathBuf::from(&path);
    let bytes = fs::read(&p).map_err(|e| format!("{}: {}", path, e))?;
    Ok(FileData { data: B64.encode(bytes), mtime: mtime_ms(&p)? })
}

#[tauri::command]
fn file_mtime(path: String) -> Result<f64, String> {
    mtime_ms(&PathBuf::from(&path))
}

/// Writes atomically: a temp file next to the target, then a rename over it.
/// With `backup`, the current file is first copied to "<name>.bak" (once per session).
#[tauri::command]
fn write_file(path: String, data: String, backup: bool) -> Result<f64, String> {
    let p = PathBuf::from(&path);
    let bytes = B64.decode(data).map_err(|e| e.to_string())?;
    if backup && p.exists() {
        let mut bak = p.clone().into_os_string();
        bak.push(".bak");
        let _ = fs::copy(&p, PathBuf::from(bak));
    }
    let mut tmp = p.clone().into_os_string();
    tmp.push(".lockbox-tmp");
    let tmp = PathBuf::from(tmp);
    fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
    if let Err(e) = fs::rename(&tmp, &p) {
        let _ = fs::remove_file(&tmp);
        return Err(e.to_string());
    }
    mtime_ms(&p)
}

/// The .kdbx Lockbox was started with (double-click in Explorer / Finder), if any.
#[tauri::command]
fn launch_path() -> Option<String> {
    std::env::args().skip(1).find(|a| a.to_lowercase().ends_with(".kdbx"))
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            show_main(app);
            if let Some(p) = argv.iter().skip(1).find(|a| a.to_lowercase().ends_with(".kdbx")) {
                if is_vault(p) {
                    let _ = app.emit("open-file", p.clone());
                }
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        show_main(app);
                        let _ = app.emit("quick-search", ());
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            read_file,
            write_file,
            file_mtime,
            launch_path,
            quit_app,
            kpxc::kpxc_find,
            kpxc::kpxc_running,
            kpxc::kpxc_open,
            kpxc::kpxc_lock,
            kpxc::kpxc_close
        ])
        .setup(|app| {
            // Ctrl+Shift+Space (Cmd+Shift+Space on Mac) brings Lockbox up with search focused.
            let _ = app.global_shortcut().register("CommandOrControl+Shift+Space");

            let show = MenuItem::with_id(app, "show", "Open Lockbox", true, None::<&str>)?;
            let lock = MenuItem::with_id(app, "lock", "Lock", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Lockbox", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &lock, &quit])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Lockbox")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "lock" => {
                        let _ = app.emit("lock", ());
                    }
                    "quit" => {
                        // let the window lock first (and lock/close KeePassXC if set), then exit
                        let _ = app.emit("quit-requested", ());
                        let h = app.clone();
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_secs(4));
                            h.exit(0);
                        });
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window keeps Lockbox in the tray so the shortcut still works.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                let _ = window.emit("hidden", ());
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Lockbox");
}
