#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    {
        const KEY: &str = "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";
        let mut args = std::env::var_os(KEY).unwrap_or_default();
        if !args.is_empty() {
            args.push(" ");
        }
        args.push("--disable-background-networking ");
        args.push(r#"--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost""#);
        std::env::set_var(KEY, args);
    }
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("the offline design preview failed to start");
}
